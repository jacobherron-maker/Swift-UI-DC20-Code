import { createContext, useContext } from 'react';
import { create, createStore, useStore, type StateCreator, type StoreApi } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AppearanceSettings,
  CampaignAppearance,
  CampaignData,
  CampaignPartyLink,
  CampaignRecord,
  Character,
  CharacterBuildData,
  Combatant,
  CombatConditionEffect,
  CombatHistoryEntry,
  CombatUndoSnapshot,
  CombatantTeam,
  Encounter,
  EquipmentCatalogItem,
  GmVaultEntry,
  HubSection,
  HubState,
  Monster,
  MonsterAbility,
  MonsterAbilityKind,
  MonsterLibraryOrganization,
  MonsterRole,
  MonsterType,
  SavedCombat,
  ThemePalette,
} from '../types/models';
import {
  CombatantTeamValues,
  DC20Attributes,
  EquipmentCategoryValues,
  EquipmentSlotValues,
  HubSectionValues,
  MonsterAbilityKindValues,
  MonsterRoleValues,
  MonsterTypeValues,
} from '../types/models';
import { classHealth, combatMastery, defaultBuild } from '../utils/characterRules';
import {
  createCustomMonster,
  monsterActionPoints,
  monsterReactionPoints,
  synchronizeCombatant,
} from '../utils/monsterRules';
import { generateUUID } from '../utils/gameUtils';
import { DEFAULT_PALETTE_ID, defaultAppearanceSettings, themePalette } from '../data/themePalettes';
import { normalizeVaultEntry } from '../utils/vaultRules';

const STORE_VERSION = 13;

export const defaultMonsterLibrary: MonsterLibraryOrganization = {
  favoriteIDs: [],
  recentIDs: [],
  tagsByMonsterID: {},
  folderByMonsterID: {},
  campaignIDsByMonsterID: {},
};

export const defaultCampaignData: CampaignData = {
  title: 'DC20 Hub',
  notes: 'Welcome to your campaign. Keep locations, factions, session notes, and secrets here.',
  combats: [],
  campaigns: [],
  customMonsters: [],
  customEquipment: [],
  vaultEntries: [],
  encounters: [],
  monsterLibrary: defaultMonsterLibrary,
};

interface CampaignStore extends HubState {
  lastSavedAt: string | null;
  setCurrentSection: (section: HubSection) => void;
  updateCampaignData: (data: Partial<CampaignData>) => void;
  addCharacter: (character: Character) => void;
  updateCharacter: (character: Character) => void;
  deleteCharacter: (id: string) => void;
  selectCharacter: (id: string | null) => void;
  selectMonster: (id: string | null) => void;
  selectEncounter: (id: string | null) => void;
  selectCombat: (id: string | null) => void;
  selectCampaign: (id: string | null) => void;
  toggleDarkMode: () => void;
  setSelectedPalette: (id: string) => void;
  updateAppearanceSettings: (changes: Partial<AppearanceSettings>) => void;
  saveCustomPalette: (palette: ThemePalette) => void;
  removeCustomPalette: (id: string) => void;
  resetAppearance: () => void;
  resetCustomPalettes: () => void;
  exportData: () => string;
  exportCloudData: () => string;
  importData: (value: unknown) => void;
  importCloudData: (value: unknown) => void;
  saveCampaign: () => void;
  loadCampaign: () => void;
  addCampaign: (campaign: CampaignRecord) => void;
  updateCampaign: (campaign: CampaignRecord) => void;
  removeCampaign: (id: string) => void;
  addCombat: (combat: SavedCombat) => void;
  removeCombat: (id: string) => void;
  updateCombat: (combat: SavedCombat) => void;
  addEncounter: (encounter: Encounter) => void;
  updateEncounter: (encounter: Encounter) => void;
  removeEncounter: (id: string) => void;
  addCustomMonster: (monster: Monster) => void;
  updateCustomMonster: (monster: Monster) => void;
  removeCustomMonster: (id: string) => void;
  updateMonsterLibrary: (organization: MonsterLibraryOrganization) => void;
  addCustomEquipment: (item: EquipmentCatalogItem) => void;
  updateCustomEquipment: (item: EquipmentCatalogItem) => void;
  removeCustomEquipment: (id: string) => void;
  addVaultEntry: (entry: GmVaultEntry) => void;
  updateVaultEntry: (entry: GmVaultEntry) => void;
  removeVaultEntry: (id: string) => void;
}

type PersistedCampaignState = Pick<
  CampaignStore,
  | 'currentSection'
  | 'campaignData'
  | 'characters'
  | 'selectedCharacterId'
  | 'selectedMonsterId'
  | 'selectedEncounterId'
  | 'selectedCombatId'
  | 'selectedCampaignId'
  | 'isDarkMode'
  | 'selectedPaletteID'
  | 'customPalettes'
  | 'appearanceSettings'
  | 'lastSavedAt'
>;

function persistedSlice(state: CampaignStore): PersistedCampaignState {
  return {
    currentSection: state.currentSection,
    campaignData: state.campaignData,
    characters: state.characters,
    selectedCharacterId: state.selectedCharacterId,
    selectedMonsterId: state.selectedMonsterId,
    selectedEncounterId: state.selectedEncounterId,
    selectedCombatId: state.selectedCombatId,
    selectedCampaignId: state.selectedCampaignId,
    isDarkMode: state.isDarkMode,
    selectedPaletteID: state.selectedPaletteID,
    customPalettes: state.customPalettes,
    appearanceSettings: state.appearanceSettings,
    lastSavedAt: state.lastSavedAt,
  };
}

function asNumber(value: unknown, fallback: number): number {
  const converted = Number(value);
  return Number.isFinite(converted) ? converted : fallback;
}

function normalizeHex(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : fallback;
}

function normalizeThemePalette(value: unknown): ThemePalette | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (!name) return null;
  const id = typeof item.id === 'string' && item.id.trim() ? item.id : `custom-theme-${generateUUID()}`;
  return {
    id,
    name,
    associatedClass: typeof item.associatedClass === 'string' && item.associatedClass.trim() ? item.associatedClass : 'Custom Theme',
    symbol: typeof item.symbol === 'string' && item.symbol.trim() ? item.symbol.slice(0, 4) : '✦',
    accent: normalizeHex(item.accent, '#8C4CF2'),
    highlight: normalizeHex(item.highlight, '#C8A5FF'),
    background: normalizeHex(item.background, '#0E0917'),
    backgroundSecondary: normalizeHex(item.backgroundSecondary, '#241036'),
    custom: true,
  };
}

