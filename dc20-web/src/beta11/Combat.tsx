import type { SavedCombat } from '../types/models';
import { useState } from 'react';
import { damage, hitBonus, stats, type Book, type Hero } from './rules';
import type { Save } from './storage';
import { Choice, Numeric } from './Builder';
import { Resources } from './Sheet';

import { advance, initiative } from './turns';
function DamageTool() {
  const [level, L] = useState(1),
    [margin, M] = useState(0),
    [base, B] = useState(1),
    [crit, C] = useState(false),
    [mode, R] = useState('Normal');
  const bonus = hitBonus(level, margin, crit);
  return (
    <section className="panel">
      <h2>Damage calculator</h2>
      <p>Resolve a hit for one damage type · pp. 38–40</p>
      <div className="gridfields">
        <Numeric label="Attacker level" value={level} min={1} max={20} change={L} />
        <Numeric label="Base damage" value={base} change={B} />
        <Numeric label="Points above defense" value={margin} change={M} />
        <Choice
          label="Target"
          value={mode}
          options={['Normal', 'Resistant', 'Immune', 'Vulnerable']}
          onChange={R}
        />
      </div>
      <label className="tick">
        <input type="checkbox" checked={crit} onChange={(e) => C(e.target.checked)} />
        Critical hit
      </label>
      <p className="roll">
        {margin >= 10 ? 'Brutal' : margin >= 5 ? 'Heavy' : 'Hit'} · {base} + {bonus} →{' '}
        {damage(base + bonus, mode)} damage
      </p>
    </section>
  );
}
export default function Combat({
  save,
  b,
  update,
  roster: saved,
}: {
  roster?: SavedCombat;
  save: Save;
  b: Book;
  update: (patch: Partial<Save>) => void;
}) {
  const { heroes, encounter: e } = save;
  const [ids, pick] = useState<string[]>([]);
  const [enemies, edit] = useState([{ name: 'Enemy 1', hp: 10 }]);
  const pcs = ids.flatMap((id) => heroes.filter((h) => h.id === id));
  const [assignments, assign] = useState<Record<string, number>>({});
  const [previous, undo] = useState<{ before: Partial<Save>; after: Partial<Save> }>();
  const order = initiative(pcs, enemies.length, assignments);
  function chooseSlot(key: string, label: string, index: number) {
    if (e || pcs.length < 2) return null;
    const slot = Math.min(pcs.length - 1, assignments[key] ?? index % pcs.length);
    return (
      <Choice
        key={key}
        label={label}
        value={String(slot + 1)}
        options={pcs.map((_, i) => String(i + 1))}
        onChange={(v) => assign({ ...assignments, [key]: Number(v) - 1 })}
      />
    );
  }
  function start() {
    update({
      encounter: { round: 1, turn: order.findIndex((x) => x.members.length > 0), enemies, order },
      heroes: heroes.map((h) => (ids.includes(h.id) ? { ...h, spent: { ...h.spent, AP: 0 } } : h)),
    });
  }
  const change = (h: Hero) => update({ heroes: heroes.map((v) => (v.id === h.id ? h : v)) });
  const line = e?.order[e.turn];
  const roster = e?.enemies ?? enemies;
  const setEnemies = (v: typeof enemies) => (e ? update({ encounter: { ...e, enemies: v } }) : edit(v));
  return (
    <>
      <div className="titlebar">
        <h1>{e ? 'Round ' + e.round : 'Start an encounter'}</h1>
        {e && (
          <button
            onClick={() => {
              if (confirm('End this encounter and restore participant stamina?')) {
                update({
                  encounter: null,
                  heroes: heroes.map((h) =>
                    e.order.some((x) => x.team === 'PC' && x.members.includes(h.id))
                      ? { ...h, spent: { ...h.spent, SP: 0, AP: 0 } }
                      : h,
                  ),
                });
                undo(undefined);
                pick([]);
                assign({});
              }
            }}
          >
            End encounter
          </button>
        )}
      </div>
      <div className="split">
        <section className="panel">
          {!e ? (
            <>
              <h2>Party order</h2>
              {saved && (
                <button
                  onClick={() => {
                    pick(
                      heroes
                        .filter((h) => saved.combatants.some((c) => c.sourceCharacterID === h.id))
                        .map((h) => h.id),
                    );
                    edit(
                      saved.combatants
                        .filter((c) => c.team === 'Enemies')
                        .map((c) => ({ name: c.name, hp: c.hp })),
                    );
                    assign({});
                  }}
                >
                  Copy local heroes & enemies from {saved.name}
                </button>
              )}
              <p>
                Shared turns use a separate encounter. Hero resources update your sheets. Enemy HP stays in this
                tracker.
              </p>
              <p>
                Select heroes in turn order. Mark surprise on each sheet. Enemies go first if half or more of
                the party is surprised.
              </p>
              {!heroes.length && <p>Create a character to join combat.</p>}
              {heroes.map((h) => (
                <label className="tick" key={h.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(h.id)}
                    onChange={(ev) => {
                      pick(ev.target.checked ? [...ids, h.id] : ids.filter((x) => x !== h.id));
                      assign({});
                    }}
                  />
                  {ids.includes(h.id) && String(ids.indexOf(h.id) + 1) + '. '}
                  {h.name} {h.conditions.includes('Surprised') ? '· Surprised' : ''}
                </label>
              ))}
              {pcs.length > 1 && (
                <>
                  <h3>Turn assignments</h3>
                  <p>
                    Assign the same number to share a turn. Empty turns are skipped. Changing the party resets
                    these assignments.
                  </p>
                  <div className="gridfields">
                    {pcs.map((h, i) => chooseSlot('PC' + h.id, h.name + ' · PC turn', i))}
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <small>Active turn · {line?.team}</small>
              <h2>
                {line!.members
                  .map((id) =>
                    line!.team === 'PC' ? heroes.find((h) => h.id === id)?.name : roster[Number(id)]?.name,
                  )
                  .join(', ')}
              </h2>
              {line!.team === 'PC' &&
                heroes
                  .filter((h) => line!.members.includes(h.id))
                  .map((h) => (
                    <div key={h.id}>
                      {line!.members.length > 1 && <h3>{h.name}</h3>}
                      {e.round === 1 && <p>Starting movement · {stats(h, b).movement} spaces</p>}
                      <Resources h={h} b={b} change={change} />
                    </div>
                  ))}
              <div className="row">
                <button
                  className="primary"
                  onClick={() => {
                    const after = advance(e, heroes, b);
                    undo({ before: { heroes, encounter: e }, after });
                    update(after);
                  }}
                >
                  Next turn →
                </button>
                {previous && previous.after.heroes === heroes && previous.after.encounter === e && (
                  <button
                    onClick={() => {
                      update(previous.before);
                      undo(undefined);
                    }}
                  >
                    Undo turn
                  </button>
                )}
              </div>
              <h3>Initiative</h3>
              {e.order.map((slot, i) => (
                <p key={i} className={i === e.turn ? 'roll' : ''}>
                  {i + 1} ·{' '}
                  {slot.members
                    .map((id) =>
                      slot.team === 'PC' ? heroes.find((h) => h.id === id)?.name : roster[Number(id)]?.name,
                    )
                    .join(', ') || 'Empty turn'}
                </p>
              ))}
            </>
          )}
          <h3>Enemies</h3>
          {roster.map((v, i) => (
            <div className="gridfields" key={i}>
              <label>
                Name
                <input
                  value={v.name}
                  onChange={(ev) =>
                    setEnemies(roster.map((x, j) => (j === i ? { ...x, name: ev.target.value } : x)))
                  }
                />
              </label>
              {chooseSlot('Enemy' + i, v.name + ' · enemy turn', i)}
              <Numeric
                label="HP"
                value={v.hp}
                max={9999}
                change={(hp) => setEnemies(roster.map((x, j) => (j === i ? { ...x, hp } : x)))}
              />
            </div>
          ))}
          {!e && (
            <div className="row">
              <button onClick={() => edit([...enemies, { name: 'Enemy ' + (enemies.length + 1), hp: 10 }])}>
                Add enemy
              </button>
              <button disabled={enemies.length === 1} onClick={() => edit(enemies.slice(0, -1))}>
                Remove last
              </button>
              <button className="primary" disabled={!pcs.length} onClick={start}>
                Start combat
              </button>
            </div>
          )}
        </section>
        <aside className="stack">
          <DamageTool />
          <section className="panel">
            <label>
              Session notes
              <textarea rows={6} value={save.journal} onChange={(ev) => update({ journal: ev.target.value })} />
            </label>
          </section>
        </aside>
      </div>
    </>
  );
}
