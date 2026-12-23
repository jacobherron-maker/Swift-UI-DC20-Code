import type {
  CharacterReferenceData,
  EquipmentCatalogItem,
  RuleReferenceEntry,
  RulesReferenceData,
} from '../types/models';
import type { SpellReference, ManeuverReference } from '../hooks/usePowerCatalog';
import type { PowerResolution } from '../utils/powerRules';
import { entries, type Entry } from './entries';
import { languages, skillAttributes, type Book } from './rules';

const source = 'DC20 Beta 0.11';
export const gearID = (name: string) => 'b11|' + name;

function equipmentItem(g: Book['gear'][number]): EquipmentCatalogItem {
  const armor = g.kind.endsWith('armor');
  const weapon = ['Melee', 'Ranged'].includes(g.kind);
  const parts = g.detail.split(' · ');
  const defense = [g.pd && '+' + g.pd + ' PD', g.ad && '+' + g.ad + ' AD'].filter(Boolean).join(', ');
  const damage = parts[1]?.match(/^(\d+)(?: \(\d+\))?\s+(.*)/);
  const range = parts.find((p) => p.startsWith('Range'))?.slice(6) ?? '';
  return {
    id: gearID(g.name),
    name: g.name,
    category: armor
      ? 'Armor'
      : g.kind === 'Shield'
        ? 'Shields'
        : g.kind === 'Focus'
          ? 'Spell Focuses'
          : weapon
            ? 'Weapons'
            : 'Adventuring Supplies',
    slot: armor
      ? 'Armor'
      : g.kind === 'Supply'
        ? 'Carried'
        : /two.hand/i.test(g.detail)
          ? 'Two Hands'
          : 'One Hand',
    subtype: g.kind,
    summary: g.detail || defense || g.kind,
    mechanics: [defense, g.detail].filter(Boolean).join(' · '),
    properties: (weapon ? parts.slice(3).join(', ') : g.kind === 'Supply' ? '' : g.detail)
      .split(', ')
      .filter(Boolean),
    sourcePage: 'p. ' + g.page,
    sourceDocument: source,
    collection: 'Standard',
    weaponProfile:
      weapon && damage
        ? {
            baseDamage: Number(damage[1]),
            damageTypes: damage[2]
              .split('/')
              .map((t) => ({ B: 'Bludgeoning', S: 'Slashing', P: 'Piercing' })[t] ?? t),
            range,
            styles: [parts[0]],
            isNativeRanged: g.kind === 'Ranged',
            canBeThrown: /Thrown/.test(g.detail),
            heavyHitDamageBonus: 0,
          }
        : undefined,
  };
}

function power(p: Book['spells'][number]) {
  const split = p.paragraphs.findIndex((line) => /^(Magical|Martial) Enhancements$/.test(line));
  const description = p.paragraphs
    .slice(0, split < 0 ? undefined : split)
    .filter((line) => !line.startsWith('Source:'))
    .join('\n\n');
  const enhancements = split < 0 ? '' : p.paragraphs.slice(split + 1).join('\n');
  const matches = description.match(
    /\b(?:(?:Melee|Ranged|Area) )?(?:Spell|Martial) Attack\b|\b(?:Spell|Martial) Check\b/g,
  ) as PowerResolution[] | null;
  const resolutions = [...new Set(matches)];
  return {
    name: p.name,
    page: p.page,
    description,
    enhancements,
    cost: p.header.cost ?? '',
    range: p.header.range ?? description.match(/Range: (.+)/)?.[1] ?? '',
    reaction: /\bReaction\b/i.test(p.header.cost ?? '') || /as a Reaction/i.test(description),
    resolution: resolutions[0] ?? ('None' as PowerResolution),
    alternateResolutions: resolutions.slice(1),
  };
}

function ruleKind(b: Book, e: Entry): RuleReferenceEntry['kind'] {
  const matches = (list: { name: string }[]) => list.some((x) => x.name === e.title);
  if (e.category === 'Spells') return 'Spell';
  if (e.category === 'Maneuvers') return 'Maneuver';
  if (e.category === 'Equipment') return 'Equipment';
  if (matches(b.conditions) && e.page >= 177 && e.page <= 178) return 'Condition';
  if (e.category === 'Ancestries') return 'Ancestry';
  if (e.category === 'Classes') return b.classes.some((c) => matches(c.subclasses)) ? 'Subclass' : 'Class';
  if (e.category === '0.11 Changelog') return 'Rule';
  if (matches(b.skills)) return 'Skill';
  if (matches(b.trades)) return 'Trade';
  if (matches(b.generalTalents) || matches(b.classTalents) || matches(b.epicBoons)) return 'Talent';
  if (languages.includes(e.title) || /Language/.test(e.title)) return 'Language';
  return 'Rule';
}

