import { useBeta } from '../beta11/context';
import { useEffect, useState } from 'react';
import type { CharacterReferenceData, EquipmentCatalogItem, RulesReferenceData } from '../types/models';
import { augmentCharacterReference } from '../data/supplementalClasses';
import {
  auditRulesReference,
  type AuditedManeuverRecord,
  type AuditedSpellRecord,
} from '../utils/ruleRules';

let cache: RulesReferenceData | null = null;
let pending: Promise<RulesReferenceData> | null = null;

function loadRules(): Promise<RulesReferenceData> {
  if (cache) return Promise.resolve(cache);
  if (pending) return pending;
  pending = Promise.all([
    fetch('/data/RulesReference.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Rules reference returned ${response.status}.`))),
    fetch('/data/BetaSpells.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Spell catalog returned ${response.status}.`))),
    fetch('/data/BetaManeuvers.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Maneuver catalog returned ${response.status}.`))),
    fetch('/data/CharacterReference.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Character reference returned ${response.status}.`))),
    fetch('/data/EquipmentCatalog.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Equipment catalog returned ${response.status}.`))),
    fetch('/data/MundaneObjects.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Mundane Objects catalog returned ${response.status}.`))),
    fetch('/data/AdventureRewards.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Adventure Rewards catalog returned ${response.status}.`))),
    fetch('/data/AdventureRewardBoons.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Adventure Rewards Boons returned ${response.status}.`))),
    fetch('/data/MagicalConsumables.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Magical Consumables catalog returned ${response.status}.`))),
    fetch('/data/MagicalConsumablesRules.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Magical Consumables rules returned ${response.status}.`))),
    fetch('/data/Poisons.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Poisons catalog returned ${response.status}.`))),
    fetch('/data/PoisonsRules.json').then((response) => response.ok ? response.json() : Promise.reject(new Error(`Poisons rules returned ${response.status}.`))),
  ])
    .then(([rulesValue, spellValue, maneuverValue, characterValue, equipmentValue, mundaneObjectsValue, adventureRewardsValue, adventureBoonsValue, magicalConsumablesValue, magicalConsumablesRulesValue, poisonsValue, poisonRulesValue]: unknown[]) => {
      const document = rulesValue as RulesReferenceData;
      if (!document || document.sections?.length !== 5 || !Array.isArray(document.entries) || document.entries.length < 400) {
        throw new Error('Rules reference is incomplete.');
      }
      const spells = (spellValue as { spells?: AuditedSpellRecord[] }).spells ?? [];
      const maneuvers = (maneuverValue as { maneuvers?: AuditedManeuverRecord[] }).maneuvers ?? [];
      const characterReference = augmentCharacterReference(characterValue as CharacterReferenceData);
      const equipment = [...(equipmentValue as EquipmentCatalogItem[]), ...(mundaneObjectsValue as EquipmentCatalogItem[]), ...(adventureRewardsValue as EquipmentCatalogItem[]), ...(magicalConsumablesValue as EquipmentCatalogItem[]), ...(poisonsValue as EquipmentCatalogItem[])];
      const adventureBoons = adventureBoonsValue as RulesReferenceData['entries'];
      const magicalConsumableRules = magicalConsumablesRulesValue as RulesReferenceData['entries'];
      const poisonRules = poisonRulesValue as RulesReferenceData['entries'];
      if (spells.length !== 160 || maneuvers.length !== 30 || characterReference.classes?.length !== 16 || !Array.isArray(equipment) || !Array.isArray(adventureBoons) || !Array.isArray(magicalConsumableRules) || !Array.isArray(poisonRules)) {
        throw new Error('One or more audited rules catalogs are incomplete.');
      }
      const audited = auditRulesReference({ ...document, entries: [...document.entries, ...adventureBoons, ...magicalConsumableRules, ...poisonRules] }, spells, maneuvers, characterReference, equipment);
      cache = audited;
      return audited;
    })
    .finally(() => { pending = null; });
  return pending;
}

export function useRulesReference() {
  const beta = useBeta();
  const scoped = Boolean(beta);
  const [reference, setReference] = useState<RulesReferenceData | null>(cache);
  const [isLoading, setIsLoading] = useState(cache === null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (scoped) return;
    let cancelled = false;
    loadRules().then((loaded) => { if (!cancelled) setReference(loaded); })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Unable to load rules.'); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [scoped]);
  if (beta) return { reference: beta.reference, isLoading:false, error:null };
  return { reference, isLoading, error };
}
