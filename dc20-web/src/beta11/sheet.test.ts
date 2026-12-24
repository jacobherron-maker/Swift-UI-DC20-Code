import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { strikes, trackCheck, weaponResult } from './attacks';
import { blank, stats, readBook, endTurn } from './rules';
import { catalog } from './catalog';
import { sheetFeatures } from './entries';
import { fromCharacter, toCharacter } from './bridge';
import { deathSave, heal, reconcileVitals, rest, spendRest, startTurn, takeDamage } from './vitals';
import { combatantFromCharacter } from '../utils/monsterRules';
import { advanceCombatTurn, resolveDamage, startCombatTurns } from '../utils/combatRules';
import { CombatantTeamValues } from '../types/models';
import { emptySave, readSave } from './storage';
import { parsePowerResourceCost } from '../utils/powerLibraryRules';

const book = readBook(
  JSON.parse(readFileSync(new URL('../../public/data/0.11/Core.json', import.meta.url), 'utf8')),
);
const data = catalog(book);
const hero = blank();

describe('0.11 descriptions', () => {
  it('carries the complete body and enhancements into every core power', () => {
    const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
    for (const key of ['spells', 'maneuvers'] as const) {
      for (const p of book[key]) {
        const item = data[key].find((x) => x.name === p.name)!;
        const ps = p.paragraphs
          .slice(key === 'spells' ? 1 : 0)
          .filter((t) => !['Magical Enhancements', 'Martial Enhancements'].includes(t));
        expect(normalize(item.description + ' ' + item.enhancements), p.name).toBe(normalize(ps.join(' ')));
        expect(item.description, p.name).not.toMatch(/^(Source:|Spell List:|Tags:|Cost:|Range:)/);
        expect(item.description.length, p.name).toBeGreaterThan(20);
        expect(parsePowerResourceCost(item.cost).actionPoints, p.name).toBeGreaterThan(0);
        const ref = data.reference.entries.find(
          (e) => e.title === p.name && e.kind === (key === 'spells' ? 'Spell' : 'Maneuver'),
        )!;
        expect(ref.text, p.name).toContain(item.description);
        expect(ref.text, p.name).toContain(item.enhancements);
      }
    }
    expect(data.maneuvers.find((m) => m.name === 'Parry')?.reaction).toBe(true);
    expect(data.spells.find((m) => m.name === 'Chaos Bolt')?.description).toContain('2 · Piercing ·');
  });

  it('preserves references for training, traits, talents, conditions and supplies', () => {
    for (const item of [...data.character.skills, ...data.character.trades, ...data.character.languages])
      expect(item.description, item.name).toBeTruthy();
    for (const t of book.traits) {
      const item = data.items.find(
        (e) => e.title === t.name && e.group === t.ancestry && e.category === 'Ancestries',
      );
      expect(item?.paragraphs, t.name).toContain(t.description);
    }
    for (const t of [...book.conditions, ...book.classTalents, ...book.generalTalents, ...book.epicBoons]) {
      expect(
        data.items.some((e) => e.title === t.name && e.page === t.page && e.paragraphs.join('').length > 0),
        t.name,
      ).toBe(true);
    }
    expect(data.equipment.find((i) => i.name === 'Survival Kit')).toMatchObject({
      charges: 5,
      mechanics: expect.stringContaining('DC 10 Survival Check'),
    });
    expect(data.equipment.find((i) => i.name === 'Healing Potions')?.mechanics).toContain('Tier 5 · 10 HP');
    expect(data.equipment.find((i) => i.name === 'Net')?.mechanics).toContain('DC 10 Martial Check');
  });

  it('shows only earned features across all classes, subclasses and levels', () => {
    for (const c of book.classes)
      for (const sub of [...c.subclasses, { name: 'Paragon' }])
        for (let level = 1; level <= 20; level++) {
          const h = { ...hero, profession: c.name, level, subclass: sub.name };
          const features = sheetFeatures(h, book, data.items);
          expect(
            features.every((f) => f.level && f.level <= level && (!f.subclass || f.subclass === sub.name)),
          ).toBe(true);
          const earned = [...new Set(features.filter((e) => e.subclass).map((e) => e.level))];
          expect(earned, c.name + ' ' + sub.name).toEqual([3, 7, 10].filter((n) => n <= level));
          const character = toCharacter(h, data);
          expect(character.healthPoints).toBeGreaterThan(0);
          expect(character.saveDC).toBe(13 + Math.ceil(level / 2));
          expect(fromCharacter(character, data).spent.HP).toBe(0);
        }
    const h = { ...hero, ancestry: 'Elf', traits: ['Quick'] };
    expect(
      sheetFeatures(h, book, data.items)
        .filter((x) => x.title === 'Quick')
        .map((x) => x.group),
    ).toEqual(['Elf']);
  });
});

