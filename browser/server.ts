// The app's server, started inside the page. The same code that runs on a computer
// (server/) answers here, with its database and the person's files kept on this device.
// Nothing is sent anywhere.
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { prepareFiles } from './files';
import { exportDatabase, prepareDatabase } from './shims/better-sqlite3';
import { DATABASE_KEY, readEverything, write } from './store';

export type Handle = (request: Request) => Promise<Response>;

export interface StartOptions {
  /** sql.js's WebAssembly file itself, for places that cannot fetch it (the automated tests). */
  wasmBinary?: Uint8Array;
}

// ---------- one open copy at a time ----------

/**
 * Each open page holds the whole database in memory and saves all of it. Two pages would
 * overwrite each other's work, so only one may run the app; the others say so.
 */
function onlyCopyOpen(): Promise<boolean> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    locks
      .request('jung-dados', { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        // Held for as long as this page lives.
        return lock ? new Promise<never>(() => undefined) : undefined;
      })
      .catch(() => resolve(true));
  });
}

// ---------- saving ----------

let timer: ReturnType<typeof setTimeout> | undefined;
let firstChange = 0;
let askedToKeep = false;

function save(): void {
  clearTimeout(timer);
  timer = undefined;
  firstChange = 0;
  const bytes = exportDatabase();
  if (bytes) void write(DATABASE_KEY, bytes);
}

/** Saves shortly after the last change, and never more than two seconds after the first. */
function changed(): void {
  const now = Date.now();
  firstChange ||= now;
  clearTimeout(timer);
  timer = setTimeout(save, Math.max(0, Math.min(400, firstChange + 2000 - now)));
  if (!askedToKeep) {
    askedToKeep = true;
    // Asks the browser not to clear this site's data when the device runs short of room.
    try {
      void navigator.storage?.persist?.().catch(() => false);
    } catch {
      /* the request is a courtesy; the app works without it */
    }
  }
}

function saveWhenLeaving(): void {
  if (typeof document === 'undefined') return;
  const now = () => {
    if (timer !== undefined) save();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') now();
  });
  window.addEventListener('pagehide', now);
}

// ---------- start ----------

export async function start(options: StartOptions = {}): Promise<Handle> {
  if (!(await onlyCopyOpen())) throw Object.assign(new Error('a app já está aberta noutro separador'), { code: 'aberta' });

  const saved = await readEverything();
  prepareFiles(saved.files);
  const readable = await prepareDatabase({ wasmUrl, wasmBinary: options.wasmBinary, bytes: saved.database, onChange: changed });
  if (!readable && saved.database) {
    // Never thrown away: set aside under another name, where it can still be recovered by hand.
    console.warn('[jung] os dados guardados neste navegador não puderam ser lidos; a app recomeça e a cópia antiga fica guardada à parte.');
    await write(`${DATABASE_KEY}-ilegivel`, saved.database);
  }

  // Loaded only now: the server code opens its database as it loads.
  const [{ migrate }, { initAi }, { createApp }] = await Promise.all([import('../server/db'), import('../server/ai'), import('../server/app')]);
  migrate();
  await initAi();
  const app = createApp();
  saveWhenLeaving();
  return async (request) => app.fetch(request);
}
