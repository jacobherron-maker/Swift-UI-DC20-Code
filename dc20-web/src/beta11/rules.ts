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
  rules: {
    title: string;
    chapter: string;
    group?: string;
    level?: number;
    subclass?: string;
    page: number;
    paragraphs: string[];
  }[];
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
  turnChecks?: Numbers;
  temporaryHP?: number;
  deathUnconscious?: boolean;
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
  const expert = Number(level >= 5);
  const master = Number(level >= 9);
  const isClass = (name: string) => Number(h.profession === name);
  const boons = Number(level >= 15) + Number(level >= 20);
  const paragon = h.subclass === 'Paragon' ? [3, 7, 10].filter((l) => l <= level).length : 0;
  const boon = (name: string) => count(h.boons.slice(0, boons), name);
  const talentSlots = pathSlots - boons + paragon + boon('Epic Talent');
  const talents = h.talents.slice(0, talentSlots);
  const talent = (name: string) => count(talents, name);
  const traitList = availableTraits(h, b);
  const selected = h.traits.map((name) => traitList.find((t) => t.name === name));
  const trait = (name: string) => selected.filter((t) => t?.name === name).length;
  const martial = count(paths, 'Martial') + talent('Martial Expansion');
  const magic = count(paths, 'Spellcaster') + talent('Spellcasting Expansion');
  const gear = b.gear.filter((item) => h.gear.includes(item.name));
  const bonus = (name: string) => h.bonuses[name] ?? 0;
  const unarmored = !gear.some((g) => g.kind.endsWith('armor'));
  const heavy = gear.some((g) => g.kind === 'Heavy armor');
  const martialTraining =
    martial > 0 ||
    trait('Martial Training') ||
    ['Berserker', 'Champion', 'Commander', 'Hunter'].includes(h.profession);
  const untrained =
    Number(heavy && !martialTraining) +
    Number(gear.some((g) => g.kind === 'Shield') && !martialTraining && !isClass('Spellblade'));
  const focusTraining = total('mana') > 0 || magic > 0 || talent('Spell Scholar') > 0;
  const focus = (property: string) =>
    focusTraining
      ? gear.reduce(
          (n, g) =>
            g.kind === 'Focus' && g.detail.includes(property)
              ? n + (g.detail.includes(property + ' x2') ? 2 : 1)
              : n,
          0,
        )
      : 0;
  const speed =
    2 * (trait('Quick') - trait('Slow') + isClass('Monk') + talent('Swift Berserker')) +
    (1 + expert) * isClass('Berserker');
  const staminaMastery = master * isClass('Champion') + 2 * boon('Warmaster');
  const manaMastery = master * isClass('Wizard');
  const spLimit = cm + staminaMastery;
  const mpLimit = cm + manaMastery + boon('Archmage');
  const saveBonus = 2 * boon('Transcendent');
  const immunity = (name: string) =>
    Boolean(
      (talent('Swift Berserker') && name === 'Surprised') ||
        (boon('Unbreakable') && name === 'Impaired X') ||
        (boon('Perfect Focus') && name === 'Dazed X') ||
        (boon('Perfect Senses') && ['Blinded', 'Deafened'].includes(name)) ||
        (boon('Transcendent') && ['Charmed', 'Dazed X', 'Doomed X', 'Intimidated', 'Taunted'].includes(name)),
    );
  const doomed = immunity('Doomed X') ? 0 : stacks('Doomed X');
  const healingPenalty = doomed + trait('Dampened Healing');
  const hp =
    total('hp') +
    scores.Might +
    (prestige ? prestige + 1 + scores.Might : 0) +
    martial +
    trait('HP Increase') +
    isClass('Berserker') * (3 + expert) +
    isClass('Warlock') * (1 + expert) +
    talent('Empowered Rage') +
    talent('Ascended Berserker') +
    talent('Empowered Contract') +
    (level >= 6 ? talent('Healthy') * 6 : 0) +
    bonus('HP');
  const hpMax = Math.max(0, hp - doomed);
  const onDoor = hpMax - (h.spent.HP ?? 0) <= 0;
  const deathThreshold = -prime - cm;
  const max: Numbers = {
    HP: hpMax,
    AP: Math.max(
      0,
      4 -
        (h.conditions.includes('Surprised') && !immunity('Surprised') ? 2 : 0) -
        stacks('Stunned X') -
        (onDoor ? 3 - trait('Orcish Resolve') : 0),
    ),
    SP: Math.max(0, total('stamina') + martial + staminaMastery + bonus('SP')),
    MP: Math.max(
      0,
      total('mana') +
        3 * magic +
        trait('Mana Increase') +
        isClass('Sorcerer') +
        2 * manaMastery +
        5 * boon('Archmage') +
        2 * talent('Empowered Self') +
        bonus('MP'),
    ),
    Grit: 4 * Number(talent('Grit') > 0),
    Rest: Math.max(1, hp),
  };
  const current = (key: string) => Math.max(key === 'HP' ? -99 : 0, max[key] - (h.spent[key] ?? 0));
  const dead = current('HP') <= deathThreshold || exhaustion >= 6;
  const raging = Boolean(
    isClass('Berserker') && h.featureStates?.rage && !h.conditions.includes('Unconscious') && !dead,
  );
  const defense =
    trait('Defense Decrease') - trait('Defense Increase') - boon('Unbreakable') + (raging ? 5 : 0);
  const pd =
    8 +
    cm +
    scores.Agility +
    scores.Intelligence +
    gear.reduce((a, g) => a + g.pd, 0) +
    (unarmored ? 2 * isClass('Monk') : 0) +
    Number(gear.some((g) => g.kind === 'Melee' && g.detail.includes('Guard'))) +
    trait('PD Increase') -
    defense +
    bonus('PD');
  const ad =
    8 +
    cm +
    scores.Might +
    scores.Charisma +
    gear.reduce((a, g) => a + g.ad, 0) +
    (unarmored ? 2 * isClass('Berserker') : 0) +
    focus('Protective') +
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
    isClass('Bard') * (2 + 2 * expert) +
    isClass('Rogue') * (3 + expert) +
    2 * (talent('Expanded Repertoire') + talent('Thief’s Finesse')) -
    h.skillExchange +
    bonus('Skills');
  const tradeBudget =
    total('trades') +
    3 * selected.filter((t) => t?.name.endsWith(' Trades')).length +
    extra +
    Number(paragon > 0) +
    h.skillExchange * 2 -
    h.tradeExchange +
    bonus('Trades');
  const spellLimit =
    total('spells') +
    magic +
    Number(!total('spells') && paths.includes('Spellcaster')) +
    trait('Spell') +
    4 * talent('Spell Scholar') +
    (isClass('Bard') + isClass('Wizard')) * (2 + expert) +
    2 * (talent('Expanded Repertoire') + talent('Expanded Spell School')) +
    talent('Twinned Spell') +
    bonus('Spells');
  const maneuverLimit =
    total('maneuvers') +
    martial +
    isClass('Champion') +
    talent('Disciplined Combatant') +
    talent('Grandmaster-at-Arms') +
    trait('Maneuver') +
    bonus('Maneuvers');
  const ancestryBudget = (h.ancestry === 'Custom' ? 4 : 5) + Number(level >= 5) * 2 + bonus('Ancestry');
  const ancestrySpent = selected.reduce((a, t) => a + (t?.points ?? 0), 0);
  const scoreBudget =
    4 +
    total('attributes') +
    boon('Epic Potential') +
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
  if (
    sum(h.scores) !== scoreBudget ||
    Object.values(h.scores).some((n) => n < -2 || n > stage + 2 + boon('Epic Potential'))
  )
    checks.push('Check your attribute points.');
  if (sum(h.saves) !== saveBudget || Object.values(h.saves).some((n) => n < 0 || n > 3))
    checks.push('Allocate your Save Points.');
  if (ancestrySpent !== ancestryBudget || selected.includes(undefined))
    checks.push('Review your ancestry traits.');
  if (selected.reduce((a, t) => a + Math.min(0, t?.points ?? 0), 0) < -2)
    checks.push('Negative traits can grant at most 2 points.');
  const trainingSpent = (values: Numbers) =>
    sum(values) +
    Object.entries(values).filter(
      ([name, n]) =>
        n > stage &&
        !(isClass('Rogue') && b.skills.some((s) => s.name === name)) &&
        !selected.some((t) => t?.name.endsWith(' Trades') && t.description.includes(name)),
    ).length;
  if (untrained) checks.push('You lack training with equipped armor or shield. Apply DisADV on Checks.');
  if (!focusTraining && gear.some((g) => g.kind === 'Focus'))
    checks.push('No Spell Focus training. Focus properties are inactive.');
  if (
    gear.filter((g) => g.kind.endsWith('armor')).length > 1 ||
    gear.filter((g) => g.kind === 'Shield').length > 1
  )
    checks.push('Review equipped armor and shields.');
  if (
    gear.reduce(
      (n, g) =>
        n + (g.kind.endsWith('armor') || g.kind === 'Supply' ? 0 : g.detail.includes('Two-Handed') ? 2 : 1),
      0,
    ) >
    2 + trait('Capable Limb')
  )
    checks.push('Check the number of hands needed for equipped items.');
  if (
    h.subclass &&
    (level < 3 || (h.subclass !== 'Paragon' && !row?.subclasses.some((x) => x.name === h.subclass)))
  )
    checks.push('Review your subclass choice.');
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
  for (const name of new Set(talents.filter(Boolean))) {
    const rule = b.rules.find((r) => r.page >= 191 && r.page <= 200 && r.title === name);
    const wording = rule?.paragraphs.join(' ') ?? '';
    const minLevel = Number(wording.match(/^Requirements?: [^.]*?Level (\d+)/)?.[1] ?? 0);
    if (minLevel > level && name !== 'Healthy') checks.push(name + ' requires level ' + minLevel + '.');
    if (
      name !== 'Spell Scholar' &&
      !wording.includes('take this Talent multiple times') &&
      talent(name) > (level >= 15 && wording.includes('take this Talent a second time') ? 2 : 1)
    )
      checks.push('Check duplicate talent · ' + name);
  }
  const walkingSpeed = Math.max(0, 5 + speed + bonus('Speed') - exhaustion);
  const jump =
    Math.max(1, scores.Agility) +
    4 * trait('Strong Jumper') +
    2 * isClass('Monk') +
    (1 + expert) * isClass('Berserker');
  const breath = Math.max(1, scores.Might);
  const movementTypes = {
    ...(trait('Climb Speed') ? { Climb: walkingSpeed } : {}),
    ...(boon('Sea Lord') || trait('Swim Speed') ? { Swim: walkingSpeed * (boon('Sea Lord') ? 2 : 1) } : {}),
    ...(boon('Sky Lord') || trait('Fly Speed')
      ? { Fly: walkingSpeed }
      : trait('Limited Fly Speed')
        ? { Fly: Math.ceil(walkingSpeed / 2) }
        : {}),
    ...(boon('Terra Lord') || trait('Full Burrow Speed')
      ? { Burrow: walkingSpeed }
      : trait('Limited Burrow Speed')
        ? { Burrow: Math.ceil(walkingSpeed / 2) }
        : {}),
  };
  const passive = Object.fromEntries(
    b.skills.map(({ name }, i) => {
      const attr = skillAttributes[i];
      return [name, 10 + (attr === 'Prime' ? prime : scores[attr]) + 2 * (h.skills[name] ?? 0) - exhaustion];
    }),
  );
  const immobile = h.conditions.some((c) => ['Immobilized', 'Restrained', 'Unconscious'].includes(c));
  const disAdvantage = (kind: string, name = '', reaction = false) => {
    if (kind === 'Save')
      return (
        Number((heavy || trait('Hard Shell')) && name === 'Agility') -
        Number(raging && ['Might', 'Agility'].includes(name))
      );
    const key = ['Attack', 'Martial', 'Spell'].includes(kind) ? kind : name;
    let penalty = untrained + (reaction ? 0 : (h.turnChecks?.[key] ?? 0));
    if (kind === 'Attack') penalty += stacks('Hindered X') + Number(h.conditions.includes('Restrained'));
    if (['Martial', 'Might', 'Agility'].includes(kind) && !immunity('Impaired X'))
      penalty += stacks('Impaired X');
    if (['Spell', 'Charisma', 'Intelligence'].includes(kind) && !immunity('Dazed X'))
      penalty += stacks('Dazed X');
    if (
      talent('Thief’s Finesse') &&
      ['Acrobatics', 'Cryptography', 'Disguise', 'Gaming', 'Lockpicking'].includes(name)
    )
      penalty--;
    return penalty;
  };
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
    attributeLimit: stage + 2 + boon('Epic Potential'),
    heavy,
    spLimit,
    mpLimit,
    saveBonus,
    immunity,
    healingPenalty,
    raging,
    dead,
    onDoor,
    deathThreshold,
    immobile,
    bloodied: Math.floor(hp / 2),
    wellBloodied: Math.floor(hp / 4),
    disAdvantage,
    spellCheck: prime + cm + focus('Channeling'),
    spellAttack: prime + cm + focus('Vicious'),
    spellDamage: focus('Powerful'),
    moveCost: 1 + stacks('Slowed X'),
    speed: walkingSpeed,
    jump,
    breath,
    movementTypes,
    passive,
    movement: Math.max(0, 2 + scores.Agility + 2 * trait('Quick') + bonus('Movement')),
  };
}
export function longRest(h: Hero): Hero {
  const conditions = h.conditions.filter((c) => c !== 'Doomed X');
  const exhausted = conditions.indexOf('Exhausted X');
  if (exhausted >= 0) conditions.splice(exhausted, 1);
  const featureStates = Object.fromEntries(
    Object.entries(h.featureStates ?? {}).filter(
      ([key]) => key !== 'rage' && !key.startsWith('power.sustain.'),
    ),
  );
  const Rest = h.traits.includes('Reduced Metabolism') ? Math.min(3, h.spent.Rest ?? 0) : 0;
  return {
    ...h,
    turnChecks: undefined,
    conditions,
    temporaryHP: 0,
    featureStates,
    spent: { ...h.spent, AP: 0, SP: 0, MP: 0, Grit: 0, Rest, shortRests: 0 },
  };
}
export function endTurn(h: Hero, b: Book): Hero {
  const { max } = stats(h, b);
  return {
    ...h,
    turnChecks: h.turnChecks ? {} : undefined,
    conditions: h.conditions.filter((c) => c !== 'Surprised'),
    spent: { ...h.spent, AP: 0, SP: Math.max(0, Math.min(max.SP, h.spent.SP ?? 0) - Math.ceil(max.SP / 2)) },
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
