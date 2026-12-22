import { useEffect, useMemo, useState } from 'react';
import { useCampaignStore } from '../store/campaignStore';
import { useAuth } from '../auth/AuthContext';
import { RULES_VERSION_OPTIONS } from '../data/rulesVersions';
import { generateUUID } from '../utils/gameUtils';
import { blank, convert, readBook, type Book, type Hero } from './rules';
import { readSave, useBetaSave, type Save } from './storage';
import Library from './Library';
import { entries } from './entries';
import { Builder } from './Builder';
import Sheet from './Sheet';
import Combat from './Combat';
import './beta.css';

function download(save: Save) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.download = 'DC20-0.11-' + new Date().toISOString().slice(0, 10) + '.json';
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function BetaWorkspace({ onReturn }: { onReturn: () => void }) {
  const { user } = useAuth();
  const [book, set] = useState<Book>();
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/data/0.11/Core.json', { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) set(readBook(data));
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [attempt]);
  return (
    <div className="beta">
      {book ? (
        <Workspace key={user?.uid ?? 'local'} uid={user?.uid} b={book} onReturn={onReturn} />
      ) : (
        <main>
          <h1>{error ? 'Couldn’t open the 0.11 library' : 'Opening DC20 Beta 0.11…'}</h1>
          {error && (
            <button
              onClick={() => {
                fail(false);
                retry(attempt + 1);
              }}
            >
              Try again
            </button>
          )}
          <button onClick={onReturn}>Return to 0.10.5</button>
        </main>
      )}
    </div>
  );
}
function Workspace({ b, uid, onReturn }: { b: Book; uid?: string; onReturn: () => void }) {
  const { save, update, status, conflict, resolve, damaged, retry } = useBetaSave(uid);
  const legacy = useCampaignStore((s) => s.characters);
  const items = useMemo(() => entries(b), [b]);
  const [tab, go] = useState('Characters');
  const [selected, pick] = useState('');
  const [draft, edit] = useState<Hero>();
  const [notice, tell] = useState('');
  const current = save.heroes.find((h) => h.id === selected);
  function leave() {
    return !draft || confirm('Discard this unsaved draft?');
  }
  function navigate(next: string) {
    if (leave()) {
      edit(undefined);
      pick('');
      tell('');
      go(next);
      window.scrollTo(0, 0);
    }
  }
  function change(hero: Hero) {
    update({
      heroes: save.heroes.some((h) => h.id === hero.id)
        ? save.heroes.map((h) => (h.id === hero.id ? hero : h))
        : [...save.heroes, hero],
    });
  }
  function start(hero: Hero) {
    edit(hero);
    window.scrollTo(0, 0);
  }
  async function restore(file?: File) {
    if (!file) return;
    try {
      const restored = readSave(await file.text());
      if (
        confirm(
          'Replace only your 0.11 workspace with ' +
            restored.heroes.length +
            ' saved characters and session data?',
        )
      ) {
        update({ ...restored, revision: generateUUID() });
        navigate('Characters');
      }
    } catch {
      tell('Choose a valid 0.11 backup. Your saves are unchanged.');
    }
  }
  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <img src="/favicon.png" alt="" />
            DC20 Hub
          </div>
          <nav>
            {['Characters', 'Library', 'Combat', 'Backups'].map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => navigate(t)}>
                {t}
              </button>
            ))}
          </nav>
          <select
            aria-label="Rules version"
            value="0.11"
            onChange={() => {
              if (leave()) onReturn();
            }}
          >
            {RULES_VERSION_OPTIONS.map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
          </select>
        </div>
      </header>
      <main>
        <div className="titlebar topline">
          <small>Core rules / Beta 0.11</small>
          <span role="status">
            {status} {status === 'Cloud unavailable' && <button onClick={retry}>Retry</button>}
          </span>
        </div>
        {damaged ? (
          <p role="alert">
            The browser copy couldn’t be read. Saving is paused to protect it. Return to 0.10.5 using the edition
            menu.
          </p>
        ) : conflict ? (
          <section className="panel">
            <h2>Two copies of your 0.11 save</h2>
            <p>Changes were made on another device. Download both copies before choosing which one to keep.</p>
            <div className="row">
              <button onClick={() => download(save)}>Export device copy</button>
              <button onClick={() => download(conflict)}>Export cloud copy</button>
            </div>
            <div className="row">
              <button
                onClick={() => {
                  if (confirm('Replace the cloud copy with this device’s data?')) resolve(false);
                }}
              >
                Keep device copy
              </button>
              <button
                onClick={() => {
                  if (confirm('Replace this device’s data with the cloud copy?')) {
                    resolve(true);
                    edit(undefined);
                    pick('');
                  }
                }}
              >
                Keep cloud copy
              </button>
            </div>
          </section>
        ) : tab === 'Library' ? (
          <Library items={items} />
        ) : tab === 'Combat' ? (
          <Combat save={save} b={b} update={update} />
        ) : tab === 'Backups' ? (
          <section className="panel">
            <h1>0.11 backups</h1>
            <p>
              Download your characters, active encounter and session notes. Your 0.10.5 data has its own backup in
              that edition.
            </p>
            <button className="primary" onClick={() => download(save)}>
              Download 0.11 backup
            </button>
            <label>
              Restore a 0.11 backup
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  void restore(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            {notice && <p role="alert">{notice}</p>}
          </section>
        ) : draft ? (
          <Builder
            copy={!!draft.origin && !current}
            initial={draft}
            b={b}
            items={items}
            cancel={() => edit(undefined)}
            save={(hero) => {
              change(hero);
              pick(hero.id);
              edit(undefined);
              window.scrollTo(0, 0);
            }}
          />
        ) : current ? (
          <>
            <button onClick={() => pick('')}>← All characters</button>
            <Sheet
              h={current}
              b={b}
              items={items}
              change={change}
              edit={() => start(current)}
              remove={() => {
                if (save.encounter?.order.some((x) => x.team === 'PC' && x.members.includes(current.id)))
                  return alert('End the encounter before removing this participant.');
                if (confirm('Delete ' + current.name + ' from 0.11?')) {
                  update({ heroes: save.heroes.filter((x) => x.id !== current.id) });
                  pick('');
                }
              }}
            />
          </>
        ) : (
          <>
            <div className="titlebar">
              <h1>Characters</h1>
              <button className="primary" onClick={() => start(blank())}>
                ＋ New character
              </button>
            </div>
            <div className="cards">
              {save.heroes.map((h) => (
                <button className="card" key={h.id} onClick={() => pick(h.id)}>
                  <small>
                    Level {h.level} · {h.profession}
                  </small>
                  <h2>{h.name}</h2>
                  {h.ancestry} {h.subclass} <span>→</span>
                </button>
              ))}
            </div>
            {!save.heroes.length && (
              <section className="panel welcome">
                <small>Character creation · pp. 186–190</small>
                <h2>Build your first 0.11 hero</h2>
                <p>
                  Choose from 13 core classes and 15 ancestries. Check your Save Points, plan a path and roll from
                  your sheet.
                </p>
                <button onClick={() => navigate('Library')}>Explore the rules →</button>
              </section>
            )}
            <section className="panel">
              <h2>Bring a character from 0.10.5</h2>
              <p>
                Review an editable copy before saving. Your original character, inventory and campaigns stay in
                0.10.5.
              </p>
              {!legacy.length && (
                <p>
                  No 0.10.5 characters found. Restore older backups in <button onClick={onReturn}>0.10.5</button>{' '}
                  first.
                </p>
              )}
              {legacy.map((h) => (
                <div className="titlebar legacy" key={h.id}>
                  <div>
                    <strong>{h.name}</strong>
                    <p>
                      Level {h.level} · {h.ancestry} {h.class}
                    </p>
                  </div>
                  <button onClick={() => start(convert(h, b))}>
                    {save.heroes.some((v) => v.origin?.id === h.id) ? 'Review another copy' : 'Review conversion'}
                  </button>
                </div>
              ))}
            </section>
          </>
        )}
      </main>
    </>
  );
}
