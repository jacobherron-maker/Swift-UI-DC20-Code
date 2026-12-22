import { useState } from 'react';
import { rollD20WithAdjustment } from '../utils/gameUtils';
import { attributes, endTurn, longRest, ranks, skillAttributes, stats, type Book, type Hero } from './rules';
import { Article } from './Library';
import type { Entry } from './entries';
import { Choice } from './Builder';

export function Resources({ h, b, change }: { h: Hero; b: Book; change: (h: Hero) => void }) {
  const s = stats(h, b);
  return (
    <div className="resources">
      {Object.keys(s.max)
        .filter((k) => s.max[k] > 0 || k === 'HP' || k === 'AP')
        .map((k) => {
          const current = s.current(k);
          return (
            <div key={k}>
              <small>{k}</small>
              <div className="row">
                <button
                  aria-label={'Decrease ' + k}
                  disabled={current <= (k === 'HP' ? -99 : 0)}
                  onClick={() => change({ ...h, spent: { ...h.spent, [k]: s.max[k] - current + 1 } })}
                >
                  −
                </button>
                <b>
                  {current} / {s.max[k]}
                </b>
                <button
                  aria-label={'Increase ' + k}
                  disabled={current >= s.max[k]}
                  onClick={() => change({ ...h, spent: { ...h.spent, [k]: s.max[k] - current - 1 } })}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
    </div>
  );
}
export default function Sheet({
  h,
  b,
  items,
  change,
  edit,
  remove,
}: {
  h: Hero;
  b: Book;
  items: Entry[];
  change: (h: Hero) => void;
  edit: () => void;
  remove: () => void;
}) {
  const s = stats(h, b);
  const [result, show] = useState('');
  const [mode, choose] = useState('Normal');
  const roll = (name: string, modifier: number, heavy = false) => {
    const { chosen, rolls } = rollD20WithAdjustment(['DisADV', 'Normal', 'ADV'].indexOf(mode) - 1 - Number(heavy));
    show(
      name +
        ' · ' +
        rolls.join(' / ') +
        ' → ' +
        chosen +
        (modifier >= 0 ? ' + ' : ' − ') +
        Math.abs(modifier) +
        ' = ' +
        (chosen + modifier),
    );
  };
  const action = (name: string, base: number, heavy = false) => {
    const n = base - s.exhaustion;
    return (
      <button key={name} onClick={() => roll(name, n, heavy)}>
        {name} {n >= 0 ? '+' : ''}
        {n}
        {heavy ? ' · DisADV' : ''}
      </button>
    );
  };
  const powers = [...h.spells, ...h.maneuvers, ...h.gear, ...h.talents, ...h.boons].filter(Boolean);
  return (
    <>
      <div className="titlebar">
        <div>
          <small>
            Level {h.level} · {h.ancestry} {h.profession} {h.subclass}
          </small>
          <h1>{h.name}</h1>
        </div>
        <button className="primary" onClick={edit}>
          Edit character
        </button>
      </div>
      {s.checks.length > 0 && (
        <details className="warning">
          <summary>Review build · {s.checks.length}</summary>
          {s.checks.map((v) => (
            <p key={v}>{v}</p>
          ))}
        </details>
      )}
      <div className="split">
        <div className="stack">
          <section className="panel">
            <h2>Resources</h2>
            <Resources h={h} b={b} change={change} />
            <p>
              Spend limits · {s.cm} SP and {s.cm} MP per action or reaction
            </p>
            <div className="row">
              <button onClick={() => change(endTurn(h, b))}>End turn</button>
              <button
                disabled={s.current('Rest') <= 0 || s.current('HP') >= s.max.HP}
                onClick={() =>
                  change({ ...h, spent: { ...h.spent, Rest: (h.spent.Rest ?? 0) + 1, HP: h.spent.HP - 1 } })
                }
              >
                Spend 1 Rest → +1 HP
              </button>
              <button onClick={() => change({ ...h, spent: { ...h.spent, SP: 0 } })}>Recover SP</button>
              <button onClick={() => change(longRest(h))}>Long rest</button>
            </div>
          </section>
          <section className="panel">
            <h2>Checks & saves</h2>
            <Choice label="Roll mode" value={mode} onChange={choose} options={['Normal', 'ADV', 'DisADV']} />
            <p className="roll" role="status">
              {result || 'Choose a check or save to roll.'}
            </p>
            <div className="row">
              {action('Attack', s.prime + s.cm)}
              {action('Martial', s.prime + s.cm)}
              {action('Spell', s.prime + s.cm)}
            </div>
            <h3>Attribute saves</h3>
            <div className="row">
              {attributes.map((a) => action(a, h.scores[a] + s.cm + h.saves[a], a === 'Agility' && s.heavy))}
            </div>
            <h3>Skills</h3>
            <div className="row">
              {b.skills.map(({ name }, i) => {
                const a = skillAttributes[i];
                return action(name, (a === 'Prime' ? s.prime : h.scores[a]) + 2 * (h.skills[name] ?? 0));
              })}
            </div>
            <p>
              {Object.entries(h.trades)
                .filter(([, rank]) => rank)
                .map(([name, rank]) => name + ' · ' + ranks[rank])
                .join(' / ')}
            </p>
          </section>
          <section className="panel">
            <h2>Known powers & gear</h2>
            {!powers.length && <p>Choose powers and equipment in Edit character.</p>}
            {powers.map((name, i) => {
              const item = items.find(
                (x) =>
                  x.title === name &&
                  ['Spells', 'Maneuvers', 'Equipment', 'Character Creation Rules'].includes(x.category),
              );
              return item ? (
                <details key={i}>
                  <summary>{name}</summary>
                  <Article item={item} />
                </details>
              ) : (
                <p key={i}>{name}</p>
              );
            })}
          </section>
        </div>
        <aside className="stack">
          <section className="panel">
            <h2>Defenses & movement</h2>
            <div className="metrics">
              {Object.entries({
                PD: s.pd,
                AD: s.ad,
                'Save DC': 10 + s.cm + s.prime - s.exhaustion,
                Speed: s.speed,
                'First move': s.movement,
                Tier: s.stage,
                CM: s.cm,
                Prime: s.prime,
                ...h.scores,
              }).map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <h3>Conditions</h3>
            <Choice
              label="Add condition"
              options={b.conditions.map((c) => c.name).filter((c) => !h.conditions.includes(c))}
              value=""
              empty="Choose…"
              onChange={(v) => v && change({ ...h, conditions: [...h.conditions, v] })}
            />
            <div>
              {[...new Set(h.conditions)].map((c) => {
                const stacked = c.endsWith(' X');
                const rule = items.find((x) => x.title === c && x.page >= 177 && x.page <= 178);
                const adjust = (n: number) =>
                  change({
                    ...h,
                    conditions: [...h.conditions.filter((v) => v !== c), ...Array<string>(n).fill(c)],
                  });
                return (
                  <div key={c}>
                    <div className="row">
                      <b>{stacked ? c.slice(0, -1) + s.stacks(c) : c}</b>
                      {stacked && (
                        <>
                          <button aria-label={'Reduce ' + c} onClick={() => adjust(s.stacks(c) - 1)}>
                            −
                          </button>
                          <button aria-label={'Increase ' + c} onClick={() => adjust(s.stacks(c) + 1)}>
                            +
                          </button>
                        </>
                      )}
                      <button onClick={() => adjust(0)}>Remove</button>
                    </div>
                    {rule && (
                      <details>
                        <summary>Read effect</summary>
                        <Article item={rule} />
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
            {s.exhaustion >= 6 && <p role="alert">Exhausted 6 causes death.</p>}
            {!!h.conditions.length && (
              <p>
                AP and HP limits, Exhausted penalties and surprise apply automatically. Resolve other effects and
                durations manually.
              </p>
            )}
            <p>{[h.ancestry, h.second, ...h.traits, ...h.paths].filter(Boolean).join(' · ')}</p>
            <p>{h.background}</p>
            <label>
              Notes
              <textarea rows={6} value={h.notes} onChange={(e) => change({ ...h, notes: e.target.value })} />
            </label>
            <button onClick={remove}>Delete 0.11 character</button>
          </section>
        </aside>
      </div>
    </>
  );
}