function normalizeAppearanceSettings(value: unknown, legacyDarkMode?: boolean): AppearanceSettings {
  const item = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    mode: item.mode === 'System' || item.mode === 'Light' || item.mode === 'Dark' ? item.mode : legacyDarkMode === undefined ? defaultAppearanceSettings.mode : legacyDarkMode ? 'Dark' : 'Light',
    interfaceScale: item.interfaceScale === 'Small' || item.interfaceScale === 'Standard' || item.interfaceScale === 'Large' || item.interfaceScale === 'Extra Large' ? item.interfaceScale : defaultAppearanceSettings.interfaceScale,
    automaticClassThemes: typeof item.automaticClassThemes === 'boolean' ? item.automaticClassThemes : defaultAppearanceSettings.automaticClassThemes,
    campaignThemes: typeof item.campaignThemes === 'boolean' ? item.campaignThemes : defaultAppearanceSettings.campaignThemes,
    backgroundTexture: item.backgroundTexture === 'None' || item.backgroundTexture === 'Arcane Mist' || item.backgroundTexture === 'Parchment' || item.backgroundTexture === 'Starfield' ? item.backgroundTexture : defaultAppearanceSettings.backgroundTexture,
    glowIntensity: Math.min(100, Math.max(0, asNumber(item.glowIntensity, defaultAppearanceSettings.glowIntensity))),
    panelTransparency: Math.min(40, Math.max(0, asNumber(item.panelTransparency, defaultAppearanceSettings.panelTransparency))),
    shadowIntensity: Math.min(100, Math.max(0, asNumber(item.shadowIntensity, defaultAppearanceSettings.shadowIntensity))),
    animationLevel: item.animationLevel === 'None' || item.animationLevel === 'Reduced' || item.animationLevel === 'Full' ? item.animationLevel : defaultAppearanceSettings.animationLevel,
    syncScope: item.syncScope === 'Device' ? 'Device' : 'Cloud',
  };
}

function normalizeCampaignAppearance(value: unknown): CampaignAppearance | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const item = value as Record<string, unknown>;
  const paletteSnapshot = normalizeThemePalette(item.paletteSnapshot);
  const bannerDataURL = typeof item.bannerDataURL === 'string' && item.bannerDataURL.length <= 240_000 && /^data:image\/(?:jpeg|png|webp);base64,/.test(item.bannerDataURL)
    ? item.bannerDataURL : undefined;
  return {
    paletteID: typeof item.paletteID === 'string' ? item.paletteID : DEFAULT_PALETTE_ID,
    ...(paletteSnapshot ? { paletteSnapshot } : {}),
    ...(typeof item.icon === 'string' && item.icon.trim() ? { icon: item.icon.slice(0, 4) } : {}),
    ...(bannerDataURL ? { bannerDataURL } : {}),
    shareWithPlayers: Boolean(item.shareWithPlayers),
  };
}

function normalizeMonsterType(value: unknown): MonsterType {
  return Object.values(MonsterTypeValues).includes(value as MonsterType)
    ? value as MonsterType
    : MonsterTypeValues.STANDARD;
}

function normalizeMonsterRole(value: unknown): MonsterRole {
  return Object.values(MonsterRoleValues).includes(value as MonsterRole)
    ? value as MonsterRole
    : MonsterRoleValues.SOLDIER;
}

function normalizeAbility(value: unknown): MonsterAbility | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const rawKind = item.kind;
  const kind = Object.values(MonsterAbilityKindValues).includes(rawKind as MonsterAbilityKind)
    ? rawKind as MonsterAbilityKind
    : MonsterAbilityKindValues.FEATURE;
  const traitValue = item.traitValue === undefined ? undefined : asNumber(item.traitValue, 0);
  const rawSourcePower = item.sourcePower && typeof item.sourcePower === 'object'
    ? item.sourcePower as Record<string, unknown>
    : null;
  const sourcePower: MonsterAbility['sourcePower'] = rawSourcePower
    && (rawSourcePower.kind === 'Spell' || rawSourcePower.kind === 'Maneuver')
    && typeof rawSourcePower.id === 'string'
    ? {
        kind: rawSourcePower.kind as 'Spell' | 'Maneuver',
        id: rawSourcePower.id,
        source: typeof rawSourcePower.source === 'string' ? rawSourcePower.source : '',
        custom: Boolean(rawSourcePower.custom),
      }
    : undefined;
  const rawMechanics = item.mechanics && typeof item.mechanics === 'object'
    ? item.mechanics as Record<string, unknown>
    : null;
  const optionalNumber = (key: string): number | undefined => rawMechanics?.[key] === undefined
    ? undefined
    : asNumber(rawMechanics[key], 0);
  const optionalString = (key: string): string | undefined => typeof rawMechanics?.[key] === 'string'
    ? String(rawMechanics[key])
    : undefined;
  const targetDefense = rawMechanics
    && ['None', 'PD', 'AD', 'Save'].includes(String(rawMechanics.targetDefense))
    ? rawMechanics.targetDefense as NonNullable<MonsterAbility['mechanics']>['targetDefense']
    : undefined;
  const mechanics: MonsterAbility['mechanics'] = rawMechanics ? {
    actionPointCost: optionalNumber('actionPointCost'),
    reactionPointCost: optionalNumber('reactionPointCost'),
    staminaCost: optionalNumber('staminaCost'),
    manaCost: optionalNumber('manaCost'),
    attackType: optionalString('attackType'),
    targetDefense,
    saveType: optionalString('saveType'),
    damage: optionalNumber('damage'),
    damageType: optionalString('damageType'),
    range: optionalString('range'),
    area: optionalString('area'),
    duration: optionalString('duration'),
    condition: optionalString('condition'),
    recharge: optionalString('recharge'),
    maximumUses: optionalNumber('maximumUses'),
    grantsAbilityID: optionalString('grantsAbilityID'),
    modifiesAbilityID: optionalString('modifiesAbilityID'),
  } : undefined;
  return {
    id: typeof item.id === 'string' ? item.id : generateUUID(),
    kind,
    name: typeof item.name === 'string' ? item.name : 'Unnamed Ability',
    cost: typeof item.cost === 'string' ? item.cost : '',
    details: typeof item.details === 'string'
      ? item.details
      : typeof item.description === 'string' ? item.description : '',
    traitValue,
    sourcePower,
    mechanics,
    ruleReferences: Array.isArray(item.ruleReferences)
      ? item.ruleReferences.filter((reference): reference is NonNullable<MonsterAbility['ruleReferences']>[number] => (
          Boolean(reference) && typeof reference === 'object' && typeof (reference as Record<string, unknown>).ruleId === 'string'
        ))
      : undefined,
  };
}

function normalizeMonsterImage(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 80_000) return undefined;
  return /^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value) ? value : undefined;
}

function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && Boolean(entry.trim())) : [];
}

function normalizeStringArrayRecord(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .map(([key, entries]) => [key, normalizeStringArray(entries)]));
}

function normalizeMonsterLibrary(value: unknown): MonsterLibraryOrganization {
  const item = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const folders = item.folderByMonsterID && typeof item.folderByMonsterID === 'object'
    ? Object.fromEntries(Object.entries(item.folderByMonsterID as Record<string, unknown>)
        .filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    : {};
  return {
    favoriteIDs: normalizeStringArray(item.favoriteIDs),
    recentIDs: normalizeStringArray(item.recentIDs).slice(0, 20),
    tagsByMonsterID: normalizeStringArrayRecord(item.tagsByMonsterID),
    folderByMonsterID: folders,
    campaignIDsByMonsterID: normalizeStringArrayRecord(item.campaignIDsByMonsterID),
  };
}

function normalizeCustomEquipment(value: unknown): EquipmentCatalogItem | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (!name) return null;
  const description = typeof item.mechanics === 'string'
    ? item.mechanics
    : typeof item.summary === 'string' ? item.summary : '';
  return {
    id: typeof item.id === 'string' ? item.id : `custom-equipment-${generateUUID()}`,
    name,
    category: Object.values(EquipmentCategoryValues).includes(item.category as EquipmentCatalogItem['category'])
      ? item.category as EquipmentCatalogItem['category']
      : EquipmentCategoryValues.ADVENTURING_SUPPLIES,
    subtype: 'Custom Item',
    summary: typeof item.summary === 'string' ? item.summary : description,
    mechanics: description,
    properties: Array.isArray(item.properties) ? item.properties.filter((entry): entry is string => typeof entry === 'string') : [],
    slot: Object.values(EquipmentSlotValues).includes(item.slot as EquipmentCatalogItem['slot'])
      ? item.slot as EquipmentCatalogItem['slot']
      : EquipmentSlotValues.CARRIED,
    sourcePage: 'Custom Item',
  };
}