export function catalog(b: Book) {
  const items = entries(b);
  // Each printed subclass starts with its level 3 feature. Group the
  // contiguous features into a document as well as indexing the individual rules.
  const subclasses = b.classes.flatMap((c) => {
    const features = b.rules.filter(
      (r) => r.group === c.name && r.chapter === 'Classes' && r.page >= c.subclasses[0].page,
    );
    const starts = features.flatMap((r, i) => (r.title.includes('(Level 3)') ? [i] : []));
    return c.subclasses.map((sub, i) => ({
      title: sub.name,
      page: sub.page,
      category: 'Classes',
      group: c.name,
      paragraphs: features.slice(starts[i], starts[i + 1]).flatMap((r) => [r.title, ...r.paragraphs]),
    }));
  });
  items.push(
    ...subclasses,
    ...b.traits.map((t) => ({
      title: t.name,
      category: 'Ancestries',
      group: t.ancestry,
      page: t.page,
      paragraphs: [t.points + ' points · ' + t.ancestry, t.description],
    })),
  );
  const spells: SpellReference[] = b.spells.map((p) => ({
    ...power(p),
    school: p.header.school ?? '',
    source: p.header.source ?? '',
    tags: p.header.tags ?? '',
    duration: p.header.duration ?? '',
  }));
  const maneuvers: ManeuverReference[] = b.maneuvers.map((p) => ({
    ...power(p),
    category: p.header.category ?? (p.header.cost?.includes('SP') ? 'Stamina' : 'Basic'),
    requirements: p.header.requirements ?? p.paragraphs.join('\n').match(/Requirements?: (.+)/)?.[1] ?? '',
  }));
  const equipment = b.gear.map(equipmentItem).sort((a, z) => a.name.localeCompare(z.name));
  const docs: RuleReferenceEntry[] = items.map((e, i) => {
    const kind = ruleKind(b, e);
    const section = ['Spells', 'Maneuvers'].includes(e.category)
      ? 'Combat Rules'
      : e.category === 'Equipment'
        ? 'General Rules'
        : e.category === 'Ancestries'
          ? 'Character Creation Rules'
          : e.category === '0.11 Changelog'
            ? 'Core Rules'
            : e.category;
    const p =
      kind === 'Spell'
        ? spells.find((x) => x.name === e.title)
        : kind === 'Maneuver'
          ? maneuvers.find((x) => x.name === e.title)
          : undefined;
    return {
      characterClass: e.category === 'Classes' ? e.group : undefined,
      id: 'beta11-' + i,
      title: e.title,
      section,
      subsection: e.group || (kind === 'Condition' ? 'Conditions' : e.category),
      kind,
      summary: e.paragraphs[0]?.slice(0, 200) ?? e.title,
      text: p
        ? 'DESCRIPTION\n' + p.description + (p.enhancements ? '\n\nENHANCEMENTS\n' + p.enhancements : '')
        : e.paragraphs.join('\n\n'),
      page: 'p. ' + e.page,
      keywords: [e.category, e.group, e.page].join(' '),
      sourceDocument: source,
      sourcePages: [e.page],
      sourceStatus: 'Catalog source reference',
    };
  });
  const reference: RulesReferenceData = {
    source,
    entries: docs,
    sections: ['Core Rules', 'Combat Rules', 'General Rules', 'Character Creation Rules', 'Classes'].map(
      (name) => ({ name, pageRange: docs.filter((x) => x.section === name).length + ' entries' }),
    ),
  };
  const character: CharacterReferenceData = {
    source,
    classes: [],
    ancestries: b.ancestries.map((x) => x.name),
    ancestryTraits: [],
    generalAncestryTraits: [],
    skills: b.skills.map(({ name }, i) => ({
      name,
      attribute: skillAttributes[i],
      group: 'Skills',
      description: '',
    })),
    trades: b.trades.map(({ name }) => ({ name, group: 'Trades', description: '' })),
    languages: languages.map((name) => ({ name, group: 'Languages', description: '' })),
    skillGroups: [],
    tradeGroups: [],
    languageGroups: [{ name: 'Languages', options: languages }],
  };
  return { b, items, spells, maneuvers, equipment, reference, character };
}
export type Catalog = ReturnType<typeof catalog>;
