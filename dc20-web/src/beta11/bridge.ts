import type { Character, CharacterInventoryItem, MasteryLevel } from '../types/models';
import { reconcileVitals } from './vitals';
import { defaultBuild } from '../utils/characterRules';
import { attributes, ranks, stats, type Hero } from './rules';
import { gearID, type Catalog } from './catalog';

// Equipped names are the original 0.11 save format. Keep those saves usable
// while allowing the common item editor to track carried quantities as well.
export function inventoryFor(h: Hero) {
  const equipped = new Set(h.gear.map(gearID));
  const items: CharacterInventoryItem[] = (h.inventory ?? []).map((i) => {
    if (!i.equipmentID.startsWith('b11|')) return i;
    return { ...i, isEquipped: equipped.delete(i.equipmentID) };
  });
  for (const id of equipped)
    items.push({
      id: h.id + '-' + id,
      equipmentID: id,
      quantity: 1,
      isEquipped: true,
      source: 'startingEquipment',
    });
  return items;
}

export function toCharacter(h: Hero, catalog: Catalog): Character {
  const s = stats(h, catalog.b);
  const trained = (values: Record<string, number>): Record<string, MasteryLevel> =>
    Object.fromEntries(
      Object.entries(values).map(([name, rank]) => [name, (ranks[rank] ?? 'Untrained') as MasteryLevel]),
    );
  const scores = Object.fromEntries(
    attributes.map((name) => [name, { name, score: h.scores[name], modifier: h.scores[name] }]),
  ) as Character['attributes'];
  const conditions = Object.fromEntries(h.conditions.map((name) => [name, s.stacks(name)]));
  return {
    id: h.id,
    name: h.name,
    class: h.profession,
    ancestry: h.ancestry,
    subclass: h.subclass,
    level: h.level,
    background: h.background,
    alignment: '',
    notes: h.notes,
    avatarDataURL: h.avatarDataURL,
    betaHero: h,
    primeModifier: s.prime,
    attributes: scores,
    skillMasteries: trained(h.skills),
    tradeMasteries: trained(h.trades),
    languages: ['Common', ...Object.keys(h.tongues).filter((k) => h.tongues[k] > 0 && k !== 'Common')],
    healthPoints: s.current('HP'),
    maxHealthPoints: s.max.HP,
    currentAP: s.current('AP'),
    maxAP: s.max.AP,
    stamina: s.current('SP'),
    maxStamina: s.max.SP,
    manaPoints: s.current('MP'),
    maxManaPoints: s.max.MP,
    physicalDefense: s.pd,
    arcaneDefense: s.ad,
    defense: s.pd,
    combatMastery: s.cm,
    saveDC: 10 + s.prime + s.cm - s.exhaustion,
    speed: s.speed,
    injuries: [],
    skills: [],
    equipment: [],
    inventoryItems: inventoryFor(h),
    ...h.coins,
    vaultEntries: h.vault,
    spells: catalog.spells
      .filter((p) => h.spells.includes(p.name))
      .map((p) => ({ ...p, id: 'spell-' + p.name })),
    maneuvers: catalog.maneuvers
      .filter((p) => h.maneuvers.includes(p.name))
      .map((p) => ({ ...p, id: 'maneuver-' + p.name })),
    build: {
      ...defaultBuild(),
      selectedSpells: h.spells,
      selectedManeuvers: h.maneuvers,
      selectedTalents: h.talents,
      sheetTrackedEffects: h.effects,
      sheetCompanions: h.companions,
      temporaryHP: h.temporaryHP ?? 0,
      restPoints: s.current('Rest'),
      shortRestsTaken: h.spent.shortRests ?? 0,
      currentStamina: s.current('SP'),
      currentMana: s.current('MP'),
      sheetConditionLevels: conditions,
      sheetFeatureStates: h.featureStates ?? {},
    },
  };
}

// Only translate fields edited by shared tools. Never derive 0.11 scores or
// progression with a 0.10.5 class table.
export function fromCharacter(c: Character, catalog: Catalog): Hero {
  if (!c.betaHero) throw Error('Missing 0.11 character snapshot');
  const h = c.betaHero;
  const inventory = c.inventoryItems ?? [];
  const gear = inventory
    .filter((i) => i.isEquipped && i.equipmentID.startsWith('b11|'))
    .map((i) => i.equipmentID.slice(4));
  const conditions = c.build
    ? Object.entries(c.build.sheetConditionLevels).flatMap(
        ([name, n]) =>
          Array(Math.min(99, Math.max(0, Math.trunc(n) || 0))).fill(
            catalog.b.conditions.find((x) => x.name === name + ' X')?.name ?? name,
          ) as string[],
      )
    : h.conditions;
  const next: Hero = {
    ...h,
    inventory,
    temporaryHP: c.build?.temporaryHP ?? h.temporaryHP,
    gear,
    conditions,
    vault: c.vaultEntries,
    companions: c.build?.sheetCompanions,
    effects: c.build?.sheetTrackedEffects,
    featureStates: c.build?.sheetFeatureStates,
    coins: { gold: c.gold, bronze: c.bronze, silver: c.silver, platinum: c.platinum },
  };
  const before = stats(h, catalog.b);
  const { max } = stats(next, catalog.b);
  next.spent = {
    ...h.spent,
    // A newly applied Doomed/Stunned changes both maximum and current.
    // Use the old capacity for changes arriving from the combat tracker.
    HP: Math.max(0, before.max.HP - c.healthPoints),
    AP: Math.max(0, before.max.AP - c.currentAP),
    SP: Math.max(0, max.SP - c.stamina),
    MP: Math.max(0, max.MP - c.manaPoints),
  };
  const result = reconcileVitals(h, next, catalog.b);
  if (c.currentAP > before.max.AP) result.spent.AP = Math.max(0, stats(result, catalog.b).max.AP - c.currentAP);
  return result;
}