function normalizeMonster(value: unknown): Monster {
  if (!value || typeof value !== 'object') return createCustomMonster();
  const item = value as Record<string, unknown>;
  const level = Math.min(20, Math.max(-1, Math.trunc(asNumber(item.level, 1))));
  const type = normalizeMonsterType(item.type);
  const role = normalizeMonsterRole(item.role);
  const baseline = createCustomMonster(level, type, role);
  const legacyTraits = Array.isArray(item.traits) ? item.traits : [];
  const legacyActions = Array.isArray(item.actions) ? item.actions : [];
  const suppliedAbilities = Array.isArray(item.abilities)
    ? item.abilities
        .filter((ability) => {
          if (!ability || typeof ability !== 'object') return false;
          const record = ability as Record<string, unknown>;
          return 'kind' in record || 'details' in record || 'cost' in record;
        })
        .map(normalizeAbility)
        .filter((entry): entry is MonsterAbility => entry !== null)
    : [];
  const migratedAbilities: MonsterAbility[] = suppliedAbilities.length > 0
    ? suppliedAbilities
    : [
        ...legacyTraits.map((trait) => normalizeAbility({
          ...(trait as Record<string, unknown>),
          kind: MonsterAbilityKindValues.FEATURE,
        })),
        ...legacyActions.map((action) => normalizeAbility({
          ...(action as Record<string, unknown>),
          kind: MonsterAbilityKindValues.ACTION,
        })),
      ].filter((entry): entry is MonsterAbility => entry !== null);
  const legacySpeed = item.speed && typeof item.speed === 'object'
    ? Object.values(item.speed as Record<string, unknown>)[0]
    : item.speed;

  return {
    ...baseline,
    id: typeof item.id === 'string' ? item.id : generateUUID(),
    name: typeof item.name === 'string' && item.name.trim() ? item.name : 'Unnamed Monster',
    hp: asNumber(item.hp ?? item.stamina, baseline.hp),
    physicalDefense: asNumber(item.physicalDefense ?? item.ac, baseline.physicalDefense),
    arcaneDefense: asNumber(item.arcaneDefense ?? item.ac, baseline.arcaneDefense),
    attackBonus: asNumber(item.attackBonus, baseline.attackBonus),
    saveDC: asNumber(item.saveDC, baseline.saveDC),
    damage: asNumber(item.damage, baseline.damage),
    notes: typeof item.notes === 'string' ? item.notes : '',
    sourceBook: typeof item.sourceBook === 'string' ? item.sourceBook : undefined,
    sourcePage: item.sourcePage === undefined ? undefined : asNumber(item.sourcePage, 0),
    publishedRole: typeof item.publishedRole === 'string' ? item.publishedRole : undefined,
    size: typeof item.size === 'string' ? item.size : baseline.size,
    creatureType: typeof item.creatureType === 'string'
      ? item.creatureType
      : typeof item.type === 'string' && !Object.values(MonsterTypeValues).includes(item.type as MonsterType)
        ? item.type
        : '',
    descriptionText: typeof item.descriptionText === 'string' ? item.descriptionText : '',
    tactics: typeof item.tactics === 'string' ? item.tactics : '',
    lore: typeof item.lore === 'string' ? item.lore : '',
    actionPoints: asNumber(item.actionPoints, monsterActionPoints(type)),
    reactionPoints: asNumber(item.reactionPoints, monsterReactionPoints(type)),
    speed: asNumber(legacySpeed, baseline.speed),
    speedType: typeof item.speedType === 'string' ? item.speedType : baseline.speedType,
    primeModifier: asNumber(item.primeModifier, baseline.primeModifier),
    combatMastery: asNumber(item.combatMastery, baseline.combatMastery),
    might: asNumber(item.might, baseline.might),
    agility: asNumber(item.agility, baseline.agility),
    charisma: asNumber(item.charisma, baseline.charisma),
    intelligence: asNumber(item.intelligence, baseline.intelligence),
    training: typeof item.training === 'string' ? item.training : '',
    skills: typeof item.skills === 'string' ? item.skills : '',
    senses: typeof item.senses === 'string' ? item.senses : '',
    languages: Array.isArray(item.languages)
      ? item.languages.join(', ')
      : typeof item.languages === 'string' ? item.languages : '',
    otherSpeeds: typeof item.otherSpeeds === 'string' ? item.otherSpeeds : '',
    reductions: typeof item.reductions === 'string' ? item.reductions : '',
    resistances: typeof item.resistances === 'string' ? item.resistances : '',
    vulnerabilities: typeof item.vulnerabilities === 'string' ? item.vulnerabilities : '',
    immunities: typeof item.immunities === 'string' ? item.immunities : '',
    abilities: migratedAbilities,
    tags: normalizeStringArray(item.tags),
    environments: normalizeStringArray(item.environments),
    artworkDataURL: normalizeMonsterImage(item.artworkDataURL),
    tokenDataURL: normalizeMonsterImage(item.tokenDataURL),
  };
}

function normalizeTeam(value: unknown): CombatantTeam {
  const normalized = String(value ?? '').toLowerCase();
  if (normalized === 'enemies') return CombatantTeamValues.ENEMIES;
  if (normalized === 'neutral') return CombatantTeamValues.NEUTRAL;
  return CombatantTeamValues.HEROES;
}

function normalizeCombatCondition(value: unknown): CombatConditionEffect | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (!name) return null;
  const expiresAt = ['Manual', 'Start of Turn', 'End of Turn', 'Start of Round', 'End of Round'].includes(String(item.expiresAt))
    ? item.expiresAt as CombatConditionEffect['expiresAt']
    : 'Manual';
  return {
    id: typeof item.id === 'string' ? item.id : generateUUID(),
    name,
    level: Math.min(10, Math.max(1, Math.trunc(asNumber(item.level, 1)))),
    source: typeof item.source === 'string' ? item.source : '',
    remainingRounds: item.remainingRounds === undefined ? undefined : Math.max(0, Math.trunc(asNumber(item.remainingRounds, 0))),
    expiresAt,
    saveDC: item.saveDC === undefined ? undefined : asNumber(item.saveDC, 0),
    description: typeof item.description === 'string' ? item.description : undefined,
  };
}

