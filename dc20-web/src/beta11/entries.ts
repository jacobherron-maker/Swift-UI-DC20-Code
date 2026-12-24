import { availableTraits, stats, type Hero, type Book } from './rules';

export interface Entry {
  title: string;
  page: number;
  category: string;
  group?: string;
  level?: number;
  subclass?: string;
  paragraphs: string[];
}
export function entries(b: Book): Entry[] {
  return [
    ...b.classes.map((c) => ({
      title: c.name + ' progression',
      page: c.page,
      category: 'Classes',
      group: c.name,
      paragraphs: [
        'Subclasses • ' + c.subclasses.map((s) => s.name).join(' / ') + ' / Paragon',
        'Add Might to starting HP and Intelligence to skills. Apply path choices and other bonuses separately.',
        ...c.progression.map(
          (r) =>
            'Level ' +
            r.level +
            ' • ' +
            Object.entries(r)
              .filter(([k]) => k !== 'level')
              .map(([k, v]) => v + ' ' + k)
              .join(' · '),
        ),
      ],
    })),
    ...b.rules.map((r) => ({ ...r, category: r.chapter })),
    ...b.spells.map((p) => ({
      title: p.name,
      category: 'Spells',
      page: p.page,
      group: p.header.school ?? '',
      paragraphs: p.paragraphs,
    })),
    ...b.maneuvers.map((p) => ({
      title: p.name,
      category: 'Maneuvers',
      page: p.page,
      group: p.header.cost ?? 'Tumble',
      paragraphs: p.paragraphs,
    })),
    ...b.gear.map((g) => ({
      title: g.name,
      category: 'Equipment',
      page: g.page,
      group: g.kind,
      paragraphs: [g.kind, ...(g.pd || g.ad ? ['+' + g.pd + ' PD · +' + g.ad + ' AD'] : []), g.detail].filter(
        Boolean,
      ),
    })),
  ].sort((a, z) => a.page - z.page);
}

// The index includes whole subclass documents, progression tables and individual
// features. A sheet should show only earned features and selected options.
export function sheetFeatures(h: Hero, b: Book, items: Entry[]) {
  const s = stats(h, b);
  const traits = availableTraits(h, b).filter((t) => h.traits.includes(t.name));
  const talents = h.talents.slice(0, s.talentSlots);
  const paths = h.paths.slice(0, s.pathSlots);
  const boons = h.boons.slice(0, s.boons);
  return items.filter((e) => {
    if (e.level) {
      if (e.level > h.level || (e.subclass && e.subclass !== h.subclass)) return false;
      if (e.subclass === 'Paragon') return true;
      return (
        e.group === h.profession &&
        !['Talent', 'Path Progression', 'Subclass', 'Level 7 Subclass Expert Feature'].includes(e.title)
      );
    }
    if (e.category === 'Ancestries') return traits.some((t) => t.name === e.title && t.ancestry === e.group);
    if (e.page === 201) return paths.some((path) => path && path + ' Path' === e.title);
    if (e.page >= 191 && e.page <= 200) return talents.includes(e.title);
    return (e.page === 203 || e.page === 204) && boons.includes(e.title);
  });
}
