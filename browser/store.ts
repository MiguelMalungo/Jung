// What the browser-only build keeps on the device: one IndexedDB database holding the
// app's SQLite file and the person's own files (photo, screenshots, voice notes).
// Nothing here is ever sent anywhere.

const NAME = 'jung';
const STORE = 'dados';
export const DATABASE_KEY = 'base-de-dados';
export const FILE_PREFIX = 'ficheiro/';

let opening: Promise<IDBDatabase | null> | null = null;
let kept = true;

/** Some browsers refuse to store anything (certain private windows). The app then runs from memory alone. */
function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise<IDBDatabase | null>((resolve) => {
    const give = (db: IDBDatabase | null) => {
      if (!db) kept = false;
      resolve(db);
    };
    try {
      const request = indexedDB.open(NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => give(request.result);
      request.onerror = () => give(null);
      request.onblocked = () => give(null);
    } catch {
      give(null);
    }
  });
  return opening;
}

/** False when the browser would not let anything be stored: the data then lasts only while the page is open. */
export function keepsData(): boolean {
  return kept;
}

export interface Saved {
  database: Uint8Array | null;
  /** By name: "<person>/<file>". */
  files: Map<string, Uint8Array>;
}

/** Everything saved on this device. Small enough to hold in memory: one person's data. */
export async function readEverything(): Promise<Saved> {
  const saved: Saved = { database: null, files: new Map() };
  const db = await open();
  if (!db) return saved;
  await new Promise<void>((resolve) => {
    try {
      const cursor = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
      cursor.onsuccess = () => {
        const at = cursor.result;
        if (!at) return resolve();
        const key = String(at.key);
        const value: unknown = at.value;
        if (value instanceof Uint8Array) {
          if (key === DATABASE_KEY) saved.database = value;
          else if (key.startsWith(FILE_PREFIX)) saved.files.set(key.slice(FILE_PREFIX.length), value);
        }
        at.continue();
      };
      cursor.onerror = () => {
        kept = false;
        resolve();
      };
    } catch {
      kept = false;
      resolve();
    }
  });
  return saved;
}

function change(run: (store: IDBObjectStore) => void): Promise<void> {
  return open().then(
    (db) =>
      new Promise<void>((resolve) => {
        if (!db) return resolve();
        try {
          const tx = db.transaction(STORE, 'readwrite');
          tx.oncomplete = () => resolve();
          tx.onabort = () => {
            // Usually the device is out of room. The app keeps working from memory.
            kept = false;
            console.warn('[jung] não foi possível guardar neste dispositivo:', tx.error?.message ?? 'erro desconhecido');
            resolve();
          };
          run(tx.objectStore(STORE));
        } catch {
          kept = false;
          resolve();
        }
      }),
  );
}

export function write(key: string, bytes: Uint8Array): Promise<void> {
  return change((store) => store.put(bytes, key));
}

export function erase(key: string): Promise<void> {
  return change((store) => store.delete(key));
}