function normalizeCombatant(value: unknown): Combatant {
  const item = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const maxHP = asNumber(item.maxHP ?? item.maxStamina, 1);
  const maxAP = asNumber(item.maxAP, 4);
  const status = typeof item.status === 'string' ? item.status.trim() : '';
  const conditions = Array.isArray(item.conditions)
    ? item.conditions.filter((condition): condition is string => typeof condition === 'string')
    : status ? [status] : [];
  return {
    id: typeof item.id === 'string' ? item.id : generateUUID(),
    name: typeof item.name === 'string' ? item.name : 'Unnamed Combatant',
    team: normalizeTeam(item.team),
    maxHP,
    hp: asNumber(item.hp ?? item.stamina, maxHP),
    maxAP,
    ap: asNumber(item.ap, maxAP),
    reactionPoints: asNumber(item.reactionPoints, 0),
    currentReactionPoints: asNumber(item.currentReactionPoints, asNumber(item.reactionPoints, 0)),
    conditions,
    hasActed: Boolean(item.hasActed),
    sourceMonsterID: typeof item.sourceMonsterID === 'string' ? item.sourceMonsterID : undefined,
    sourceCharacterID: typeof item.sourceCharacterID === 'string' ? item.sourceCharacterID : undefined,
    sourcePartyCampaignID: typeof item.sourcePartyCampaignID === 'string' ? item.sourcePartyCampaignID : undefined,
    sourcePartyMemberID: typeof item.sourcePartyMemberID === 'string' ? item.sourcePartyMemberID : undefined,
    physicalDefense: item.physicalDefense === undefined ? undefined : asNumber(item.physicalDefense, 0),
    arcaneDefense: item.arcaneDefense === undefined ? undefined : asNumber(item.arcaneDefense, 0),
    attackBonus: item.attackBonus === undefined ? undefined : asNumber(item.attackBonus, 0),
    saveDC: item.saveDC === undefined ? undefined : asNumber(item.saveDC, 0),
    speed: item.speed === undefined ? undefined : asNumber(item.speed, 0),
    monsterAbilities: Array.isArray(item.monsterAbilities)
      ? item.monsterAbilities.map(normalizeAbility).filter((entry): entry is MonsterAbility => entry !== null)
      : undefined,
    tokenDataURL: normalizeMonsterImage(item.tokenDataURL),
    initiative: item.initiative === undefined ? undefined : asNumber(item.initiative, 0),
    initiativeBonus: item.initiativeBonus === undefined ? undefined : asNumber(item.initiativeBonus, 0),
    turnState: ['Ready', 'Active', 'Delayed', 'Readied', 'Skipped', 'Defeated', 'Escaped', 'Surrendered', 'Captured'].includes(String(item.turnState))
      ? item.turnState as Combatant['turnState'] : 'Ready',
    activeConditions: Array.isArray(item.activeConditions)
      ? item.activeConditions.map(normalizeCombatCondition).filter((entry): entry is CombatConditionEffect => entry !== null)
      : conditions.map((label) => {
          const match = label.match(/^(.*?)\s+(\d+)$/);
          return { id: generateUUID(), name: match?.[1] ?? label, level: Number(match?.[2] ?? 1), source: 'Legacy combat', expiresAt: 'Manual' as const };
        }),
    visibility: item.visibility === 'Hidden' ? 'Hidden' : 'Visible',
    maxStamina: item.maxStamina === undefined ? undefined : Math.max(0, asNumber(item.maxStamina, 0)),
    stamina: item.stamina === undefined ? undefined : Math.max(0, asNumber(item.stamina, 0)),
    maxMana: item.maxMana === undefined ? undefined : Math.max(0, asNumber(item.maxMana, 0)),
    mana: item.mana === undefined ? undefined : Math.max(0, asNumber(item.mana, 0)),
    reductions: typeof item.reductions === 'string' ? item.reductions : undefined,
    resistances: typeof item.resistances === 'string' ? item.resistances : undefined,
    vulnerabilities: typeof item.vulnerabilities === 'string' ? item.vulnerabilities : undefined,
    immunities: typeof item.immunities === 'string' ? item.immunities : undefined,
    movementDetails: typeof item.movementDetails === 'string' ? item.movementDetails : undefined,
  };
}

function normalizeCampaignRecord(value: unknown): CampaignRecord | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const rawParty = item.party && typeof item.party === 'object'
    ? item.party as Record<string, unknown>
    : null;
  const role: CampaignPartyLink['role'] | null = rawParty?.role === 'gm' || rawParty?.role === 'co-gm' || rawParty?.role === 'player' ? rawParty.role : null;
  const party = rawParty && typeof rawParty.partyId === 'string' && role
    ? {
        partyId: rawParty.partyId,
        role,
        inviteCode: typeof rawParty.inviteCode === 'string' ? rawParty.inviteCode : undefined,
        characterId: typeof rawParty.characterId === 'string' ? rawParty.characterId : undefined,
      }
    : undefined;
  return {
    id: typeof item.id === 'string' ? item.id : generateUUID(),
    name: typeof item.name === 'string' && item.name.trim() ? item.name : 'Unnamed Campaign',
    notes: Array.isArray(item.notes) ? item.notes.flatMap((note) => {
      if (!note || typeof note !== 'object') return [];
      const entry = note as Record<string, unknown>;
      return [{
        id: typeof entry.id === 'string' ? entry.id : generateUUID(),
        title: typeof entry.title === 'string' ? entry.title : 'Untitled Note',
        body: typeof entry.body === 'string' ? entry.body : '',
      }];
    }) : [],
    party,
    appearance: normalizeCampaignAppearance(item.appearance),
  };
}

function normalizeCombat(value: unknown): SavedCombat {
  const item = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const combatants = Array.isArray(item.combatants) ? item.combatants.map(normalizeCombatant) : [];
  const combatantIDs = new Set(combatants.map(({ id }) => id));
  const initiativeOrder = [
    ...normalizeStringArray(item.initiativeOrder).filter((id) => combatantIDs.has(id)),
    ...combatants.map(({ id }) => id).filter((id) => !normalizeStringArray(item.initiativeOrder).includes(id)),
  ];
  const status = item.status === 'Paused' || item.status === 'Completed' ? item.status : 'Active';
  const history: CombatHistoryEntry[] = Array.isArray(item.history) ? item.history.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const record = entry as Record<string, unknown>;
    return [{
      id: typeof record.id === 'string' ? record.id : generateUUID(),
      timestamp: typeof record.timestamp === 'string' ? record.timestamp : new Date().toISOString(),
      round: Math.max(1, Math.trunc(asNumber(record.round, 1))),
      kind: ['Turn', 'Damage', 'Healing', 'Condition', 'Resource', 'Roster', 'Note', 'System'].includes(String(record.kind)) ? record.kind as CombatHistoryEntry['kind'] : 'System',
      text: typeof record.text === 'string' ? record.text : '',
      private: Boolean(record.private),
    }];
  }).slice(-150) : [];
  const undoStack: CombatUndoSnapshot[] = Array.isArray(item.undoStack) ? item.undoStack.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const record = entry as Record<string, unknown>;
    const snapshotCombatants = Array.isArray(record.combatants) ? record.combatants.map(normalizeCombatant) : [];
    const snapshotStatus: CombatUndoSnapshot['status'] = record.status === 'Paused' || record.status === 'Completed' ? record.status : 'Active';
    return [{
      id: typeof record.id === 'string' ? record.id : generateUUID(),
      label: typeof record.label === 'string' ? record.label : 'Previous change',
      round: Math.max(1, Math.trunc(asNumber(record.round, 1))),
      combatants: snapshotCombatants,
      initiativeOrder: normalizeStringArray(record.initiativeOrder),
      activeCombatantID: typeof record.activeCombatantID === 'string' ? record.activeCombatantID : undefined,
      status: snapshotStatus,
      completedAt: typeof record.completedAt === 'string' ? record.completedAt : undefined,
    }];
  }).slice(-8) : [];
  return {
    id: typeof item.id === 'string' ? item.id : generateUUID(),
    name: typeof item.name === 'string' ? item.name : 'New Combat',
    combatants,
    round: Math.max(1, Math.trunc(asNumber(item.round, 1))),
    firstTeam: normalizeTeam(item.firstTeam),
    notes: typeof item.notes === 'string' ? item.notes : '',
    sourceEncounterID: typeof item.sourceEncounterID === 'string' ? item.sourceEncounterID : undefined,
    initiativeMode: item.initiativeMode === 'Individual' ? 'Individual' : 'Team',
    initiativeOrder,
    activeCombatantID: typeof item.activeCombatantID === 'string' && combatantIDs.has(item.activeCombatantID) ? item.activeCombatantID : undefined,
    status,
    history,
    undoStack,
    startedAt: typeof item.startedAt === 'string' ? item.startedAt : undefined,
    completedAt: typeof item.completedAt === 'string' ? item.completedAt : undefined,
    summary: typeof item.summary === 'string' ? item.summary : undefined,
    playerView: Boolean(item.playerView),
  };
}

