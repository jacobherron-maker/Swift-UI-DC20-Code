import { useState } from 'react';
import { useBeta } from './context';
import { availableTraits, blank, stats } from './rules';
import { Choice, Numeric } from './Builder';
import { characterOptionMechanicalFacets } from '../utils/characterOptionLibraryRules';

export default function AncestryPlanner({ search, facet }: { search: string; facet: string }) {
  const { b } = useBeta()!;
  const [h, set] = useState(blank);
  const [cost, filter] = useState('All');
  const names = b.ancestries.map((a) => a.name);
  const traits = availableTraits(h, b);
  const s = stats(h, b);
  const penalty = traits
    .filter((t) => h.traits.includes(t.name) && t.points < 0)
    .reduce((n, t) => n + t.points, 0);
  const visible = traits.filter(
    (t) =>
      (cost === 'All' || cost === String(t.points)) &&
      (t.name + ' ' + t.description).toLowerCase().includes(search) &&
      (!facet ||
        characterOptionMechanicalFacets({
          title: t.name,
          text: t.description,
          summary: '',
          keywords: t.ancestry,
        }).some((v) => v === facet)),
  );
  return (
    <div className="beta">
      <section className="panel">
        <div className="titlebar">
          <h2>Plan an ancestry</h2>
          <strong>
            {s.ancestrySpent} / {s.ancestryBudget} points
          </strong>
        </div>
        <div className="gridfields">
          <Choice
            label="Ancestry"
            value={h.ancestry}
            options={[...names, 'Custom']}
            onChange={(ancestry) => set({ ...h, ancestry, second: '', traits: [] })}
          />
          <Choice
            label="Second ancestry"
            value={h.second}
            options={['', ...names.filter((n) => n !== h.ancestry)]}
            onChange={(second) => set({ ...h, second, traits: [] })}
          />
          <Numeric label="Level" min={1} max={20} value={h.level} change={(level) => set({ ...h, level })} />
          <Choice
            label="Point cost"
            value={cost}
            options={['All', ...new Set(b.traits.map((t) => String(t.points)))]}
            onChange={filter}
          />
        </div>
        <div className="row">
          <button
            onClick={() =>
              set({
                ...h,
                traits: traits.filter((t) => t.default && t.ancestry === h.ancestry).map((t) => t.name),
              })
            }
          >
            Use defaults
          </button>
          <button onClick={() => set({ ...h, traits: [] })}>Clear traits</button>
        </div>
        <p>{h.traits.join(' · ') || 'Try combinations here without changing your characters.'}</p>
        {penalty < -2 && <p role="alert">Negative traits can grant at most 2 points.</p>}
        {s.ancestrySpent > s.ancestryBudget && (
          <p role="alert">Over budget by {s.ancestrySpent - s.ancestryBudget} points.</p>
        )}
      </section>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {visible.map((t) => (
          <button
            key={t.name}
            className="text-left"
            aria-pressed={h.traits.includes(t.name)}
            onClick={() =>
              set({
                ...h,
                traits: h.traits.includes(t.name)
                  ? h.traits.filter((n) => n !== t.name)
                  : [...h.traits, t.name],
              })
            }
          >
            <small>
              {t.ancestry} · p. {t.page} · {t.points} points
            </small>
            <h3>{t.name}</h3>
            <p>{t.description}</p>
          </button>
        ))}
      </div>
      {!visible.length && <p>No matching traits for this ancestry.</p>}
    </div>
  );
}
