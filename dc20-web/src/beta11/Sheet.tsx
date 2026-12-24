import { strikes, trackCheck, weaponResult } from './attacks';
import { useBeta } from './context';
import { useState } from 'react';
import { rollD20WithAdjustment } from '../utils/gameUtils';
import { attributes, endTurn, ranks, skillAttributes, stats, type Book, type Hero } from './rules';
import { Article } from './Library';
import type { Entry } from './entries';
import { deathSave, heal, reconcileVitals, rest, setHealth, spendRest, startTurn, takeDamage } from './vitals';
import { Choice, Numeric } from './Builder';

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
                  onClick={() =>
                    k === 'HP'
                      ? change(takeDamage(h, b, 1))
                      : change({ ...h, spent: { ...h.spent, [k]: s.max[k] - current + 1 } })
                  }
                >
                  −
                </button>
                <b>
                  {current} / {s.max[k]}
                </b>
                <button
                  aria-label={'Increase ' + k}
                  disabled={current >= s.max[k]}
                  onClick={() =>
                    change(
                      k === 'HP'
                        ? setHealth(h, b, current + 1)
                        : { ...h, spent: { ...h.spent, [k]: s.max[k] - current - 1 } },
                    )
                  }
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
  readOnly,
}: {
  h: Hero;
  b: Book;
  items: Entry[];
  change: (h: Hero) => void;
  readOnly: boolean;
}) {
  const s = stats(h, b);
  const [result, show] = useState('');
  const [mode, choose] = useState('Normal');
  const beta = useBeta();
  const weapons = strikes(h, beta?.equipment ?? []);
  const [target, setTarget] = useState(12);
  const [twoHands, setTwoHands] = useState(false);
  const [amount, setAmount] = useState(1);
  const [trade, chooseTrade] = useState(b.trades[0].name);
  const tradeRule = b.rules.find((r) => r.title === trade && r.page >= 16 && r.page <= 19);
  const tradeAttr = tradeRule?.paragraphs.find((p) => p.startsWith('Attribute:')) ?? '';
  const [notice, notify] = useState('');
  const updateConditions = (conditions: string[]) => change(reconcileVitals(h, { ...h, conditions }, b));
  const roll = (name: string, modifier: number, penalty = 0) => {
    const { chosen, rolls } = rollD20WithAdjustment(['DisADV', 'Normal', 'ADV'].indexOf(mode) - 1 - penalty);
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
  const action = (name: string, base: number, kind = name, label = name) => {
    const n = base - s.exhaustion;
    const penalty = s.disAdvantage(kind, name);
    return (
      <button
        key={label}
        onClick={() => {
          roll(label, n, penalty);
          if (h.turnChecks && kind !== 'Save')
            change(trackCheck(h, ['Attack', 'Martial', 'Spell'].includes(kind) ? kind : name));
        }}
      >
        {label} {n >= 0 ? '+' : ''}
        {n}
        {penalty ? ' · ' + (penalty > 0 ? 'DisADV ' : 'ADV ') + Math.abs(penalty) : ''}
      </button>
    );
  };
  const bleed = s.stacks('Bleeding X'),
    burn = s.stacks('Burning X');
  const hp = s.current('HP');
  const restCost = Math.min(amount, s.current('Rest'), s.max.HP - hp + s.healingPenalty);
  const status = s.dead
    ? 'Dead'
    : s.onDoor
      ? 'Death’s Door'
      : hp <= s.wellBloodied
        ? 'Well-Bloodied'
        : hp <= s.bloodied
          ? 'Bloodied'
          : '';
  return (
    <fieldset disabled={readOnly}>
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
              Spend limits · {s.spLimit} SP and {s.mpLimit} MP per action or reaction
            </p>
            <div className="row">
              <button
                onClick={() => {
                  change(endTurn(h, b));
                  notify('Turn ended. AP refreshed and half maximum SP recovered.');
                }}
              >
                End turn
              </button>
              <button onClick={() => change({ ...h, spent: { ...h.spent, SP: 0 } })}>Recover SP</button>
              {h.profession === 'Berserker' && (
                <button
                  disabled={
                    !s.raging &&
                    (s.current('AP') < Number(!h.talents.slice(0, s.talentSlots).includes('Swift Berserker')) ||
                      !s.current('SP') ||
                      h.conditions.includes('Unconscious') ||
                      s.dead)
                  }
                  onClick={() =>
                    change({
                      ...h,
                      featureStates: { ...h.featureStates, rage: !s.raging },
                      spent: s.raging
                        ? h.spent
                        : {
                            ...h.spent,
                            AP:
                              (h.spent.AP ?? 0) +
                              Number(!h.talents.slice(0, s.talentSlots).includes('Swift Berserker')),
                            SP: (h.spent.SP ?? 0) + 1,
                          },
                    })
                  }
                >
                  {s.raging ? 'End Rage' : 'Enter Rage'}
                </button>
              )}
            </div>
            {s.raging && (
              <p>
                Raging · −5 PD and AD, ADV on physical saves. Weapon rolls include +1 melee or unarmed damage.
                Resist all damage except True. End after 1 minute.
              </p>
            )}
            <h3>Health {status && '· ' + status}</h3>
            <p>
              Bloodied {s.bloodied} · Well-Bloodied {s.wellBloodied} · Death {s.deathThreshold}
            </p>
            {(!!bleed || !!burn) && (
              <button
                disabled={s.dead}
                onClick={() => {
                  change(startTurn(h, b));
                  notify('Applied start-of-turn damage.');
                }}
              >
                Apply start of turn · {bleed} True + {burn} Fire
              </button>
            )}
            {s.onDoor && !s.dead && (
              <button
                onClick={() => {
                  const die = rollD20WithAdjustment(0).chosen;
                  change(deathSave(h, b, die));
                  notify(
                    'Death Save · ' +
                      die +
                      ' → ' +
                      (die + s.saveBonus - s.exhaustion) +
                      ' vs DC 10' +
                      (die === 20 ? ' · Critical success' : die === 1 ? ' · Critical failure' : ''),
                  );
                }}
              >
                Roll Death Save
              </button>
            )}
            {h.conditions.includes('Unconscious') && (
              <p>
                Unconscious · No actions. Automatically fail Might and Agility saves except against poisons and
                diseases.
              </p>
            )}
            <div className="gridfields">
              <Numeric
                label="Temp HP"
                value={h.temporaryHP ?? 0}
                change={(temporaryHP) => change({ ...h, temporaryHP })}
              />
              <Numeric label="Amount" min={1} value={amount} change={setAmount} />
            </div>
            <div className="row">
              <button onClick={() => change(takeDamage(h, b, amount))}>Take {amount} damage</button>
              <button
                disabled={amount <= s.healingPenalty || hp >= s.max.HP}
                onClick={() => change(heal(h, b, amount))}
              >
                Heal {Math.max(0, amount - s.healingPenalty)} HP
              </button>
              <button disabled={restCost <= s.healingPenalty} onClick={() => change(spendRest(h, b, restCost))}>
                Spend {restCost} Rest → +{Math.max(0, restCost - s.healingPenalty)} HP
              </button>
            </div>
            {s.healingPenalty > 0 && <p>Healing reduced by {s.healingPenalty} per effect.</p>}
            <details>
              <summary>Rest & recovery · {h.spent.shortRests ?? 0}/2 short rests</summary>
              <p>
                Spend Rest Points above to heal. A half long rest refreshes Rest Points. A long rest also
                restores mana and Grit, clears Temp HP and Doomed, and removes one Exhausted stack. A full rest
                clears all Exhausted stacks.
              </p>
              <div className="row">
                {(['Short', 'Half long', 'Long', 'Full'] as const).map((kind) => (
                  <button
                    key={kind}
                    disabled={kind === 'Short' && (h.spent.shortRests ?? 0) >= 2}
                    onClick={() => {
                      change(rest(h, kind));
                      notify(kind + ' rest completed.');
                    }}
                  >
                    {kind} rest
                  </button>
                ))}
                <button onClick={() => change({ ...h, spent: { ...h.spent, shortRests: 0 } })}>
                  Reset daily count
                </button>
              </div>
            </details>
            {!!(
              h.featureStates &&
              Object.keys(h.featureStates).some((k) => k.startsWith('power.sustain.') && h.featureStates?.[k])
            ) && (
              <p>
                Sustaining ·{' '}
                {Object.keys(h.featureStates ?? {})
                  .filter((k) => k.startsWith('power.sustain.') && h.featureStates?.[k])
                  .map((k) => k.split('.').slice(3).join('.'))
                  .join(', ')}
              </p>
            )}
            {notice && <p role="status">{notice}</p>}
          </section>
          <section className="panel">
            <h2>Checks & saves</h2>
            <Choice label="Roll mode" value={mode} onChange={choose} options={['Normal', 'ADV', 'DisADV']} />
            <label className="tick">
              <input
                type="checkbox"
                checked={Boolean(h.turnChecks)}
                onChange={(e) => change({ ...h, turnChecks: e.target.checked ? {} : undefined })}
              />
              Track repeated checks this turn
            </label>
            {h.turnChecks && (
              <p>Each repeat adds DisADV. End turn resets the count. Saves and reactions are excluded.</p>
            )}
            <p className="roll" role="status">
              {result || 'Choose a check or save to roll.'}
            </p>
            <div className="row">
              {action('Attack', s.prime + s.cm)}
              {action('Martial', s.prime + s.cm)}
              {action('Spell', s.spellCheck)}
              {action('Spell attack', s.spellAttack, 'Attack')}
            </div>
            {weapons.length > 0 && (
              <details>
                <summary>Weapon & unarmed attacks · 1 AP</summary>
                <Numeric label="Target PD" value={target} change={setTarget} />
                {weapons.some((w) => w.properties.includes('Versatile')) && (
                  <label className="tick">
                    <input type="checkbox" checked={twoHands} onChange={(e) => setTwoHands(e.target.checked)} />
                    Wield versatile weapons with two hands (+2 to hit)
                  </label>
                )}
                {weapons.map((w) => (
                  <div key={w.id}>
                    <button
                      disabled={s.current('AP') < 1 || s.dead || h.conditions.includes('Unconscious')}
                      onClick={() => {
                        const modifier =
                          s.prime +
                          s.cm -
                          s.exhaustion +
                          (twoHands && w.properties.includes('Versatile') ? 2 : 0);
                        const outcome = rollD20WithAdjustment(
                          ['DisADV', 'Normal', 'ADV'].indexOf(mode) - 1 - s.disAdvantage('Attack'),
                        );
                        const hit = weaponResult(w, h.level, outcome.chosen, modifier, target, s.raging);
                        show(
                          w.name +
                            ' · ' +
                            outcome.rolls.join(' / ') +
                            ' → ' +
                            hit.total +
                            ' vs PD ' +
                            target +
                            ' · ' +
                            hit.result +
                            ' · ' +
                            hit.damage +
                            ' damage',
                        );
                        change(
                          trackCheck({ ...h, spent: { ...h.spent, AP: (h.spent.AP ?? 0) + 1 } }, 'Attack'),
                        );
                      }}
                    >
                      {w.name} · 1 AP
                    </button>
                    <p>{w.summary}</p>
                  </div>
                ))}
                <p>Apply range, positioning, enhancements and target resistances separately.</p>
              </details>
            )}
            <h3>Attribute saves</h3>
            <div className="row">
              {attributes.map((a) => action(a, h.scores[a] + s.cm + h.saves[a] + s.saveBonus, 'Save'))}
            </div>
            <h3>Attribute checks</h3>
            <div className="row">{attributes.map((a) => action(a, h.scores[a], a, a + ' check'))}</div>
            <h3>Skills</h3>
            <div className="row">
              {b.skills.map(({ name }, i) => {
                const a = skillAttributes[i];
                return action(name, (a === 'Prime' ? s.prime : h.scores[a]) + 2 * (h.skills[name] ?? 0), a);
              })}
            </div>
            <h3>Trades</h3>
            <Choice label="Trade" options={b.trades.map((t) => t.name)} value={trade} onChange={chooseTrade} />
            <p>
              {tradeRule?.paragraphs[0]} · {ranks[h.trades[trade] ?? 0]}
            </p>
            <div className="row">
              {attributes
                .filter((a) => tradeAttr.includes(a))
                .map((a) => action(trade, h.scores[a] + 2 * (h.trades[trade] ?? 0), a, trade + ' · ' + a))}
            </div>
            <p>
              {Object.entries(h.trades)
                .filter(([, rank]) => rank)
                .map(([name, rank]) => name + ' · ' + ranks[rank])
                .join(' / ')}
            </p>
            <h3>Languages</h3>
            <p>Fluent · {['Common', ...Object.keys(h.tongues).filter((k) => h.tongues[k] === 2)].join(', ')}</p>
            {Object.keys(h.tongues).some((k) => h.tongues[k] === 1) && (
              <>
                <p>
                  Limited ·{' '}
                  {Object.keys(h.tongues)
                    .filter((k) => h.tongues[k] === 1)
                    .join(', ')}
                </p>
                <div className="row">
                  {(['Intelligence', 'Charisma'] as const).map((a) =>
                    action('Language', h.scores[a], a, 'Language · ' + a),
                  )}
                </div>
              </>
            )}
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
                Speed: s.immobile ? 0 : s.speed,
                'First move': s.immobile ? 0 : s.movement,
                'Cost / space': s.moveCost,
                Jump: s.immobile ? 0 : s.jump,
                Breath: s.breath,
                ...s.movementTypes,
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
            <p>Breath is measured in minutes when calm and rounds under stress.</p>
            <h3>Passive scores</h3>
            <div className="metrics">
              {['Awareness', 'Insight', 'Investigation', 'Stealth'].map((name) => (
                <div key={name}>
                  <small>{name}</small>
                  <b>{s.passive[name]}</b>
                </div>
              ))}
            </div>
            <h3>Conditions</h3>
            <Choice
              label="Add condition"
              options={b.conditions
                .map((c) => c.name)
                .filter((c) => !h.conditions.includes(c) && !s.immunity(c))}
              value=""
              empty="Choose…"
              onChange={(v) => v && updateConditions([...h.conditions, v])}
            />
            <div>
              {[...new Set(h.conditions)].map((c) => {
                const stacked = c.endsWith(' X');
                const rule = items.find((x) => x.title === c && x.page >= 177 && x.page <= 178);
                const adjust = (n: number) =>
                  updateConditions([
                    ...h.conditions.filter((v) => v !== c),
                    ...Array<string>(Math.min(99, n)).fill(c),
                  ]);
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
                Roll penalties, resource limits and movement restrictions are reflected above. Apply
                start-of-turn effects once, after any damage modifiers. Track durations and target-specific
                effects manually.
              </p>
            )}
            <p>{[h.ancestry, h.second, ...h.traits, ...h.paths].filter(Boolean).join(' · ')}</p>
          </section>
        </aside>
      </div>
    </fieldset>
  );
}