function normalizeEncounter(value: unknown): Encounter {
  const item = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const rawEntries = Array.isArray(item.entries)
    ? item.entries
    : Array.isArray(item.monsters)
      ? item.monsters.map((monster) => ({ id: generateUUID(), monster, count: 1 }))
      : [];
  return {
    id: typeof item.id === 'string' ? item.id : generateUUID(),
    name: typeof item.name === 'string' ? item.name : 'New Encounter',
    partyLevels: Array.isArray(item.partyLevels)
      ? item.partyLevels.map((level) => Math.min(20, Math.max(1, Math.trunc(asNumber(level, 1)))))
      : [1, 1, 1, 1],
    partyCharacters: Array.isArray(item.partyCharacters) ? item.partyCharacters.flatMap((partyCharacter) => {
      if (!partyCharacter || typeof partyCharacter !== 'object') return [];
      const record = partyCharacter as Record<string, unknown>;
      if (typeof record.partyId !== 'string' || typeof record.memberId !== 'string' || !record.character) return [];
      return [{
        id: typeof record.id === 'string' ? record.id : generateUUID(),
        partyId: record.partyId,
        memberId: record.memberId,
        partyName: typeof record.partyName === 'string' ? record.partyName : 'Connected Campaign',
        memberName: typeof record.memberName === 'string' ? record.memberName : 'DC20 Player',
        character: normalizeCharacter(record.character),
      }];
    }) : [],
    entries: rawEntries.flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return [];
      const record = entry as Record<string, unknown>;
      return [{
        id: typeof record.id === 'string' ? record.id : generateUUID(),
        monster: normalizeMonster(record.monster),
        count: Math.max(1, Math.trunc(asNumber(record.count, 1))),
      }];
    }),
    notes: typeof item.notes === 'string' ? item.notes : '',
  };
}

function normalizeAvatarDataURL(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 180_000) return undefined;
  return /^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value) ? value : undefined;
}

function normalizeCharacter(value: unknown): Character {
  const item = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const rawAttributes = item.attributes && typeof item.attributes === 'object'
    ? item.attributes as Record<string, unknown> : {};
  const normalizeAttribute = (name: string): number => {
    const raw = rawAttributes[name];
    const record = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    const stored = asNumber(record.score ?? record.modifier ?? item[name.toLowerCase()], 0);
    const dc20Value = Math.abs(stored) > 7 ? Math.floor((stored - 10) / 2) : stored;
    return Math.min(7, Math.max(-2, Math.trunc(dc20Value)));
  };
  const might = normalizeAttribute(DC20Attributes.MIGHT);
  const agility = normalizeAttribute(DC20Attributes.AGILITY);
  const charisma = normalizeAttribute(DC20Attributes.CHARISMA);
  const intelligence = normalizeAttribute(DC20Attributes.INTELLIGENCE);
  const level = Math.min(20, Math.max(1, Math.trunc(asNumber(item.level, 1))));
  const characterClass = typeof item.class === 'string'
    ? item.class : typeof item.characterClass === 'string' ? item.characterClass : 'Champion';
  const fallbackHP = Math.max(1, classHealth(characterClass, level) + might);
  const maxHealthPoints = Math.max(1, asNumber(item.maxHealthPoints ?? item.maxHP, fallbackHP));
  const maxStamina = Math.max(0, asNumber(item.maxStamina ?? item.stamina, 0));
  const maxMana = Math.max(0, asNumber(item.maxManaPoints ?? item.mana, 0));
  const rawBuild = item.build && typeof item.build === 'object'
    ? item.build as Record<string, unknown>
    : {};
  const legacyLanguages = rawBuild.languageMasteries && typeof rawBuild.languageMasteries === 'object'
    ? rawBuild.languageMasteries as Record<string, unknown>
    : {};
  const rawFluencies = rawBuild.languageFluencies && typeof rawBuild.languageFluencies === 'object'
    ? rawBuild.languageFluencies as Record<string, unknown>
    : legacyLanguages;
  const languageFluencies = Object.fromEntries(Object.entries(rawFluencies).map(([language, value]) => {
    if (value === 'Fluent' || value === 'Master' || value === 'Grandmaster') return [language, 'Fluent'];
    if (value === 'Limited' || value === 'Novice' || value === 'Adept' || value === 'Expert') return [language, language === 'Common' ? 'Fluent' : 'Limited'];
    return [language, 'Untrained'];
  }));
  languageFluencies.Common = 'Fluent';
  const build: CharacterBuildData = {
    ...defaultBuild(),
    ...rawBuild,
    attributeAssignments: Array.isArray(rawBuild.attributeAssignments)
      ? rawBuild.attributeAssignments.slice(0, 4) as CharacterBuildData['attributeAssignments']
      : [],
    attributeBonusPoints: rawBuild.attributeBonusPoints && typeof rawBuild.attributeBonusPoints === 'object'
      ? rawBuild.attributeBonusPoints as CharacterBuildData['attributeBonusPoints']
      : {},
    languageFluencies: languageFluencies as CharacterBuildData['languageFluencies'],
    restPoints: Math.min(maxHealthPoints, Math.max(0, asNumber(rawBuild.restPoints, maxHealthPoints))),
    shortRestsTaken: Math.min(2, Math.max(0, Math.trunc(asNumber(rawBuild.shortRestsTaken, 0)))),
    sheetCompanions: Array.isArray(rawBuild.sheetCompanions)
      ? rawBuild.sheetCompanions as CharacterBuildData['sheetCompanions']
      : [],
    sheetTrackedEffects: Array.isArray(rawBuild.sheetTrackedEffects)
      ? rawBuild.sheetTrackedEffects as CharacterBuildData['sheetTrackedEffects']
      : [],
  };
  const attributes = {
    Might: { name: DC20Attributes.MIGHT, score: might, modifier: might },
    Agility: { name: DC20Attributes.AGILITY, score: agility, modifier: agility },
    Charisma: { name: DC20Attributes.CHARISMA, score: charisma, modifier: charisma },
    Intelligence: { name: DC20Attributes.INTELLIGENCE, score: intelligence, modifier: intelligence },
  };
  return {
    id: typeof item.id === 'string' ? item.id : generateUUID(),
    name: typeof item.name === 'string' && item.name.trim() ? item.name : 'Unnamed Character',
    avatarDataURL: normalizeAvatarDataURL(item.avatarDataURL),
    level,
    ancestry: typeof item.ancestry === 'string' ? item.ancestry : 'Human',
    class: characterClass,
    subclass: typeof item.subclass === 'string' ? item.subclass : undefined,
    background: typeof item.background === 'string'
      ? item.background : typeof build.backgroundName === 'string' ? build.backgroundName : '',
    alignment: typeof item.alignment === 'string' ? item.alignment : '',
    attributes,
    primeModifier: Math.max(might, agility, charisma, intelligence),
    skillMasteries: item.skillMasteries && typeof item.skillMasteries === 'object'
      ? item.skillMasteries as Character['skillMasteries'] : {},
    tradeMasteries: item.tradeMasteries && typeof item.tradeMasteries === 'object'
      ? item.tradeMasteries as Character['tradeMasteries'] : {},
    languages: Array.isArray(item.languages)
      ? item.languages.filter((entry): entry is string => typeof entry === 'string') : ['Common'],
    healthPoints: Math.min(maxHealthPoints, Math.max(0, asNumber(item.healthPoints ?? item.currentHP, maxHealthPoints))),
    maxHealthPoints,
    stamina: Math.min(maxStamina, Math.max(0, asNumber(item.stamina ?? item.currentStamina, maxStamina))),
    maxStamina,
    manaPoints: Math.min(maxMana, Math.max(0, asNumber(item.manaPoints ?? item.currentMana, maxMana))),
    maxManaPoints: maxMana,
    currentAP: Math.max(0, asNumber(item.currentAP, 4)),
    maxAP: Math.max(1, asNumber(item.maxAP, 4)),
    physicalDefense: asNumber(item.physicalDefense ?? item.defense, 8 + combatMastery(level) + agility + intelligence),
    arcaneDefense: asNumber(item.arcaneDefense, 8 + combatMastery(level) + might + charisma),
    combatMastery: combatMastery(level),
    saveDC: asNumber(item.saveDC, 10 + Math.max(might, agility, charisma, intelligence) + combatMastery(level)),
    speed: Math.max(0, asNumber(item.speed, 5)),
    defense: asNumber(item.defense ?? item.physicalDefense, 8 + combatMastery(level) + agility + intelligence),
    injuries: Array.isArray(item.injuries) ? item.injuries as Character['injuries'] : [],
    skills: Array.isArray(item.skills) ? item.skills as Character['skills'] : [],
    equipment: Array.isArray(item.equipment) ? item.equipment as Character['equipment'] : [],
    inventoryItems: Array.isArray(item.inventoryItems) ? item.inventoryItems as Character['inventoryItems'] : [],
    gold: Math.max(0, Math.trunc(asNumber(item.gold, 0))),
    bronze: Math.max(0, Math.trunc(asNumber(item.bronze, 0))),
    silver: Math.max(0, Math.trunc(asNumber(item.silver, 0))),
    platinum: Math.max(0, Math.trunc(asNumber(item.platinum, 0))),
    spells: Array.isArray(item.spells) ? item.spells as Character['spells'] : [],
    maneuvers: Array.isArray(item.maneuvers) ? item.maneuvers as Character['maneuvers'] : [],
    vaultEntries: Array.isArray(item.vaultEntries)
      ? item.vaultEntries.map(normalizeVaultEntry).filter((entry): entry is GmVaultEntry => entry !== null)
      : [],
    notes: typeof item.notes === 'string' ? item.notes : '',
    build,
  };
}

