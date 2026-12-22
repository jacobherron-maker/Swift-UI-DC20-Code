import { useEffect, useState } from 'react';
import { doc, getDoc, runTransaction } from 'firebase/firestore';
import { firestore } from '../lib/firebase';
import { generateUUID } from '../utils/gameUtils';
import { attributes, blank, type Hero } from './rules';

export const keyFor = (uid?: string) => 'dc20hub:0.11:' + (uid ?? 'local');
export type Slot = { team: 'PC' | 'Enemy'; members: string[] };
export interface Encounter {
  order: Slot[];
  round: number;
  turn: number;
  enemies: { name: string; hp: number }[];
}
export interface Save {
  format: 'dc20hub-0.11';
  version: 1;
  revision: string;
  heroes: Hero[];
  encounter: Encounter | null;
  journal: string;
}
export function emptySave(): Save {
  return { format: 'dc20hub-0.11', version: 1, revision: '', heroes: [], encounter: null, journal: '' };
}
function validHero(h: Hero) {
  const model = blank();
  return (
    !!h.id &&
    Number.isInteger(h.level) &&
    h.level >= 1 &&
    h.level <= 20 &&
    Object.entries(model).every(([k, v]) => {
      const field = h[k as keyof Hero];
      if (Array.isArray(v)) return Array.isArray(field) && field.every((x) => typeof x === 'string');
      if (typeof v === 'object')
        return (
          field &&
          typeof field === 'object' &&
          !Array.isArray(field) &&
          Object.values(field).every(Number.isFinite)
        );
      return typeof field === typeof v;
    }) &&
    attributes.every((a) => Number.isInteger(h.scores[a]) && Number.isInteger(h.saves[a])) &&
    (!h.origin ||
      (typeof h.origin.id === 'string' &&
        typeof h.origin.name === 'string' &&
        (h.origin.reviewed === undefined ||
          (Array.isArray(h.origin.reviewed) && h.origin.reviewed.every(Number.isInteger))) &&
        Array.isArray(h.origin.review) &&
        h.origin.review.every((s) => typeof s === 'string')))
  );
}
function validEncounter(e: Encounter, heroes: Hero[]) {
  if (
    !Number.isInteger(e.round) ||
    e.round < 1 ||
    !Number.isInteger(e.turn) ||
    !Array.isArray(e.order) ||
    !Array.isArray(e.enemies) ||
    !e.enemies.every((x) => typeof x.name === 'string' && Number.isFinite(x.hp))
  )
    return false;
  const expected = new Set(heroes.map((h) => h.id));
  const pcs = new Set<string>();
  const enemies = new Set<string>();
  for (const slot of e.order) {
    if (!['PC', 'Enemy'].includes(slot.team) || !Array.isArray(slot.members)) return false;
    const members = slot.team === 'PC' ? pcs : enemies;
    for (const id of slot.members) {
      if (typeof id !== 'string' || members.has(id)) return false;
      if (slot.team === 'PC' ? !expected.has(id) : !/^([1-9][0-9]*|0)$/.test(id) || Number(id) >= e.enemies.length)
        return false;
      members.add(id);
    }
  }
  return pcs.size > 0 && !!e.order[e.turn]?.members.length;
}
export function readSave(json: string): Save {
  const s: Save = JSON.parse(json);
  const e = s.encounter;
  if (
    s.format !== 'dc20hub-0.11' ||
    s.version !== 1 ||
    typeof s.revision !== 'string' ||
    typeof s.journal !== 'string' ||
    !Array.isArray(s.heroes) ||
    !s.heroes.every(validHero) ||
    new Set(s.heroes.map((h) => h.id)).size !== s.heroes.length ||
    (e !== null && !validEncounter(e, s.heroes))
  )
    throw Error('Invalid 0.11 save');
  return s;
}
// The local copy remains authoritative until its revision has been acknowledged.
// A transaction never overwrites an edit from another device without review.
type Local = { save: Save; base: string; damaged?: boolean };
function load(key: string): Local {
  try {
    const json = localStorage.getItem(key);
    if (!json) return { save: emptySave(), base: '' };
    const item = JSON.parse(json);
    if (typeof item.base !== 'string') throw Error('Missing sync revision');
    return { save: readSave(JSON.stringify(item.save)), base: item.base };
  } catch {
    return { save: emptySave(), base: '', damaged: true };
  }
}
export function useBetaSave(uid?: string) {
  const key = keyFor(uid);
  const [local, setLocal] = useState(() => load(key));
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState<Save | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (local.damaged) return;
    // Surface quota errors without suppressing access to the export button.
    void Promise.resolve().then(() => {
      try {
        localStorage.setItem(key, JSON.stringify(local));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });
  }, [local, key]);
  useEffect(() => {
    if (!firestore || !uid || local.damaged || conflict) return;
    const db = firestore;
    const ref = doc(db, 'hub_state', uid, 'editions', '0.11');
    let disposed = false;
    const dirty = local.save.revision !== local.base;
    const timer = setTimeout(
      async () => {
        setMessage(dirty ? 'Sync pending' : 'Checking cloud…');
        try {
          if (dirty) {
            const remote = await runTransaction(db, async (tx) => {
              const snap = await tx.get(ref);
              const current = snap.exists() ? readSave(snap.data().json) : emptySave();
              if (current.revision === local.save.revision) return null;
              if (current.revision !== local.base) return current;
              tx.set(ref, { json: JSON.stringify(local.save) });
              return null;
            });
            if (disposed) return;
            if (remote) {
              setConflict(remote);
              return;
            }
            setLocal({ ...local, base: local.save.revision });
          } else {
            const snap = await getDoc(ref);
            if (disposed) return;
            if (snap.metadata.fromCache) throw Error('Offline');
            if (snap.exists()) {
              const remote = readSave(snap.data().json);
              if (remote.revision !== local.base) setLocal({ save: remote, base: remote.revision });
            }
          }
          setMessage('Cloud saved');
        } catch {
          if (!disposed) setMessage('Cloud unavailable');
        }
      },
      dirty ? 700 : 0,
    );
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [uid, local, conflict, attempt]);
  const update = (patch: Partial<Save>) =>
    setLocal((old) => ({ ...old, save: { ...old.save, ...patch, revision: generateUUID() } }));
  const resolve = (useRemote: boolean) => {
    if (!conflict) return;
    setLocal({ save: useRemote ? conflict : local.save, base: conflict.revision });
    setConflict(null);
  };
  return {
    save: local.save,
    update,
    conflict,
    resolve,
    retry: () => retry((x) => x + 1),
    damaged: local.damaged,
    status: failed
      ? 'Browser save failed — export a backup'
      : message === 'Cloud saved' && local.base !== local.save.revision
        ? 'Sync pending'
        : message || 'Saved on this device',
  };
}
