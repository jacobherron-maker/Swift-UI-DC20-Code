import type { Character, DC20Attribute } from '../types/models';
import { generateUUID } from '../utils/gameUtils';

export const attributes = ['Might', 'Agility', 'Intelligence', 'Charisma'] as const;
export const ranks = ['Untrained', 'Novice', 'Adept', 'Expert', 'Master', 'Grandmaster'];
export const languages = [
  'Common Sign',
  'Human',
  'Dwarven',
  'Elvish',
  'Gnomish',
  'Halfling',
  'Orcish',
  'Giant',
  'Draconic',
  'Fey',
  'Elemental',
  'Celestial',
  'Fiend',
  'Deep Speech',
];
export const skillAttributes = [
  'Might',
  'Might',
  'Agility',
  'Agility',
  'Intelligence',
  'Intelligence',
  'Charisma',
  'Charisma',
  'Prime',
] as const;
type Named = { name: string; page: number };
type Progress = {
  level: number;
  hp: number;
  attributes?: number;
  skills?: number;
  trades?: number;
  mana?: number;
  spells?: number;
  stamina?: number;
  maneuvers?: number;
};
type Power = Named & {
  previousName: string | null;
  header: Record<string, string | null>;
  paragraphs: string[];
};
export interface Book {
  edition: string;
  rules: { title: string; chapter: string; group?: string; page: number; paragraphs: string[] }[];
  skills: Named[];
  trades: Named[];
  conditions: Named[];
  ancestries: Named[];
  generalTalents: Named[];
  classTalents: Named[];
  epicBoons: Named[];
  traits: (Named & { ancestry: string; description: string; points: number; default: boolean })[];
  gear: (Named & { kind: string; detail: string; pd: number; ad: number })[];
  classes: (Named & { previousName: string; subclasses: Named[]; progression: Progress[] })[];
  spells: Power[];
  maneuvers: Power[];
}
export function readBook(book: Book) {
  if (
    book.edition !== 'DC20 Beta 0.11' ||
    book.classes.length !== 13 ||
    book.spells.length !== 160 ||
    book.maneuvers.length !== 31 ||
    book.skills.length !== 9 ||
    book.trades.length !== 29 ||
    book.rules.length < 1000 ||
    !book.classes.every((c) => c.progression.length === 10)
  )
    throw Error('Incomplete 0.11 library');
  return book;
}
type Scores = Record<DC20Attribute, number>;
type Numbers = Record<string, number>;
export interface Hero {
  avatarDataURL?: string;
  inventory?: Character['inventoryItems'];
  vault?: Character['vaultEntries'];
  coins?: Pick<Character, 'gold' | 'silver' | 'bronze' | 'platinum'>;
  effects?: import('../types/models').CharacterTrackedEffect[];
  featureStates?: Record<string, boolean>;
  companions?: import('../types/models').CharacterCompanion[];