export function migratePersistedState(value: unknown): PersistedCampaignState {
  const state = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const rawCampaignData = state.campaignData && typeof state.campaignData === 'object'
    ? state.campaignData as Record<string, unknown>
    : {};
  const customEquipment = Array.isArray(rawCampaignData.customEquipment)
    ? rawCampaignData.customEquipment.map(normalizeCustomEquipment).filter((item): item is EquipmentCatalogItem => item !== null)
    : [];
  const customEquipmentByID = new Map(customEquipment.map((item) => [item.id, item]));
  const customPalettes = Array.isArray(state.customPalettes)
    ? state.customPalettes.map(normalizeThemePalette).filter((palette): palette is ThemePalette => palette !== null)
    : [];
  const characters = Array.isArray(state.characters) ? state.characters.map(normalizeCharacter).map((character) => ({
    ...character,
    inventoryItems: (character.inventoryItems ?? []).map((inventory) => inventory.itemSnapshot
      ? inventory
      : customEquipmentByID.has(inventory.equipmentID)
        ? { ...inventory, itemSnapshot: customEquipmentByID.get(inventory.equipmentID) }
        : inventory),
  })) : [];
  return {
    currentSection: Object.values(HubSectionValues).includes(state.currentSection as HubSection)
      ? state.currentSection as HubSection
      : 'Dashboard',
    campaignData: {
      ...defaultCampaignData,
      title: typeof rawCampaignData.title === 'string' && rawCampaignData.title !== 'The Amethyst Chronicle'
        ? rawCampaignData.title
        : defaultCampaignData.title,
      notes: typeof rawCampaignData.notes === 'string' ? rawCampaignData.notes : defaultCampaignData.notes,
      campaigns: Array.isArray(rawCampaignData.campaigns)
        ? rawCampaignData.campaigns.map(normalizeCampaignRecord).filter((campaign): campaign is CampaignRecord => campaign !== null)
        : [],
      customMonsters: Array.isArray(rawCampaignData.customMonsters)
        ? rawCampaignData.customMonsters.map(normalizeMonster)
        : [],
      customEquipment,
      vaultEntries: Array.isArray(rawCampaignData.vaultEntries)
        ? rawCampaignData.vaultEntries.map(normalizeVaultEntry).filter((entry): entry is GmVaultEntry => entry !== null)
        : [],
      encounters: Array.isArray(rawCampaignData.encounters)
        ? rawCampaignData.encounters.map(normalizeEncounter)
        : [],
      combats: Array.isArray(rawCampaignData.combats)
        ? rawCampaignData.combats.map(normalizeCombat)
        : [],
      monsterLibrary: normalizeMonsterLibrary(rawCampaignData.monsterLibrary),
    },
    characters,
    selectedCharacterId: typeof state.selectedCharacterId === 'string' ? state.selectedCharacterId : null,
    selectedMonsterId: typeof state.selectedMonsterId === 'string' ? state.selectedMonsterId : null,
    selectedEncounterId: typeof state.selectedEncounterId === 'string' ? state.selectedEncounterId : null,
    selectedCombatId: typeof state.selectedCombatId === 'string' ? state.selectedCombatId : null,
    selectedCampaignId: typeof state.selectedCampaignId === 'string' ? state.selectedCampaignId : null,
    isDarkMode: typeof state.isDarkMode === 'boolean' ? state.isDarkMode : true,
    selectedPaletteID: typeof state.selectedPaletteID === 'string'
      ? themePalette(state.selectedPaletteID, customPalettes).id
      : DEFAULT_PALETTE_ID,
    customPalettes,
    appearanceSettings: normalizeAppearanceSettings(state.appearanceSettings, typeof state.isDarkMode === 'boolean' ? state.isDarkMode : undefined),
    lastSavedAt: typeof state.lastSavedAt === 'string' ? state.lastSavedAt : null,
  };
}

export function parseCampaignBackup(value: unknown): PersistedCampaignState {
  const document = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  if (document.format === 'dc20hub-0.11') throw new Error('Open 0.11 to restore this backup.');
  const state = document.format === 'dc20hub-web-backup' && document.state && typeof document.state === 'object'
    ? document.state
    : value;
  return migratePersistedState(state);
}

