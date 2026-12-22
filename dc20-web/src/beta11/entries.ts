import type { Book } from './rules';

export interface Entry {
  title: string;
  page: number;
  category: string;
  group?: string;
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