  id: string;
  name: string;
  level: number;
  profession: string;
  subclass: string;
  ancestry: string;
  second: string;
  background: string;
  notes: string;
  scores: Scores;
  saves: Scores;
  skills: Numbers;
  trades: Numbers;
  tongues: Numbers;
  traits: string[];
  talents: string[];
  paths: string[];
  boons: string[];
  spells: string[];
  maneuvers: string[];
  gear: string[];
  conditions: string[];
  spent: Numbers;
  bonuses: Numbers;
  skillExchange: number;
  tradeExchange: number;
  origin?: { id: string; name: string; review: string[]; reviewed?: number[] };
}
export function blank(): Hero {
  return {
    id: generateUUID(),
    name: '',
    level: 1,
    profession: 'Champion',
    subclass: '',
    ancestry: 'Human',
    second: '',
    scores: { Might: 3, Agility: 1, Intelligence: 0, Charisma: 0 },
    saves: { Might: 0, Agility: 0, Intelligence: 0, Charisma: 0 },
    background: '',
    notes: '',
    skills: {},
    trades: {},
    tongues: {},
    traits: [],
    talents: [],
    paths: [],
    boons: [],
    gear: [],
    spells: [],
    maneuvers: [],
    conditions: [],
    spent: {},
    bonuses: {},
    skillExchange: 0,
    tradeExchange: 0,
  };
}
export function availableTraits(h: Hero, b: Book) {
  const names = [h.ancestry, h.second];
  if (names.some((name) => ['Furborn', 'Featherborn', 'Finborn', 'Scaleborn', 'Chitinborn'].includes(name)))
    names.push('General Beast Traits');
  return b.traits
    .filter((t) => h.ancestry === 'Custom' || names.includes(t.ancestry))
    .filter((t, i, all) => all.findIndex((other) => other.name === t.name) === i);
}
export function tier(level: number) {
  return 1 + Math.floor(level / 5);
}
export function hitBonus(level: number, margin: number, critical: boolean) {
  return tier(level) * (Number(margin >= 5) + Number(margin >= 10) + Number(critical));
}
export function damage(amount: number, mode: string) {
  if (mode === 'Immune') return 0;
  if (mode === 'Resistant') return amount <= 1 ? 0 : Math.ceil(amount / 2);
  return mode === 'Vulnerable' ? amount * 2 : amount;
}
export const sum = (values: Numbers) => Object.values(values).reduce((a, b) => a + b, 0);
export function stats(h: Hero, b: Book) {
  const { level, scores } = h;
  const row = b.classes.find((c) => c.name === h.profession);
  const table = row?.progression.filter((x) => x.level <= level) ?? [];
  const total = (key: keyof Progress) => table.reduce((n, t) => n + (t[key] ?? 0), 0);
  const cm = Math.ceil(level / 2),
    prime = Math.max(...Object.values(scores)),
    stage = tier(level);
  const prestige = Math.max(0, level - 10);
  const extra = [13, 15, 18, 20].filter((l) => l <= level).length;
  const pathSlots = [2, 4, 6, 8].filter((l) => l <= level).length + prestige;
  const paths = h.paths.slice(0, pathSlots);
  const count = (items: string[], name: string) => items.filter((v) => v === name).length;
  const stacks = (name: string) => count(h.conditions, name);
  const exhaustion = stacks('Exhausted X');
  const boons = Number(level >= 15) + Number(level >= 20);
  const paragon = h.subclass === 'Paragon' ? [3, 7, 10].filter((l) => l <= level).length : 0;
  const talentSlots = pathSlots - boons + paragon;
  const talents = h.talents.slice(0, talentSlots);
  const talent = (name: string) => count(talents, name);
  const traitList = availableTraits(h, b);
  const selected = h.traits.map((name) => traitList.find((t) => t.name === name));
  const trait = (name: string) => selected.filter((t) => t?.name === name).length;
  const martial = count(paths, 'Martial') + talent('Martial Expansion');
  const magic = count(paths, 'Spellcaster') + talent('Spellcasting Expansion');
  const gear = b.gear.filter((item) => h.gear.includes(item.name));
  const bonus = (name: string) => h.bonuses[name] ?? 0;
  const speed = 2 * (trait('Quick') - trait('Slow'));
  const hp =
    total('hp') +
    scores.Might +
    (prestige ? prestige + 1 + scores.Might : 0) +
    martial +
    trait('HP Increase') +
    (level >= 6 ? talent('Healthy') * 6 : 0) +
    bonus('HP');
  const max: Numbers = {
    HP: Math.max(0, hp - stacks('Doomed X')),
    AP: Math.max(0, (h.conditions.includes('Surprised') ? 2 : 4) - stacks('Stunned X')),
    SP: Math.max(0, total('stamina') + martial + bonus('SP')),
    MP: Math.max(0, total('mana') + 3 * magic + bonus('MP')),
    Grit: 4 * Number(talent('Grit') > 0),
    Rest: Math.max(1, hp),
  };
  const current = (key: string) => Math.max(key === 'HP' ? -99 : 0, max[key] - (h.spent[key] ?? 0));
  const defense = trait('Defense Decrease');
  const pd =
    8 +
    cm +
    scores.Agility +
    scores.Intelligence +
    gear.reduce((a, g) => a + g.pd, 0) +
    trait('PD Increase') -
    defense +
    bonus('PD');
  const ad =
    8 +
    cm +
    scores.Might +
    scores.Charisma +
    gear.reduce((a, g) => a + g.ad, 0) +
    trait('AD Increase') -
    trait('AD Decrease') -
    defense +
    bonus('AD');
  const skillBudget =
    total('skills') +
    scores.Intelligence +
    extra +
    Number(level >= 11) +
    Number(level >= 15) +
    Number(level >= 16) +
    Number(level >= 20) +
    2 * trait('Skill Increase') +
    (h.profession === 'Bard' ? 2 : 0) -
    h.skillExchange +
    bonus('Skills');
  const tradeBudget =
    total('trades') + extra + Number(paragon > 0) + h.skillExchange * 2 - h.tradeExchange + bonus('Trades');
  const spellLimit =
    total('spells') +
    magic +
    Number(!total('spells') && paths.includes('Spellcaster')) +
    trait('Spell') +
    4 * talent('Spell Scholar') +
    (h.profession === 'Bard' ? 2 : 0) +
    bonus('Spells');
  const maneuverLimit = total('maneuvers') + martial + trait('Maneuver') + bonus('Maneuvers');
  const ancestryBudget = (h.ancestry === 'Custom' ? 4 : 5) + Number(level >= 5) * 2 + bonus('Ancestry');
  const ancestrySpent = selected.reduce((a, t) => a + (t?.points ?? 0), 0);
  const scoreBudget =
    4 +
    total('attributes') +
    extra +
    trait('Attribute Increase') -
    selected.filter((t) => t?.name.endsWith('Attribute Decrease')).length +
    bonus('Attributes');
  const saveBudget = scores.Charisma + 2;
  const checks: string[] = [];
  if (h.origin?.review.some((_, i) => !h.origin?.reviewed?.includes(i)))
    checks.push('Finish the 0.10.5 checklist in Edit character.');
  if (!row) checks.push('Choose a core class.');
  if (!h.ancestry) checks.push('Choose an ancestry.');
  if (level >= 3 && !h.subclass) checks.push('Choose a subclass.');
  if (sum(h.scores) !== scoreBudget || Object.values(h.scores).some((n) => n < -2 || n > stage + 2))
    checks.push('Check your attribute points.');
  if (sum(h.saves) !== saveBudget || Object.values(h.saves).some((n) => n < 0 || n > 3))
    checks.push('Allocate your Save Points.');
  if (ancestrySpent !== ancestryBudget || selected.includes(undefined))
    checks.push('Review your ancestry traits.');
  if (selected.reduce((a, t) => a + Math.min(0, t?.points ?? 0), 0) < -2)
    checks.push('Negative traits can grant at most 2 points.');
  const trainingSpent = (values: Numbers) =>
    sum(values) + Object.values(values).filter((n) => n > stage).length;
  if ([...Object.values(h.skills), ...Object.values(h.trades)].some((n) => n > stage + 1))
    checks.push('Lower any mastery more than one rank above your tier.');
  if (
    trainingSpent(h.skills) > skillBudget ||
    trainingSpent(h.trades) > tradeBudget ||
    sum(h.tongues) > 2 + h.tradeExchange * 2
  )
    checks.push('Reduce background point spending.');
  if (h.spells.length > spellLimit || h.maneuvers.length > maneuverLimit)
    checks.push('Review your known powers.');
  if (
    paths.filter(Boolean).length !== pathSlots ||
    talents.filter(Boolean).length !== talentSlots ||
    h.boons.filter(Boolean).length !== boons
  )
    checks.push('Complete progression choices.');
  if (talent('Healthy') && level < 6) checks.push('Healthy requires level 6.');
  if (talent('Spell Scholar') > 2) checks.push('Spell Scholar can be taken twice.');
  if (
    talents.some(
      (t) =>
        t &&
        talent(t) > 1 &&
        ![
          'Multiclass',
          'Origin Increase',
          'Martial Expansion',
          'Spellcasting Expansion',
          'Spell Scholar',
        ].includes(t),
    )
  )
    checks.push('Check duplicate talents.');
  return {
    max,
    current,
    stacks,
    exhaustion,
    trainingSpent,
    pd,
    ad,
    cm,
    prime,
    stage,
    saveBudget,
    skillBudget,
    tradeBudget,
    scoreBudget,
    ancestryBudget,
    ancestrySpent,
    pathSlots,
    talentSlots,
    boons,
    spellLimit,
    maneuverLimit,
    checks,
    heavy: gear.some((g) => g.kind === 'Heavy armor'),
    speed: Math.max(0, 5 + speed + bonus('Speed') - exhaustion),
    movement: Math.max(0, 2 + scores.Agility + 2 * trait('Quick') + bonus('Movement')),
  };
}
export function longRest(h: Hero): Hero {
  const conditions = h.conditions.filter((c) => c !== 'Doomed X');
  const exhausted = conditions.indexOf('Exhausted X');
  if (exhausted >= 0) conditions.splice(exhausted, 1);
  return { ...h, conditions, spent: { ...h.spent, AP: 0, SP: 0, MP: 0, Grit: 0, Rest: 0 } };
}
export function endTurn(h: Hero, b: Book): Hero {
  const { max } = stats(h, b);
  return {
    ...h,
    conditions: h.conditions.filter((c) => c !== 'Surprised'),
    spent: { ...h.spent, SP: Math.max(0, Math.min(max.SP, h.spent.SP ?? 0) - Math.ceil(max.SP / 2)) },
  };
}