const campaignState: StateCreator<CampaignStore> = (set, get) => ({
      currentSection: 'Dashboard',
      campaignData: defaultCampaignData,
      characters: [],
      selectedCharacterId: null,
      selectedMonsterId: null,
      selectedEncounterId: null,
      selectedCombatId: null,
      selectedCampaignId: null,
      isDarkMode: true,
      selectedPaletteID: DEFAULT_PALETTE_ID,
      customPalettes: [],
      appearanceSettings: { ...defaultAppearanceSettings },
      lastSavedAt: null,

      setCurrentSection: (section) => set({ currentSection: section }),
      updateCampaignData: (data) => set((state) => ({ campaignData: { ...state.campaignData, ...data } })),
      addCharacter: (character) => set((state) => ({ characters: [...state.characters, character] })),
      updateCharacter: (character) => set((state) => {
        const previous = state.characters.find((existing) => existing.id === character.id);
        const combats = state.campaignData.combats.map((combat) => ({
          ...combat,
          combatants: combat.combatants.map((combatant) => {
            if (combatant.sourceCharacterID !== character.id) return combatant;
            const damage = Math.max(0, combatant.maxHP - combatant.hp);
            const spentAP = Math.max(0, combatant.maxAP - combatant.ap);
            const suffix = previous && combatant.name.startsWith(previous.name)
              ? combatant.name.slice(previous.name.length) : '';
            return {
              ...combatant,
              name: `${character.name}${suffix}`,
              maxHP: character.maxHealthPoints,
              hp: character.betaHero ? character.healthPoints : Math.max(0, character.maxHealthPoints - damage),
              maxAP: character.maxAP,
              ap: character.betaHero ? character.currentAP : Math.max(0, character.maxAP - spentAP),
              physicalDefense: character.physicalDefense,
              arcaneDefense: character.arcaneDefense,
              attackBonus: character.primeModifier + character.combatMastery,
              saveDC: character.saveDC ?? 10 + character.primeModifier + character.combatMastery,
              speed: character.speed,
              maxStamina: character.maxStamina,
              stamina: Math.min(character.maxStamina, character.build?.currentStamina ?? character.stamina),
              maxMana: character.maxManaPoints,
              mana: Math.min(character.maxManaPoints, character.build?.currentMana ?? character.manaPoints),
              initiativeBonus: (character.attributes?.Agility?.modifier ?? character.primeModifier ?? 0) + character.combatMastery,
              activeConditions: Object.entries(character.build?.sheetConditionLevels ?? {}).flatMap(([name, level]) => {
                if (level <= 0) return [];
                const active = combatant.activeConditions?.find((condition) => condition.name === name);
                return [{ ...(active ?? { id: generateUUID(), source: 'Character sheet', expiresAt: 'Manual' as const }), name, level }];
              }),
            };
          }),
        }));
        return {
          characters: state.characters.map((existing) => existing.id === character.id ? character : existing),
          campaignData: { ...state.campaignData, combats },
        };
      }),
      deleteCharacter: (id) => set((state) => ({
        characters: state.characters.filter((character) => character.id !== id),
        selectedCharacterId: state.selectedCharacterId === id ? null : state.selectedCharacterId,
      })),
      selectCharacter: (id) => set({ selectedCharacterId: id }),
      selectMonster: (id) => set((state) => ({
        selectedMonsterId: id,
        campaignData: id ? {
          ...state.campaignData,
          monsterLibrary: {
            ...state.campaignData.monsterLibrary,
            recentIDs: [id, ...state.campaignData.monsterLibrary.recentIDs.filter((entry) => entry !== id)].slice(0, 20),
          },
        } : state.campaignData,
      })),
      selectEncounter: (id) => set({ selectedEncounterId: id }),
      selectCombat: (id) => set({ selectedCombatId: id }),
      selectCampaign: (id) => set({ selectedCampaignId: id }),
      toggleDarkMode: () => set((state) => ({
        isDarkMode: !state.isDarkMode,
        appearanceSettings: { ...state.appearanceSettings, mode: state.isDarkMode ? 'Light' : 'Dark' },
      })),
      setSelectedPalette: (id) => set((state) => ({ selectedPaletteID: themePalette(id, state.customPalettes).id })),
      updateAppearanceSettings: (changes) => set((state) => {
        const appearanceSettings = normalizeAppearanceSettings({ ...state.appearanceSettings, ...changes }, state.isDarkMode);
        return {
          appearanceSettings,
          isDarkMode: appearanceSettings.mode === 'Dark' ? true : appearanceSettings.mode === 'Light' ? false : state.isDarkMode,
        };
      }),
      saveCustomPalette: (palette) => set((state) => {
        const normalized = normalizeThemePalette({ ...palette, custom: true });
        if (!normalized) return state;
        const exists = state.customPalettes.some(({ id }) => id === normalized.id);
        return { customPalettes: exists ? state.customPalettes.map((entry) => entry.id === normalized.id ? normalized : entry) : [...state.customPalettes, normalized] };
      }),
      removeCustomPalette: (id) => set((state) => ({
        customPalettes: state.customPalettes.filter((palette) => palette.id !== id),
        selectedPaletteID: state.selectedPaletteID === id ? DEFAULT_PALETTE_ID : state.selectedPaletteID,
      })),
      resetAppearance: () => set({ isDarkMode: true, selectedPaletteID: DEFAULT_PALETTE_ID, appearanceSettings: { ...defaultAppearanceSettings } }),
      resetCustomPalettes: () => set((state) => ({ customPalettes: [], selectedPaletteID: state.customPalettes.some(({ id }) => id === state.selectedPaletteID) ? DEFAULT_PALETTE_ID : state.selectedPaletteID })),
      exportData: () => JSON.stringify({
        format: 'dc20hub-web-backup',
        version: STORE_VERSION,
        exportedAt: new Date().toISOString(),
        state: persistedSlice(get()),
      }, null, 2),
      exportCloudData: () => {
        const state = persistedSlice(get());
        if (state.appearanceSettings.syncScope === 'Device') {
          const deviceIndependent = { ...state } as Partial<PersistedCampaignState>;
          delete deviceIndependent.isDarkMode;
          delete deviceIndependent.selectedPaletteID;
          delete deviceIndependent.customPalettes;
          delete deviceIndependent.appearanceSettings;
          return JSON.stringify({ format: 'dc20hub-web-backup', version: STORE_VERSION, exportedAt: new Date().toISOString(), state: deviceIndependent });
        }
        return JSON.stringify({ format: 'dc20hub-web-backup', version: STORE_VERSION, exportedAt: new Date().toISOString(), state });
      },
      importData: (value) => set(parseCampaignBackup(value)),
      importCloudData: (value) => set((current) => {
        const document = value && typeof value === 'object' ? value as Record<string, unknown> : {};
        const raw = document.format === 'dc20hub-web-backup' && document.state && typeof document.state === 'object' ? document.state as Record<string, unknown> : document;
        const migrated = migratePersistedState(raw);
        if (current.appearanceSettings.syncScope === 'Device' || !raw.appearanceSettings) {
          return { ...migrated, isDarkMode: current.isDarkMode, selectedPaletteID: current.selectedPaletteID, customPalettes: current.customPalettes, appearanceSettings: current.appearanceSettings };
        }
        return migrated;
      }),
      saveCampaign: () => set({ lastSavedAt: new Date().toISOString() }),
      loadCampaign: () => undefined,
      addCampaign: (campaign) => set((state) => ({
        campaignData: { ...state.campaignData, campaigns: [...state.campaignData.campaigns, campaign] },
        selectedCampaignId: campaign.id,
      })),
      updateCampaign: (campaign) => set((state) => ({
        campaignData: {
          ...state.campaignData,
          campaigns: state.campaignData.campaigns.map((existing) => existing.id === campaign.id ? campaign : existing),
        },
      })),
      removeCampaign: (id) => set((state) => ({
        campaignData: {
          ...state.campaignData,
          campaigns: state.campaignData.campaigns.filter((campaign) => campaign.id !== id),
        },
        selectedCampaignId: state.selectedCampaignId === id ? null : state.selectedCampaignId,
      })),
      addCombat: (combat) => set((state) => ({
        campaignData: { ...state.campaignData, combats: [...state.campaignData.combats, combat] },
        selectedCombatId: combat.id,
      })),
      removeCombat: (id) => set((state) => ({
        campaignData: { ...state.campaignData, combats: state.campaignData.combats.filter((combat) => combat.id !== id) },
        selectedCombatId: state.selectedCombatId === id ? null : state.selectedCombatId,
      })),
      updateCombat: (combat) => set((state) => ({
        campaignData: {
          ...state.campaignData,
          combats: state.campaignData.combats.map((existing) => existing.id === combat.id ? combat : existing),
        },
      })),
      addEncounter: (encounter) => set((state) => ({
        campaignData: { ...state.campaignData, encounters: [...state.campaignData.encounters, encounter] },
        selectedEncounterId: encounter.id,
      })),
      updateEncounter: (encounter) => set((state) => ({
        campaignData: {
          ...state.campaignData,
          encounters: state.campaignData.encounters.map((existing) => existing.id === encounter.id ? encounter : existing),
        },
      })),
      removeEncounter: (id) => set((state) => ({
        campaignData: { ...state.campaignData, encounters: state.campaignData.encounters.filter((encounter) => encounter.id !== id) },
        selectedEncounterId: state.selectedEncounterId === id ? null : state.selectedEncounterId,
      })),
      addCustomMonster: (monster) => set((state) => ({
        campaignData: { ...state.campaignData, customMonsters: [...state.campaignData.customMonsters, monster] },
        selectedMonsterId: monster.id,
      })),
      updateCustomMonster: (monster) => set((state) => {
        const previous = state.campaignData.customMonsters.find(({ id }) => id === monster.id);
        if (!previous) return state;
        const encounters = state.campaignData.encounters.map((encounter) => ({
          ...encounter,
          entries: encounter.entries.map((entry) => entry.monster.id === monster.id ? { ...entry, monster } : entry),
        }));
        const combats = state.campaignData.combats.map((combat) => ({
          ...combat,
          combatants: combat.combatants.map((combatant) =>
            combatant.sourceMonsterID === monster.id
              ? synchronizeCombatant(combatant, monster, previous.name)
              : combatant),
        }));
        return {
          campaignData: {
            ...state.campaignData,
            customMonsters: state.campaignData.customMonsters.map((existing) => existing.id === monster.id ? monster : existing),
            encounters,
            combats,
          },
        };
      }),
      removeCustomMonster: (id) => set((state) => ({
        campaignData: {
          ...state.campaignData,
          customMonsters: state.campaignData.customMonsters.filter((monster) => monster.id !== id),
          monsterLibrary: {
            favoriteIDs: state.campaignData.monsterLibrary.favoriteIDs.filter((entry) => entry !== id),
            recentIDs: state.campaignData.monsterLibrary.recentIDs.filter((entry) => entry !== id),
            tagsByMonsterID: Object.fromEntries(Object.entries(state.campaignData.monsterLibrary.tagsByMonsterID).filter(([key]) => key !== id)),
            folderByMonsterID: Object.fromEntries(Object.entries(state.campaignData.monsterLibrary.folderByMonsterID).filter(([key]) => key !== id)),
            campaignIDsByMonsterID: Object.fromEntries(Object.entries(state.campaignData.monsterLibrary.campaignIDsByMonsterID).filter(([key]) => key !== id)),
          },
        },
        selectedMonsterId: state.selectedMonsterId === id ? null : state.selectedMonsterId,
      })),
      updateMonsterLibrary: (organization) => set((state) => ({
        campaignData: { ...state.campaignData, monsterLibrary: organization },
      })),
      addCustomEquipment: (item) => set((state) => ({
        campaignData: { ...state.campaignData, customEquipment: [...state.campaignData.customEquipment, item] },
      })),
      updateCustomEquipment: (item) => set((state) => ({
        campaignData: {
          ...state.campaignData,
          customEquipment: state.campaignData.customEquipment.map((existing) => existing.id === item.id ? item : existing),
        },
        characters: state.characters.map((character) => ({
          ...character,
          inventoryItems: (character.inventoryItems ?? []).map((inventory) => inventory.equipmentID === item.id
            ? { ...inventory, itemSnapshot: item }
            : inventory),
        })),
      })),
      removeCustomEquipment: (id) => set((state) => ({
        campaignData: {
          ...state.campaignData,
          customEquipment: state.campaignData.customEquipment.filter((item) => item.id !== id),
        },
        characters: state.characters.map((character) => ({
          ...character,
          inventoryItems: (character.inventoryItems ?? []).filter(({ equipmentID }) => equipmentID !== id),
        })),
      })),
      addVaultEntry: (entry) => set((state) => ({
        campaignData: { ...state.campaignData, vaultEntries: [...state.campaignData.vaultEntries, entry] },
      })),
      updateVaultEntry: (entry) => set((state) => ({
        campaignData: {
          ...state.campaignData,
          vaultEntries: state.campaignData.vaultEntries.map((existing) => existing.id === entry.id ? entry : existing),
        },
      })),
      removeVaultEntry: (id) => set((state) => ({
        campaignData: { ...state.campaignData, vaultEntries: state.campaignData.vaultEntries.filter((entry) => entry.id !== id) },
      })),
    });

const legacyStore = create<CampaignStore>()(
  persist(campaignState, {
      name: 'campaign-store',
      version: STORE_VERSION,
      migrate: (persistedState) => migratePersistedState(persistedState),
      merge: (persistedState, currentState) => ({ ...currentState, ...migratePersistedState(persistedState) }),
      partialize: persistedSlice,
    },
  ),
);

// The legacy sync provider owns the original persisted store. Other editions
// supply a per-account instance and serialize it inside their own save.
export const CampaignScope = createContext<StoreApi<CampaignStore>>(legacyStore);
export const createWorkspaceStore = () => createStore<CampaignStore>()(campaignState);
function useScopedCampaign(): CampaignStore;
function useScopedCampaign<T>(select: (state: CampaignStore) => T): T;
function useScopedCampaign<T>(select?: (state: CampaignStore) => T) {
  const store = useContext(CampaignScope);
  return useStore<StoreApi<CampaignStore>, T | CampaignStore>(store, select ?? ((state) => state));
}
export const useCampaignStore = Object.assign(useScopedCampaign, {
  getState: legacyStore.getState,
  setState: legacyStore.setState,
  subscribe: legacyStore.subscribe,
  persist: legacyStore.persist,
});
