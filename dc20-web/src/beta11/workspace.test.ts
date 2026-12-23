import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWorkspaceStore, useCampaignStore } from '../store/campaignStore';
import { buildRuleRegistry } from '../rules/ruleRegistry';
import { catalog, gearID } from './catalog';
import { blank, convert, readBook, stats } from './rules';
import { emptySave, hubData, readSave } from './storage';
import { fromCharacter, toCharacter } from './bridge';

const b = readBook(
  JSON.parse(readFileSync(new URL('../../public/data/0.11/Core.json', import.meta.url), 'utf8')),
);
const data = catalog(b);
describe('0.11 shared workspace', () => {
  it('indexes every subclass, condition and power using the current edition', () => {
    const registry = buildRuleRegistry(data.reference);
    expect(registry.version).toBe('0.11');
    expect(registry.entries.every((e) => e.rulesVersion === '0.11')).toBe(true);
    const subclasses = data.reference.entries.filter((x) => x.kind === 'Subclass');
    expect(subclasses).toHaveLength(26);
    expect(subclasses.every((x) => x.text.includes('(Level 3)') && x.text.includes('(Level 10)'))).toBe(true);
    expect(data.reference.entries.filter((x) => x.kind === 'Condition')).toHaveLength(b.conditions.length);
    expect(data.spells).toHaveLength(160);
    expect(data.maneuvers).toHaveLength(31);
    expect(
      data.equipment.filter((i) => i.category === 'Weapons').every((i) => i.weaponProfile?.baseDamage),
    ).toBe(true);
    expect(data.spells.find((s) => s.name === 'Banish')?.enhancements).toContain('Severing Seal');
  });

  it('keeps 0.11 state, saved campaigns and edits independent of the 0.10.5 store', () => {
    const legacy = useCampaignStore.getState();
    const store = createWorkspaceStore();
    const hero = {
      ...blank(),
      name: 'Ivy',
      gear: ['Defensive light armor'],
      conditions: ['Exhausted X', 'Exhausted X'],
      spells: ['Banish'],
    };
    const character = toCharacter(hero, data);
    store.getState().addCharacter(character);
    store
      .getState()
      .addCampaign({
        id: 'solo',
        name: 'Campaign',
        notes: [{ id: 'n', title: 'Clues', body: 'Watch the gate' }],
      });
    const updated = fromCharacter(
      { ...character, healthPoints: character.healthPoints - 2, currentAP: 1, gold: 18 },
      data,
    );
    const save = { ...emptySave(), heroes: [updated], hub: hubData(store.getState()) };
    const restored = readSave(JSON.stringify(save));
    expect(restored.hub?.campaignData.campaigns[0].notes[0].body).toBe('Watch the gate');
    expect(restored.hub).not.toHaveProperty('characters');
    expect(toCharacter(restored.heroes[0], data)).toMatchObject({
      currentAP: 1,
      gold: 18,
      physicalDefense: stats(hero, b).pd,
      healthPoints: character.healthPoints - 2,
    });
    expect(updated.conditions).toEqual(hero.conditions);
    expect(updated.gear).toEqual(hero.gear);
    expect(useCampaignStore.getState()).toBe(legacy);
    expect(createWorkspaceStore().getState().characters).toEqual([]);
  });
  it('carries matched items and currency into a new character without modifying the source', () => {
    const old = toCharacter({ ...blank(), name: 'Ari' }, data);
    old.inventoryItems = [
      { id: 'sword', equipmentID: 'Weapons|Javelin', quantity: 3, source: 'added', isEquipped: false },
    ];
    old.gold = 42;
    const copy = toCharacter(convert(old, b), data);
    expect(copy.id).not.toBe(old.id);
    expect(copy.inventoryItems?.[0]).toMatchObject({
      quantity: 3,
      equipmentID: gearID('Javelin'),
      isEquipped: false,
    });
    expect(copy.gold).toBe(42);
    expect(old.inventoryItems[0].equipmentID).toBe('Weapons|Javelin');
  });
  it('reads the original beta backup and rejects invalid workspace or inventory records', () => {
    const original = { ...emptySave(), heroes: [blank()] };
    expect(readSave(JSON.stringify(original))).toEqual(original);
    expect(() => readSave(JSON.stringify({ ...original, hub: {} }))).toThrow();
    expect(() =>
      readSave(JSON.stringify({ ...original, heroes: [{ ...blank(), inventory: [{}] }] })),
    ).toThrow();
  });
});
