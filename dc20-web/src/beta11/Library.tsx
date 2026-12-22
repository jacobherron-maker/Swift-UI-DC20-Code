import { useMemo, useState } from 'react';
import type { Entry } from './entries';
export function Article({ item }: { item: Entry }) {
  return (
    <article className="reader">
      <small>
        {item.category} {item.group && ' / ' + item.group} · p. {item.page}
      </small>
      <h2>{item.title}</h2>
      {item.paragraphs.map((p, i) => {
        const label = p.match(/^([^:]{1,50}:)\s*/)?.[0];
        if (p === 'Magical Enhancements' || p === 'Martial Enhancements') return <h3 key={i}>{p}</h3>;
        return (
          <p key={i}>
            {label && <strong>{label}</strong>}
            {p.slice(label?.length ?? 0)}
          </p>
        );
      })}
    </article>
  );
}
export default function Library({ items }: { items: Entry[] }) {
  const [category, choose] = useState('All');
  const [query, search] = useState('');
  const [selected, select] = useState<Entry>();
  const [limit, show] = useState(60);
  const categories = [
    'All',
    'Core Rules',
    'Combat Rules',
    'General Rules',
    'Character Creation Rules',
    'Ancestries',
    'Classes',
    'Spells',
    'Maneuvers',
    'Equipment',
    '0.11 Changelog',
  ];
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = items.filter((x) => category === 'All' || x.category === category);
    if (!q) return filtered;
    const top = filtered.filter((x) => x.title.toLowerCase() === q);
    return [
      ...top,
      ...filtered.filter((x) => !top.includes(x) && (x.title + ' ' + (x.group ?? '')).toLowerCase().includes(q)),
      ...filtered.filter(
        (x) =>
          !(x.title + ' ' + (x.group ?? '')).toLowerCase().includes(q) &&
          (String(x.page) === q || x.paragraphs.some((s) => s.toLowerCase().includes(q))),
      ),
    ];
  }, [items, category, query]);
  const active = selected && results.includes(selected) ? selected : results[0];
  return (
    <>
      <div className="titlebar">
        <h1>Rules library</h1>
        <small>{results.length} entries</small>
      </div>
      <div className="searchline">
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => {
            choose(e.target.value);
            select(undefined);
            show(60);
          }}
        >
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Search rules"
          placeholder="Search by name, keyword or page…"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            select(undefined);
            show(60);
          }}
        />
      </div>
      <div className="shelves">
        <div className="panel results" key={query + category}>
          {results.slice(0, limit).map((r, i) => (
            <button key={i} aria-pressed={active === r} onClick={() => select(r)}>
              <small>
                {r.group || r.category} · {r.page}
              </small>
              {r.title}
            </button>
          ))}
          {limit < results.length && <button onClick={() => show(limit + 60)}>Show more</button>}
          {!results.length && <p>No entries found. Try another keyword or category.</p>}
        </div>
        {active && (
          <section className="panel reading" key={items.indexOf(active)}>
            <Article item={active} />
            <div className="row">
              {['Previous', 'Next'].map((label, i) => {
                const next = results[results.indexOf(active) + (i ? 1 : -1)];
                return (
                  <button
                    key={label}
                    disabled={!next}
                    onClick={() => {
                      show(Math.max(limit, results.indexOf(next) + 1));
                      select(next);
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
