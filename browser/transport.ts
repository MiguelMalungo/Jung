// How the app reaches its server when there is none (in place of src/transport.ts): the
// server code runs in this page (browser/server.ts) and a request never leaves the device.
import { ApiFailure } from '../src/failure';
import type { Handle } from './server';

/** The server code runs in this page and nothing leaves the device. */
export const inBrowser: boolean = true;

let starting: Promise<Handle> | null = null;
let hinted = false;

/**
 * The server code arrives in several files, and each is only asked for when the one before
 * it has run. The page lists them (vite.browser.config.ts), so they can all be asked for at
 * once: the code then finds each one already here.
 */
function hintStartFiles(): void {
  if (hinted || typeof document === 'undefined') return;
  hinted = true;
  const files = document.querySelector<HTMLMetaElement>('meta[name="jung-arranque"]')?.content.split(' ').filter(Boolean) ?? [];
  for (const file of files) {
    const link = document.createElement('link');
    if (file.endsWith('.wasm')) {
      link.rel = 'preload';
      link.as = 'fetch';
      link.crossOrigin = 'anonymous';
    } else {
      link.rel = 'modulepreload';
    }
    link.href = import.meta.env.BASE_URL + file;
    document.head.append(link);
  }
}

function server(): Promise<Handle> {
  hintStartFiles();
  starting ??= import('./server')
    .then((m) => m.start())
    .catch((e: unknown) => {
      // The next request tries again, which is what "Tentar de novo" does.
      starting = null;
      throw e;
    });
  return starting;
}

function startFailure(e: unknown): ApiFailure {
  if ((e as { code?: string } | null)?.code === 'aberta') {
    return new ApiFailure(0, 'A Jung já está aberta noutro separador deste navegador. Continua por lá, ou fecha esse separador e tenta de novo.', 'aberta');
  }
  console.error('[jung] a app não arrancou:', e);
  return new ApiFailure(0, 'Não foi possível abrir a Jung neste navegador. Verifica a ligação e tenta de novo.', 'arranque');
}

/** The two requests that need the list of places: the search itself, and saving a birth place (for its time zone). */
function needsCities(path: string, method: string): boolean {
  return path.startsWith('/geo/cities') || (method === 'PUT' && path === '/birth');
}

/** Hands one request to the server code. `path` starts after "/api". */
export async function send(path: string, init: RequestInit = {}): Promise<Response> {
  let handle: Handle;
  try {
    handle = await server();
  } catch (e) {
    throw startFailure(e);
  }
  if (needsCities(path, (init.method ?? 'GET').toUpperCase())) {
    try {
      await (await import('./cities')).loadCities();
    } catch {
      return Response.json({ error: 'Não foi possível carregar a lista de locais. Verifica a ligação e tenta de novo.', code: 'rede' }, { status: 503 });
    }
  }
  // The address is only a name by which the server code recognises "this computer".
  return handle(new Request(`http://localhost/api${path}`, init));
}