describe('0.11 sheet mechanics', () => {
  it('computes passive scores, movement, weapon effects and repeated checks', () => {
    const h = { ...hero, gear: ['Mace'], turnChecks: {}, skills: { Awareness: 2 } };
    const s = stats(h, book);
    expect(s.passive.Awareness).toBe(17);
    expect([s.jump, s.breath]).toEqual([1, 3]);
    const [mace, fist] = strikes(h, data.equipment);
    expect(weaponResult(mace, 1, 20, 4, 14)).toMatchObject({ damage: 5 });
    expect(weaponResult(mace, 1, 1, 12, 10)).toMatchObject({ damage: 0 });
    expect(weaponResult(fist, 5, 12, 5, 12)).toMatchObject({ damage: 2 });
    const again = trackCheck(trackCheck(h, 'Attack'), 'Attack');
    expect(stats(again, book).disAdvantage('Attack')).toBe(2);
    expect(stats(again, book).disAdvantage('Attack', 'Attack', true)).toBe(0);
    expect(stats(endTurn(again, book), book).disAdvantage('Attack')).toBe(0);
  });

  it('applies class and ancestry features and equipment modifiers', () => {
    const forClass = (profession: string, level = 1) => stats({ ...hero, profession, level }, book);
    expect(forClass('Berserker')).toMatchObject({ max: { HP: 15 }, ad: 14, speed: 6 });
    expect(forClass('Berserker', 5).speed).toBe(7);
    expect(forClass('Champion').maneuverLimit).toBe(3);
    expect(forClass('Champion', 9).spLimit).toBe(6);
    expect(forClass('Wizard', 9).mpLimit).toBe(6);
    expect(forClass('Rogue').skillBudget).toBe(7);
    expect(forClass('Rogue').trainingSpent({ Stealth: 2 })).toBe(2);
    expect(forClass('Bard').spellLimit).toBe(6);
    expect(forClass('Monk')).toMatchObject({ pd: 12, speed: 7 });
    expect(stats({ ...hero, profession: 'Monk', gear: ['Deflecting light armor'] }, book).pd).toBe(12);
    expect(stats({ ...hero, ancestry: 'Gnome', traits: ['Mana Increase'] }, book).max.MP).toBe(1);
    expect(stats({ ...hero, ancestry: 'Scaleborn', traits: ['Defense Increase'] }, book)).toMatchObject({
      pd: 11,
      ad: 13,
    });
    const elf = stats({ ...hero, ancestry: 'Elf', traits: ['Elven Trades'] }, book);
    expect(elf.tradeBudget).toBe(6);
    expect(elf.trainingSpent({ Arcana: 2, Gaming: 2 })).toBe(5);
    const mage = { ...hero, profession: 'Wizard' };
    expect(stats({ ...mage, gear: ['Grimoire'] }, book).spellAttack).toBe(6);
    expect(stats({ ...mage, gear: ['Tarot Deck'] }, book).spellCheck).toBe(6);
    expect(stats({ ...mage, gear: ['Totem'] }, book).ad).toBe(13);
    expect(stats({ ...hero, gear: ['Long Sword'] }, book).pd).toBe(11);
  });

  it('distinguishes attack, attribute, spell and save penalties', () => {
    const s = stats(
      {
        ...hero,
        conditions: ['Dazed X', 'Impaired X', 'Hindered X', 'Hindered X', 'Restrained', 'Slowed X'],
        gear: ['Tempered heavy armor'],
      },
      book,
    );
    expect(s.disAdvantage('Attack')).toBe(3);
    for (const k of ['Intelligence', 'Charisma', 'Agility', 'Might', 'Martial', 'Spell'])
      expect(s.disAdvantage(k)).toBe(1);
    expect(s.disAdvantage('Save', 'Agility')).toBe(1);
    expect(s.disAdvantage('Save', 'Intelligence')).toBe(0);
    expect(s.immobile).toBe(true);
    expect(s.moveCost).toBe(2);
    const h = { ...hero, featureStates: { 'power.sustain.Spell.Fly': true } };
    expect(reconcileVitals(h, { ...h, conditions: ['Dazed X'] }, book).featureStates).toEqual({});
  });

  it('handles temporary HP, death saves, exhaustion and healing through a backup', () => {
    const hurt = takeDamage({ ...hero, temporaryHP: 3 }, book, 15);
    expect(hurt.temporaryHP).toBe(0);
    expect(stats(hurt, book)).toMatchObject({
      onDoor: true,
      dead: false,
      exhaustion: 1,
      max: { AP: 1 },
      deathThreshold: -4,
    });
    const failed = deathSave(hurt, book, 1);
    expect(failed.conditions).toEqual(['Exhausted X', 'Bleeding X', 'Bleeding X', 'Unconscious']);
    const saved = readSave(JSON.stringify({ ...emptySave(), heroes: [failed] })).heroes[0];
    const lower = startTurn(saved, book);
    expect(stats(lower, book).current('HP')).toBe(-2);
    expect(stats(lower, book).exhaustion).toBe(1);
    expect(stats(startTurn(lower, book), book).dead).toBe(true);
    const back = deathSave(lower, book, 20);
    expect(stats(back, book).current('HP')).toBe(1);
    expect(back.conditions).not.toContain('Unconscious');
    expect(stats(back, book).current('AP')).toBe(1);
    expect(stats(endTurn(back, book), book).current('AP')).toBe(4);
  });

  it('applies healing penalties once per effect, handles separate rest types and preserves lost AP', () => {
    const hurt = {
      ...hero,
      conditions: ['Doomed X', 'Exhausted X', 'Exhausted X'],
      spent: { HP: 6, MP: 1, SP: 2 },
      temporaryHP: 3,
    };
    expect(heal(hurt, book, 1).spent.HP).toBe(6);
    const recovered = spendRest(hurt, book, 4);
    expect(recovered.spent).toMatchObject({ HP: 3, Rest: 4 });
    expect(rest(recovered, 'Short').spent).toMatchObject({ shortRests: 1, SP: 0, MP: 1, Rest: 4 });
    expect(rest(recovered, 'Half long').spent).toMatchObject({ SP: 0, MP: 1, Rest: 0 });
    expect(rest(recovered, 'Long')).toMatchObject({
      temporaryHP: 0,
      conditions: ['Exhausted X'],
      spent: { MP: 0, Rest: 0, HP: 3 },
    });
    expect(rest(recovered, 'Full').conditions).toEqual([]);
    const stun = reconcileVitals(hero, { ...hero, conditions: ['Stunned X'] }, book);
    expect(stats(reconcileVitals(stun, hero, book), book).current('AP')).toBe(3);
  });

  it('uses temp HP in combat, refreshes AP at turn end and keeps reactions spent past the round boundary', () => {
    const c = toCharacter({ ...hero, temporaryHP: 2, gear: ['Insulated light armor'], spent: { AP: 3 } }, data);
    const first = combatantFromCharacter(c);
    expect(
      resolveDamage(first, { mode: 'Damage', damageType: 'Fire', severity: 'Normal', amount: 5, beta11: true }),
    ).toMatchObject({ tempAfter: 0, hpAfter: 11 });
    const second = { ...first, id: 'second', name: 'Zed' };
    const initial = startCombatTurns({
      id: 'test',
      name: 'Test',
      round: 1,
      firstTeam: CombatantTeamValues.HEROES,
      notes: '',
      combatants: [{ ...first, name: 'A' }, second],
    });
    const next = advanceCombatTurn(initial, true);
    expect(next.combatants.map((c) => c.ap)).toEqual([4, 1]);
    const spent = { ...next, combatants: [{ ...next.combatants[0], ap: 2 }, second] };
    expect(advanceCombatTurn(spent, true).combatants.map((c) => c.ap)).toEqual([2, 4]);
    expect(fromCharacter({ ...c, healthPoints: 0 }, data).conditions).toContain('Exhausted X');
  });
});
