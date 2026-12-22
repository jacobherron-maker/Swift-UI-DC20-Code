import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migratePersistedState, parseCampaignBackup } from '../store/campaignStore';
import { defaultBuild } from '../utils/characterRules';
import { blank, convert, damage, hitBonus, longRest, readBook, stats } from './rules';
import { emptySave, keyFor, readSave } from './storage';
import { advance, initiative } from './turns';

const b = readBook(JSON.parse(readFileSync(new URL('../../public/data/0.11/Core.json', import.meta.url), 'utf8')));
const original = migratePersistedState({
  characters: [
    {
      id: 'old',
      name: 'Rae',
      class: 'Barbarian',
      ancestry: 'Beastborn',
      level: 3,
      attributes: {
        Might: { score: 3 },
        Agility: { score: 1 },
        Charisma: { score: 0 },
        Intelligence: { score: 0 },
      },
    },
  ],
}).characters[0];
describe('Beta 0.11 source records', () => {
  it('keeps all core classes and ten rows of increments per class', () => {
    expect(() => readBook({ ...b, edition: '0.10.5' })).toThrow();
    expect(b.classes.flatMap((c) => c.subclasses)).toHaveLength(26);
    for (const c of b.classes) {
      expect(c.progression.map((row) => row.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      const hp = c.progression.reduce((sum, row) => sum + row.hp, 0);
      expect(hp, c.name).toBe(
        c.name === 'Spellblade'
          ? 19
          : ['Bard', 'Cleric', 'Druid', 'Sorcerer', 'Warlock', 'Wizard'].includes(c.name)
            ? 16
            : 23,
      );
    }
  });
  it('includes revised powers and equipment', () => {
    expect(b.spells.find((x) => x.name === 'Unholy Aura')?.header.school).toBe('Nullification');
    expect(b.maneuvers.find((x) => x.name === 'Feint')?.header.cost).toBe('1 AP');
    expect(b.gear.some((g) => g.name === 'Survival Kit')).toBe(true);
    expect(b.conditions).toHaveLength(20);
    expect(b.ancestries).toHaveLength(15);
    for (const a of b.ancestries.slice(0, 10)) {
      const defaults = b.traits.filter((t) => t.ancestry === a.name && t.default);
      expect(
        defaults.reduce((n, t) => n + t.points, 0),
        a.name,
      ).toBe(5);
    }
    for (const p of [...b.maneuvers, ...b.spells]) expect(p.paragraphs.length, p.name).toBeGreaterThan(0);
  });
});
describe('Character progression', () => {
  it('counts the base skill allowance exactly once and enforces the +3 Save Point cap', () => {
    const h = blank();
    expect(stats(h, b)).toMatchObject({ max: { HP: 12 }, skillBudget: 4, saveBudget: 2 });
    h.scores = { Might: 3, Agility: 0, Intelligence: -1, Charisma: 2 };
    h.saves.Might = 4;
    expect(stats(h, b)).toMatchObject({ skillBudget: 3, saveBudget: 4 });
    expect(stats(h, b).checks).toContain('Allocate your Save Points.');
    h.saves.Might = 3;
    h.saves.Agility = 1;
    expect(stats(h, b).checks).not.toContain('Allocate your Save Points.');
    expect(stats(h, b).trainingSpent({ Insight: 2 })).toBe(3);
  });
  it('applies level 5 ancestry points once and handles mixed paths', () => {
    const h = blank();
    expect([4, 5, 7].map((level) => stats({ ...h, level }, b).ancestryBudget)).toEqual([5, 7, 7]);
    const base = stats({ ...h, level: 4 }, b);
    const paths = stats({ ...h, level: 4, paths: ['Martial', 'Spellcaster'] }, b);
    expect(paths.max).toMatchObject({ HP: base.max.HP + 1, SP: base.max.SP + 1, MP: 3 });
    expect(paths.spellLimit).toBe(2);
  });
  it('adds Might again at 11 and replaces talents with epic boons', () => {
    const h = blank();
    expect(stats({ ...h, level: 11 }, b)).toMatchObject({ cm: 6, max: { HP: 31 }, talentSlots: 5 });
    expect(stats({ ...h, level: 20 }, b)).toMatchObject({
      cm: 10,
      max: { HP: 40 },
      talentSlots: 12,
      boons: 2,
      pathSlots: 14,
    });
  });
});
describe('0.10.5 copy and restore boundaries', () => {
  it('translates known choices, preserves notes and flags ambiguous ones without touching the source', () => {
    const old = {
      ...original,
      skillMasteries: { Athletics: 'Novice', Medicine: 'Adept' } as const,
      build: { ...defaultBuild(), selectedManeuvers: ['Throw Creature'], selectedSpells: ['Unholy Aura'] },
      gold: 3,
      inventoryItems: [
        {
          id: 'kit',
          equipmentID: 'Supplies|Medicine Kit',
          quantity: 2,
          isEquipped: true,
          source: 'added' as const,
        },
      ],
    };
    const snapshot = structuredClone(old);
    const h = convert(old, b);
    expect(h).toMatchObject({
      profession: 'Berserker',
      ancestry: '',
      skills: { Athletics: 1 },
      gear: ['Survival Kit'],
      spells: ['Unholy Aura'],
      maneuvers: ['Heroic Throw Creature'],
    });
    expect(h.origin?.review.join(' ')).toMatch(/Beastborn.*Medicine/);
    expect(h.notes).toContain('3 gold');
    expect(h.notes).toContain('2 × Medicine Kit');
    expect(h.id).not.toBe(old.id);
    h.scores.Might = 0;
    h.maneuvers.pop();
    expect(old).toEqual(snapshot);
  });
  it('leaves replaced subclasses and supplemental classes for the player', () => {
    const h = convert({ ...original, class: 'Sorcerer', subclass: 'Angelic' }, b);
    expect(h.subclass).toBe('');
    expect(h.origin?.review.join(' ')).toContain('Angelic');
    expect(convert({ ...original, class: 'Artificer' }, b).profession).toBe('');
    expect(convert({ ...original, class: 'Monk', subclass: 'Astral Self' }, b).subclass).toBe('Mystic Soul');
  });
  it('isolates accounts, rejects malformed saves, and protects both editions during imports', () => {
    const hero = blank();
    const save = { ...emptySave(), heroes: [hero] };
    expect(new Set([keyFor(), keyFor('a'), keyFor('b')]).size).toBe(3);
    expect(readSave(JSON.stringify(save))).toEqual(save);
    for (const invalid of [
      { characters: [original] },
      { ...save, heroes: [hero, hero] },
      { ...save, heroes: [{ ...hero, scores: {} }] },
      { ...save, version: 2 },
    ]) {
      expect(() => readSave(JSON.stringify(invalid))).toThrow();
    }
    const encounter = { round: 1, turn: 0, enemies: [{ name: 'A', hp: 1 }], order: initiative([hero], 1) };
    expect(readSave(JSON.stringify({ ...save, encounter })).encounter).toEqual(encounter);
    expect(() => readSave(JSON.stringify({ ...save, encounter, heroes: [] }))).toThrow();
    expect(() => parseCampaignBackup(save)).toThrow();
    expect(parseCampaignBackup({ characters: [original] }).characters[0].id).toBe('old');
  });
});
describe('Combat', () => {
  it('applies Heavy, Brutal and Critical bonuses together and resistance per type', () => {
    expect(hitBonus(5, 10, true)).toBe(6);
    expect([7, 1].map((n) => damage(n, 'Resistant'))).toEqual([4, 0]);
  });
  it('tracks condition stacks and clears only rest effects on a long rest', () => {
    const h = {
      ...blank(),
      conditions: ['Exhausted X', 'Exhausted X', 'Doomed X', 'Stunned X'],
      spent: { HP: 2, MP: 1 },
    };
    expect(stats(h, b)).toMatchObject({ speed: 3, max: { HP: 11, AP: 3 } });
    expect(longRest(h)).toMatchObject({ conditions: ['Exhausted X', 'Stunned X'], spent: { HP: 2, MP: 0 } });
  });
  it('puts enemies first when half the party is surprised', () => {
    const pcs = Array.from({ length: 4 }, blank);
    pcs[0].conditions = ['Surprised'];
    expect(initiative(pcs, 2)[0].team).toBe('PC');
    pcs[1].conditions = ['Surprised'];
    const order = initiative(pcs, 5);
    expect(order.map((x) => x.team)).toEqual(Array(4).fill(['Enemy', 'PC']).flat());
    expect(order[0].members).toEqual(['0', '4']);
  });
  it('groups allies and enemies while keeping one slot per team per PC', () => {
    const heroes = [blank(), blank()];
    const order = initiative(heroes, 2, { ['PC' + heroes[1].id]: 0, Enemy1: 0 });
    expect(order.map((s) => s.members.length)).toEqual([2, 2, 0, 0]);
    const e = {
      order,
      turn: 1,
      round: 1,
      enemies: [
        { name: 'A', hp: 1 },
        { name: 'B', hp: 2 },
      ],
    };
    expect(advance(e, heroes, b).encounter).toMatchObject({ turn: 0, round: 2 });
  });
  it('restores half SP once and skips empty slots at round end', () => {
    const h = { ...blank(), level: 5, paths: ['Martial'], spent: { SP: 4, AP: 3 } };
    const heroes = [blank(), h];
    const e = { order: initiative(heroes, 1), turn: 2, round: 1, enemies: [{ name: 'Enemy', hp: 5 }] };
    const next = advance(e, heroes, b);
    expect(next.encounter).toMatchObject({ turn: 0, round: 2 });
    expect(stats(next.heroes[1], b).current('SP')).toBe(4);
    expect(next.heroes[1].spent.AP).toBe(0);
    expect(h.spent).toEqual({ SP: 4, AP: 3 });
  });
});
