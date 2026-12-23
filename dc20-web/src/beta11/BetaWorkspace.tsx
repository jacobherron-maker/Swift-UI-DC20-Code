import { useEffect, useMemo, useState, useLayoutEffect, type ReactNode } from 'react';
import {
  CampaignScope,
  createWorkspaceStore,
  migratePersistedState,
  useCampaignStore,
} from '../store/campaignStore';
import { useAuth } from '../auth/AuthContext';
import type { EquipmentCatalogItem } from '../types/models';
import { readBook, type Book } from './rules';
import { readSave, hubData, useBetaSave, type Save } from './storage';
import { BetaContext } from './context';
import { catalog } from './catalog';
import { fromCharacter, toCharacter } from './bridge';
import './beta.css';

function download(save: Save) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.download = 'DC20-0.11-' + new Date().toISOString().slice(0, 10) + '.json';
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function BetaWorkspace({ onReturn, children }: { onReturn: () => void; children: ReactNode }) {
  const { user } = useAuth();
  const [extras, setExtras] = useState<EquipmentCatalogItem[]>([]);
  const [book, set] = useState<Book>();
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const supplements = ['MundaneObjects', 'AdventureRewards', 'MagicalConsumables', 'Poisons'];
    void Promise.allSettled(
      supplements.map(async (name) => {
        const res = await fetch('/data/' + name + '.json', { signal: controller.signal });
        if (!res.ok) throw Error();
        const records: EquipmentCatalogItem[] = await res.json();
        return records.map((item) => ({
          ...item,
          sourceDocument: item.sourceDocument ?? 'DC20 Magazine 27 — Mundane Objects',
        }));
      }),
    ).then((results) => {
      if (!controller.signal.aborted)
        setExtras(results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])));
    });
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
    <>
      {book ? (
        <Workspace key={user?.uid ?? 'local'} uid={user?.uid} b={book} extras={extras} onReturn={onReturn}>
          {children}
        </Workspace>
      ) : (
        <div className="beta">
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
        </div>
      )}
    </>
  );
}

function Workspace({
  b,
  uid,
  children,
  onReturn,
  extras,
}: {
  b: Book;
  extras: EquipmentCatalogItem[];
  uid?: string;
  children: ReactNode;
  onReturn: () => void;
}) {
  const sync = useBetaSave(uid);
  const { save, update, damaged, conflict, resolve } = sync;
  const legacy = useCampaignStore((s) => s.characters);
  const data = useMemo(() => catalog(b), [b]);
  const equipment = useMemo(() => [...data.equipment, ...extras], [data, extras]);
  const [store] = useState(createWorkspaceStore);
  const [restored, setRestored] = useState(0);
  const [defaults] = useState(() => {
    const { selectedPaletteID, customPalettes, appearanceSettings, isDarkMode } = useCampaignStore.getState();
    return hubData(
      migratePersistedState({ selectedPaletteID, customPalettes, appearanceSettings, isDarkMode }),
    );
  });
  const characters = useMemo(() => save.heroes.map((h) => toCharacter(h, data)), [save.heroes, data]);

  // Project the 0.11 save into a private store for the common views. Detach
  // the listener during hydration so a cloud read never causes a new write.
  useLayoutEffect(() => {
    store.setState({ ...(save.hub ?? defaults), characters });
    return store.subscribe((state, prev) => {
      const changed = state.characters !== prev.characters;
      if (
        !changed &&
        state.campaignData === prev.campaignData &&
        state.appearanceSettings === prev.appearanceSettings &&
        state.selectedPaletteID === prev.selectedPaletteID &&
        state.customPalettes === prev.customPalettes
      )
        return;
      const patch: Partial<Save> = { hub: hubData(state) };
      if (changed)
        patch.heroes = state.characters.map((c) =>
          prev.characters.includes(c) && c.betaHero ? c.betaHero : fromCharacter(c, data),
        );
      update(patch);
    });
  }, [store, data, characters, save.hub, update, defaults]);

  async function restore(file: File) {
    const restored = readSave(await file.text());
    if (
      !confirm(
        'Replace only your 0.11 workspace with this backup, including ' +
          restored.heroes.length +
          ' characters and all campaign data?',
      )
    )
      throw Error('Restore cancelled.');
    update({ ...restored, hub: restored.hub ?? defaults });
    setRestored((n) => n + 1);
  }
  if (damaged || conflict)
    return (
      <div className="beta">
        <main>
          {damaged && <p role="alert">The browser copy couldn’t be read. Saving is paused to protect it.</p>}
          {conflict && (
            <section className="panel">
              <h2>Two copies of your 0.11 save</h2>
              <p>
                Changes were made on another device. Download both copies before choosing which one to keep.
              </p>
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
                    if (confirm('Replace this device’s data with the cloud copy?')) resolve(true);
                  }}
                >
                  Keep cloud copy
                </button>
              </div>
            </section>
          )}
          <button onClick={onReturn}>Return to 0.10.5</button>
        </main>
      </div>
    );
  return (
    <CampaignScope.Provider key={restored} value={store}>
      <BetaContext.Provider
        value={{ ...data, equipment, ...sync, legacy, restore, download: () => download(save) }}
      >
        {children}
      </BetaContext.Provider>
    </CampaignScope.Provider>
  );
}
