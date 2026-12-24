import { CharacterAvatarEditor } from '../components/character/CharacterAvatar';
import { useState } from 'react';
import { attributes, availableTraits, languages, ranks, stats, sum, type Hero, type Book } from './rules';
import { Article } from './Library';
import type { Entry } from './entries';

export function Choice({
  label,
  options,
  value,
  onChange,
  empty,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
  empty?: string;
}) {
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {empty && <option value="">{empty}</option>}
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
export function Numeric({
  label,
  value,
  min = 0,
  max = 99,
  change,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  change: (n: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => change(Math.max(min, Math.min(max, Math.trunc(Number(e.target.value)))))}
      />
    </label>
  );
}
const names = (list: { name: string }[]) => list.map((x) => x.name);
const sections = [
  'Identity',
  'Attributes',
  'Ancestry',
  'Training',
  'Progression',
  'Powers',
  'Equipment',
  'Adjustments',
];
export function Builder({
  copy,
  initial,
  b,
  items,
  save,
  cancel,
}: {
  copy: boolean;
  initial: Hero;
  b: Book;
  items: Entry[];
  save: (h: Hero) => void;
  cancel: () => void;
}) {
  const [h, set] = useState(initial);
  const [section, go] = useState('Identity');
  const s = stats(h, b);
  const update = (fields: Partial<Hero>) => set({ ...h, ...fields });
  const profession = b.classes.find((x) => x.name === h.profession);
  const traits = availableTraits(h, b);
  const errors = s.checks;
  const origin = h.origin;
  const reviewed = origin?.reviewed ?? [];
  const [filter, search] = useState('');
  const anyGear = (kind: string) => (kind.includes('armor') ? 'armor' : kind);
  function equip(name: string) {
    if (h.gear.includes(name)) return update({ gear: h.gear.filter((x) => x !== name) });
    const kind = anyGear(b.gear.find((x) => x.name === name)!.kind);
    const keep = h.gear.filter(
      (x) =>
        !['armor', 'Shield'].includes(kind) || !b.gear.some((g) => g.name === x && anyGear(g.kind) === kind),
    );
    update({ gear: [...keep, name] });
  }
  function slots(key: 'paths' | 'talents' | 'boons', length: number, choices: string[]) {
    return Array.from({ length }, (_, i) => {
      const value = h[key][i] ?? '';
      const entry = items.find(
        (x) =>
          (x.title === value || (key === 'paths' && x.title === value + ' Path')) &&
          x.page >= 191 &&
          x.page <= 204,
      );
      return (
        <div key={key + i}>
          <Choice
            label={
              key === 'paths'
                ? 'Path ' + (i + 1)
                : key === 'boons'
                  ? 'Epic Boon ' + (i + 1)
                  : 'Talent ' + (i + 1)
            }
            options={choices}
            value={value}
            empty="Choose…"
            onChange={(x) => {
              const values = Array.from({ length }, (_, n) => (n === i ? x : (h[key][n] ?? '')));
              update({ [key]: values });
            }}
          />
          {entry && (
            <details>
              <summary>Read rule</summary>
              <Article item={entry} />
            </details>
          )}
        </div>
      );
    });
  }
  const powerList = items.filter((x) =>
    section === 'Powers' ? ['Spells', 'Maneuvers'].includes(x.category) : x.category === 'Equipment',
  );
  const nav = (tab: string) => {
    go(tab);
    search('');
  };
  return (
    <>
      <div className="titlebar">
        <h1>{copy ? 'Review conversion' : h.name || 'New character'}</h1>
        <div className="row">
          <button onClick={cancel}>Cancel</button>
          <button
            className="primary"
            disabled={!h.name.trim() || !h.profession || !h.ancestry}
            onClick={() => save({ ...h, name: h.name.trim() })}
          >
            {copy ? 'Save copy' : 'Save character'}
          </button>
        </div>
      </div>
      {(!h.profession || !h.ancestry) && (
        <p className="warning" role="status">
          {!h.profession && 'Select a class under Identity. '}
          {!h.ancestry && 'Choose an ancestry under Ancestry to save.'}
        </p>
      )}
      <div className="row tabs">
        {sections.map((t) => (
          <button key={t} aria-pressed={t === section} onClick={() => nav(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="split">
        <section className="panel">
          <h2>{section}</h2>
          {section === 'Identity' && (
            <>
              <CharacterAvatarEditor
                name={h.name}
                image={h.avatarDataURL}
                onChange={(avatarDataURL) => update({ avatarDataURL })}
                className="w-32"
              />
              <div className="gridfields">
                <label>
                  Name
                  <input
                    value={h.name}
                    placeholder="Character name"
                    onChange={(e) => update({ name: e.target.value })}
                  />
                </label>
                <Choice
                  label="Level"
                  options={Array.from({ length: 20 }, (_, i) => String(i + 1))}
                  value={String(h.level)}
                  onChange={(x) => {
                    const level = Number(x);
                    const next = stats({ ...h, level }, b);
                    update({
                      level,
                      subclass: level >= 3 ? h.subclass : '',
                      paths: h.paths.slice(0, next.pathSlots),
                      talents: h.talents.slice(0, next.talentSlots),
                      boons: h.boons.slice(0, next.boons),
                    });
                  }}
                />
                <Choice
                  label="Class"
                  options={names(b.classes)}
                  value={h.profession}
                  empty="Choose class…"
                  onChange={(x) => update({ profession: x, subclass: '' })}
                />
                {h.level >= 3 && profession && (
                  <Choice
                    label="Subclass"
                    options={[...names(profession.subclasses), 'Paragon']}
                    value={h.subclass}
                    empty="Choose subclass…"
                    onChange={(x) => update({ subclass: x })}
                  />
                )}
              </div>
              {profession && (
                <details>
                  <summary>
                    {profession.name} progression · p. {profession.page}
                  </summary>
                  <Article item={items.find((x) => x.title === profession.name + ' progression')!} />
                </details>
              )}
              <label>
                Background
                <textarea value={h.background} onChange={(e) => update({ background: e.target.value })} />
              </label>
              <label>
                Notes and feature choices
                <textarea rows={5} value={h.notes} onChange={(e) => update({ notes: e.target.value })} />
              </label>
            </>
          )}
          {section === 'Attributes' && (
            <>
              <p>
                Point buy · {sum(h.scores)} / {s.scoreBudget} total · maximum {s.attributeLimit} per attribute
              </p>
              <div className="gridfields">
                {attributes.map((a) => (
                  <Numeric
                    key={a}
                    label={a}
                    value={h.scores[a]}
                    min={-2}
                    max={s.attributeLimit}
                    change={(v) => update({ scores: { ...h.scores, [a]: v } })}
                  />
                ))}
              </div>
              <h3>
                Save Points · {sum(h.saves)} / {s.saveBudget}
              </h3>
              <p>Charisma + 2 points. Allocate up to 3 to each save.</p>
              <div className="gridfields">
                {attributes.map((a) => (
                  <Numeric
                    key={a}
                    label={a + ' Save'}
                    value={h.saves[a]}
                    max={Math.min(3, Math.max(0, s.saveBudget - sum(h.saves) + h.saves[a]))}
                    change={(v) => update({ saves: { ...h.saves, [a]: v } })}
                  />
                ))}
              </div>
            </>
          )}
          {section === 'Ancestry' && (
            <>
              <div className="gridfields">
                <Choice
                  label="Ancestry"
                  options={[...names(b.ancestries), 'Custom']}
                  empty="Choose ancestry…"
                  value={h.ancestry}
                  onChange={(ancestry) => update({ ancestry, second: '', traits: [] })}
                />
                {h.ancestry !== 'Custom' && (
                  <Choice
                    label="Second ancestry"
                    options={names(b.ancestries).filter((x) => x !== h.ancestry)}
                    value={h.second}
                    empty="None"
                    onChange={(second) =>
                      update({
                        second,
                        traits: h.traits.filter((x) =>
                          availableTraits({ ...h, second }, b).some((t) => t.name === x),
                        ),
                      })
                    }
                  />
                )}
              </div>
              <h3>
                Trait points · {s.ancestrySpent} / {s.ancestryBudget}
              </h3>
              {traits.some((t) => t.default) && (
                <button
                  onClick={() =>
                    update({ traits: names(traits.filter((t) => t.default && t.ancestry === h.ancestry)) })
                  }
                >
                  Use {h.ancestry} defaults
                </button>
              )}
              {traits.map((t) => (
                <div className="tick" key={t.name}>
                  <input
                    type="checkbox"
                    id={'trait-' + t.name.replaceAll(' ', '-')}
                    aria-label={t.name}
                    checked={h.traits.includes(t.name)}
                    onChange={(e) =>
                      update({
                        traits: e.target.checked ? [...h.traits, t.name] : h.traits.filter((x) => x !== t.name),
                      })
                    }
                  />
                  <span>
                    {h.traits.includes(t.name) && /multiple times/i.test(t.description) && (
                      <Numeric
                        label={'Times taken · ' + t.name}
                        value={h.traits.filter((n) => n === t.name).length}
                        min={1}
                        max={20}
                        change={(n) =>
                          update({
                            traits: [...h.traits.filter((v) => v !== t.name), ...Array<string>(n).fill(t.name)],
                          })
                        }
                      />
                    )}
                    <label htmlFor={'trait-' + t.name.replaceAll(' ', '-')}>
                      <strong>
                        {t.name} ({t.points})
                      </strong>{' '}
                      · p. {t.page}
                      <br />
                      {t.description}
                    </label>
                  </span>
                </div>
              ))}
            </>
          )}
          {section === 'Training' && (
            <>
              <p>
                Exceed your normal mastery limit ({ranks[s.stage]}) by one rank for one extra point. If a
                feature grants the higher limit, refund the extra point under Adjustments.
              </p>
              <div className="gridfields">
                <Numeric
                  label="Skills traded for 2 trades each"
                  value={h.skillExchange}
                  change={(skillExchange) => update({ skillExchange })}
                />
                <Numeric
                  label="Trades exchanged for 2 languages each"
                  value={h.tradeExchange}
                  change={(tradeExchange) => update({ tradeExchange })}
                />
              </div>
              {(['skills', 'trades', 'tongues'] as const).map((key) => {
                const options =
                  key === 'tongues' ? ['Untrained', 'Limited', 'Fluent'] : ranks.slice(0, 2 + s.stage);
                return (
                  <div key={key}>
                    <h3>
                      {key === 'tongues' ? 'Languages • Common fluent' : key} ·{' '}
                      {key === 'tongues' ? sum(h[key]) : s.trainingSpent(h[key])} /{' '}
                      {key === 'skills'
                        ? s.skillBudget
                        : key === 'trades'
                          ? s.tradeBudget
                          : 2 + 2 * h.tradeExchange}
                    </h3>
                    <div className="gridfields">
                      {(key === 'tongues' ? languages : names(b[key])).map((name) => (
                        <Choice
                          key={name}
                          label={name}
                          value={options[h[key][name] ?? 0] ?? ''}
                          options={options}
                          onChange={(v) => update({ [key]: { ...h[key], [name]: options.indexOf(v) } })}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </>
          )}
          {section === 'Progression' && (
            <>
              <p>
                Check talent prerequisites and record individual feature choices under Identity. Use Adjustments
                for additional benefits.
              </p>
              {!s.pathSlots && <p>Choose your first talent and path at level 2.</p>}
              <div className="gridfields">
                {slots('paths', s.pathSlots, ['Martial', 'Spellcaster'])}
                {slots('talents', s.talentSlots, names([...b.generalTalents, ...b.classTalents]))}
                {slots('boons', s.boons, names(b.epicBoons))}
              </div>
              <h3>{h.profession} reference</h3>
              {items
                .filter((x) => x.group === h.profession)
                .map((x, i) => (
                  <details key={i}>
                    <summary>
                      {x.title} · {x.page}
                    </summary>
                    <Article item={x} />
                  </details>
                ))}
            </>
          )}

          {(section === 'Powers' || section === 'Equipment') && (
            <>
              <p>
                {section === 'Powers'
                  ? 'Choose from your class list and granted powers.'
                  : 'Select equipped gear. Choosing new armor or a shield replaces the previous one.'}
              </p>
              <input
                type="search"
                aria-label="Filter choices"
                placeholder="Filter choices…"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              {powerList
                .filter((x) => (x.title + ' ' + x.group).toLowerCase().includes(filter.toLowerCase()))
                .map((x) => {
                  const key =
                    x.category === 'Spells' ? 'spells' : x.category === 'Maneuvers' ? 'maneuvers' : 'gear';
                  return (
                    <div className="pick" key={x.title}>
                      <input
                        type="checkbox"
                        aria-label={x.title}
                        checked={h[key].includes(x.title)}
                        onChange={(e) =>
                          key === 'gear'
                            ? equip(x.title)
                            : update({
                                [key]: e.target.checked
                                  ? [...h[key], x.title]
                                  : h[key].filter((v) => v !== x.title),
                              })
                        }
                      />
                      <details>
                        <summary>
                          {x.title} · {x.group}
                        </summary>
                        <Article item={x} />
                      </details>
                    </div>
                  );
                })}
            </>
          )}
          {section === 'Adjustments' && (
            <>
              <p>
                Add bonuses or penalties for features, traits, talents and equipment that the base calculations
                don’t cover. Check earlier adjustments for bonuses now applied automatically, including
                unarmored defenses, class health, spells and ancestry traits. Record your choices in Notes.
              </p>
              <div className="gridfields">
                {[
                  'HP',
                  'SP',
                  'MP',
                  'PD',
                  'AD',
                  'Speed',
                  'Movement',
                  'Attributes',
                  'Skills',
                  'Trades',
                  'Ancestry',
                  'Spells',
                  'Maneuvers',
                ].map((key) => (
                  <Numeric
                    key={key}
                    label={key}
                    value={h.bonuses[key] ?? 0}
                    min={-99}
                    change={(v) => update({ bonuses: { ...h.bonuses, [key]: v } })}
                  />
                ))}
              </div>
            </>
          )}
          {section !== 'Adjustments' && (
            <button className="primary next" onClick={() => nav(sections[sections.indexOf(section) + 1])}>
              Next · {sections[sections.indexOf(section) + 1]} →
            </button>
          )}
        </section>
        <aside className="panel">
          <small>
            Level {h.level} · Tier {s.stage}
          </small>
          <h2>{h.name || h.profession || 'New character'}</h2>
          <div className="metrics">
            {Object.entries({
              HP: s.max.HP,
              SP: s.max.SP,
              MP: s.max.MP,
              PD: s.pd,
              AD: s.ad,
              Speed: s.speed,
            }).map(([key, v]) => (
              <div key={key}>
                <small>{key}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <p>
            Spells {h.spells.length} / {s.spellLimit} · Maneuvers {h.maneuvers.length} / {s.maneuverLimit}
          </p>
          {origin && (
            <>
              <h3>From 0.10.5 · {origin.name}</h3>
              <p>
                Your original stays in 0.10.5. Check each item as you review it. You can save and finish later.
              </p>
              {origin.review.map((v, i) => (
                <label className="tick" key={i}>
                  <input
                    type="checkbox"
                    checked={reviewed.includes(i)}
                    onChange={(event) =>
                      update({
                        origin: {
                          ...origin,
                          reviewed: event.target.checked ? [...reviewed, i] : reviewed.filter((n) => n !== i),
                        },
                      })
                    }
                  />
                  <span>{v}</span>
                </label>
              ))}
            </>
          )}
          {errors.length > 0 && (
            <>
              <h3>To review</h3>
              {errors.map((x) => (
                <p className="warning" key={x}>
                  {x}
                </p>
              ))}
              <p>You can save an unfinished build and return to it later.</p>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
