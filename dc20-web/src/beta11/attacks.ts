import { hitBonus, type Hero } from './rules';
import type { EquipmentCatalogItem } from '../types/models';

export function trackCheck(h: Hero, check: string) {
  if (!h.turnChecks || !check) return h;
  return { ...h, turnChecks: { ...h.turnChecks, [check]: Math.min(100, (h.turnChecks[check] ?? 0) + 1) } };
}

type Weapon = Pick<EquipmentCatalogItem, 'id' | 'name' | 'properties' | 'summary' | 'weaponProfile'>;
export function strikes(h: Hero, equipment: EquipmentCatalogItem[]): Weapon[] {
  const natural = h.traits.includes('Natural Weapons');
  const monk = h.profession === 'Monk';
  const damage = Number(natural || monk);
  const types = natural ? ['Bludgeoning', 'Piercing', 'Poison', 'Slashing'] : ['Bludgeoning'];
  return [
    ...equipment.filter((w) => w.weaponProfile && h.gear.includes(w.name) && w.id.startsWith('b11|')),
    {
      id: 'unarmed',
      name: natural ? 'Natural Weapon' : monk ? 'Iron Palm' : 'Unarmed Strike',
      properties: damage ? ['Impact'] : [],
      summary: damage ? '1 ' + types.join(' / ') + ' · Impact' : '0 Bludgeoning · Apply hit bonuses',
      weaponProfile: {
        baseDamage: damage,
        damageTypes: types,
        range: '1',
        styles: [],
        isNativeRanged: false,
        canBeThrown: false,
        heavyHitDamageBonus: damage,
      },
    },
  ];
}
export function weaponResult(
  weapon: Weapon,
  level: number,
  die: number,
  modifier: number,
  pd: number,
  raging = false,
) {
  const profile = weapon.weaponProfile;
  const total = die + modifier;
  const margin = total - pd;
  if (!profile || die === 1 || (die !== 20 && margin < 0))
    return { total, damage: 0, result: die === 1 ? 'Critical failure · Exposed for 1 round' : 'Miss' };
  const result = margin >= 10 ? 'Brutal hit' : margin >= 5 ? 'Heavy hit' : 'Hit';
  const damage =
    profile.baseDamage +
    hitBonus(level, margin, die === 20) +
    (margin >= 5 || die === 20 ? profile.heavyHitDamageBonus : 0) +
    Number(raging && !profile.isNativeRanged);
  return { total, damage, result: result + (die === 20 ? ' · Critical' : '') };
}