// Convert into an editable draft. Never share mutable fields or IDs with the legacy store.
export function convert(old: Character, b: Book): Hero {
  const h = blank(),
    build = old.build;
  const review: string[] = [];
  h.origin = { id: old.id, name: old.name, review };
  h.name = old.name;
  h.avatarDataURL = old.avatarDataURL;
  h.coins = { gold: old.gold, silver: old.silver, bronze: old.bronze, platinum: old.platinum };
  h.inventory = [];
  h.level = old.level;
  h.background = [...new Set([old.background, build?.backgroundName, build?.backgroundStory])]
    .filter(Boolean)
    .join('\n');
  h.notes = [
    old.notes,
    old.alignment && 'Alignment — ' + old.alignment,
    ...(build?.characterNotes ?? []).map((n) => n.title + ' — ' + n.body),
  ]
    .filter(Boolean)
    .join('\n');
  const profession = b.classes.find((c) => c.previousName === old.class);
  h.profession = profession?.name ?? '';
  if (!profession) review.push(old.class + ' is a supplement. Choose a core class for this copy.');
  if (h.profession === 'Berserker') review.push('Barbarian → Berserker. Review Primal Strength and Rage.');
  const renames: Record<string, string> = {
    'Astral Self': 'Mystic Soul',
    Fey: 'Trickster',
    'Portal Mage': 'Gateweaver',
  };
  const sub = old.subclass ?? '';
  const mapped = renames[sub] ?? sub;
  if (sub && h.level >= 3) {
    if (profession && (mapped === 'Paragon' || profession.subclasses.some((s) => s.name === mapped)))
      h.subclass = mapped;
    if (sub !== h.subclass) review.push(sub + ' → ' + (h.subclass || 'choose a new subclass.'));
  }
  function ancestry(name: string) {
    if (!name || name === 'Custom' || b.ancestries.some((a) => a.name === name)) return name;
    review.push(
      name === 'Beastborn'
        ? 'Beastborn → choose Furborn, Featherborn, Finborn, Scaleborn or Chitinborn.'
        : name + ' needs a new ancestry choice.',
    );
    return '';
  }
  h.ancestry = ancestry(old.ancestry);
  h.second = ancestry(build?.ancestrySecondary ?? '');
  for (const a of attributes) h.scores[a] = old.attributes[a].score;
  for (const [kind, values] of [
    ['skills', old.skillMasteries],
    ['trades', old.tradeMasteries],
  ] as const) {
    for (const [name, rank] of Object.entries(values)) {
      if (ranks.indexOf(rank) <= 0) continue;
      if (b[kind].some((v) => v.name === name)) h[kind][name] = ranks.indexOf(rank);
      else
        review.push(
          name + ' (' + rank + ') needs reassignment. Check Animal Handling, Herbalism or another choice.',
        );
    }
  }
  for (const name of new Set([...(old.languages ?? []), ...Object.keys(build?.languageFluencies ?? {})])) {
    const value = build?.languageFluencies?.[name] ?? 'Fluent';
    if (name === 'Common' || value === 'Untrained') continue;
    const language = name === 'Dwarvish' ? 'Dwarven' : name === 'Fiendish' ? 'Fiend' : name;
    if (languages.includes(language)) h.tongues[language] = value === 'Limited' ? 1 : 2;
    else review.push('Review language — ' + name + ' (' + value + ')');
  }
  h.skillExchange = build?.skillPointsConvertedToTrades ?? 0;
  h.tradeExchange = build?.tradePointsConvertedToLanguages ?? 0;
  h.paths = Object.entries(build?.pathProgressionChoices ?? {})
    .sort(([a], [z]) => Number(a) - Number(z))
    .map(([, v]) => v);
  for (const [kind, names] of [
    ['spells', build?.selectedSpells?.length ? build.selectedSpells : (old.spells?.map((s) => s.name) ?? [])],
    [
      'maneuvers',
      build?.selectedManeuvers?.length ? build.selectedManeuvers : (old.maneuvers?.map((s) => s.name) ?? []),
    ],
  ] as const) {
    for (const name of names) {
      const power = b[kind].find((p) => p.previousName === name);
      if (power) h[kind].push(power.name);
      if (power?.name !== name) review.push(name + ' → ' + (power?.name ?? 'review this power.'));
    }
  }
  if (build?.selectedCantrips?.length) review.push('Review cantrips — ' + build.selectedCantrips.join(', '));
  for (const [feature, choices] of Object.entries(build?.classFeatureSelections ?? {})) {
    if (choices.length) review.push('Review ' + feature + ' — ' + choices.join(', '));
  }
  if (build?.selectedTalents?.length) review.push('Reselect talents — ' + build.selectedTalents.join(', '));
  if (build?.selectedAncestryTraitIDs?.length)
    review.push('Rebuild ancestry traits — ' + build.selectedAncestryTraitIDs.join(', '));
  const coins = (['platinum', 'gold', 'silver', 'bronze'] as const)
    .filter((key) => old[key])
    .map((key) => old[key] + ' ' + key);
  const inventory = (old.inventoryItems ?? []).map((i) => {
    const name = i.itemSnapshot?.name ?? i.equipmentID.split('|').pop()!;
    const target = name === 'Medicine Kit' ? 'Survival Kit' : name.replaceAll(' / ', ', ');
    const match = !i.itemSnapshot && b.gear.find((g) => g.name.toLowerCase() === target.toLowerCase());
    if (match)
      h.inventory!.push({
        id: generateUUID(),
        equipmentID: 'b11|' + match.name,
        quantity: i.quantity,
        isEquipped: false,
        source: 'added',
      });
    if (match && i.isEquipped && !h.gear.includes(match.name)) {
      const kind = (s: string) => (s.includes('armor') ? 'armor' : s);
      if (
        !['armor', 'Shield'].includes(kind(match.kind)) ||
        !b.gear.some((g) => h.gear.includes(g.name) && kind(g.kind) === kind(match.kind))
      )
        h.gear.push(match.name);
    }
    return (
      i.quantity +
      ' × ' +
      name +
      (match && match.name !== name ? ' → ' + match.name : '') +
      (i.isEquipped ? ' (equipped)' : '')
    );
  });
  h.notes = [
    h.notes,
    coins.length ? 'Coins — ' + coins.join(', ') : '',
    inventory.length ? '0.10.5 inventory — ' + inventory.join(', ') : '',
  ]
    .filter(Boolean)
    .join('\n');
  if (inventory.length)
    review.push('Check equipped items and revised properties. The original inventory is in Notes.');
  review.push(
    'Allocate Save Points and review class features. Track inventory, custom abilities and companions manually. This copy starts rested.',
  );
  return h;
}
