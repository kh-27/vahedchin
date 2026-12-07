/** FR-44: scenarios live in the browser's IndexedDB; nothing is sent anywhere (NFR-04). */

import { normalizeState, type AppState } from "../app/scenario";

const DB = "vahedchin";
const STORE = "state";
const KEY = "app";
const JOURNAL = "vahedchin:pending-state";

let connection: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      db.onclose = () => { connection = undefined; };
      resolve(db);
    };
    req.onerror = () => { connection = undefined; reject(req.error); };
  });
  return connection;
}

function run<T>(mode: IDBTransactionMode, f: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = f(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = () => reject(tx.error ?? new Error("Storage transaction aborted"));
      }),
  );
}

export async function loadState(): Promise<AppState | null> {
  // A reload can interrupt an IndexedDB commit after React has painted the new plan.
  // The synchronous journal contains that exact pending snapshot, not an older plan.
  try {
    const pending = localStorage.getItem(JOURNAL);
    if (pending) {
      const state = normalizeState(JSON.parse(pending));
      if (state) return state;
    }
  } catch { /* IndexedDB remains available when localStorage is disabled. */ }
  return normalizeState(await run<unknown>("readonly", (s) => s.get(KEY)));
}

export async function saveState(state: AppState): Promise<void> {
  const pending = JSON.stringify(state);
  try { localStorage.setItem(JOURNAL,pending); } catch { /* Storage quota/private mode. */ }
  await run("readwrite", (s) => s.put(state, KEY));
  try {
    if (localStorage.getItem(JOURNAL) === pending) localStorage.removeItem(JOURNAL);
  } catch { /* The IndexedDB snapshot is already committed. */ }
}

/** Ask the browser not to evict our data (risk: cleared browser storage). */
export async function persist(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
