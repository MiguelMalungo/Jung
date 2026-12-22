// Jung service worker: shows the morning notification, opens the app from it, and puts a
// plain page on screen when there is no connection.
//
// On the app's own server it keeps nothing but that plain page: conversations stay on the
// server. Where the app runs without a server (registered as "sw.js?local=1") it also keeps
// the app's own files, so that the app opens with no connection. The person's data is never
// in its care: there, that lives in the page's own storage.

const OFFLINE = 'jung-offline-v1';
const APP = 'jung-app-v1';
const LOCAL = new URL(self.location.href).searchParams.has('local');

// Everything is addressed from the folder the app is served under: "/" or "/<repository>/".
const scope = self.registration.scope;
const at = (path) => new URL(path, scope).href;
const OFFLINE_PAGE = at('offline.html');
const ASSETS = at('assets/');
/** How many of the app's files are kept: enough for a few versions, so old ones do not pile up. */
const KEPT_FILES = 90;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const offline = await caches.open(OFFLINE);
      await offline.add(new Request(OFFLINE_PAGE, { cache: 'reload' })).catch(() => undefined);
      if (LOCAL) {
        const app = await caches.open(APP);
        await app.add(new Request(scope, { cache: 'reload' })).catch(() => undefined);
      }
    })(),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

/** A screen of the app (not a file): its address has no extension. */
function isScreen(address) {
  return !/\.[a-z0-9]+$/i.test(new URL(address).pathname);
}

async function openPage(request) {
  try {
    // Always asks whether the page changed. A static host lets a copy be reused for some minutes, and
    // somebody coming back within them would still be shown the version before the latest one.
    const response = await fetch(new Request(request, { cache: 'no-cache' }));
    if (LOCAL && response.ok && isScreen(request.url)) {
      // The newest copy of the app's page, for the day there is no connection.
      const copy = response.clone();
      caches
        .open(APP)
        .then((cache) => cache.put(scope, copy))
        .catch(() => undefined);
    }
    return response;
  } catch {
    const page = (LOCAL && isScreen(request.url) && (await caches.match(scope))) || (await caches.match(OFFLINE_PAGE));
    return page ?? new Response('Sem ligação.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function keep(cache, request, response) {
  await cache.put(request, response);
  const kept = await cache.keys();
  for (const old of kept.slice(0, Math.max(0, kept.length - KEPT_FILES))) await cache.delete(old);
}

/** Files under assets/ never change (their names carry a fingerprint): a kept copy is always right. */
async function keptFirst(request) {
  const cache = await caches.open(APP);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) await keep(cache, request, response.clone()).catch(() => undefined);
  return response;
}

/** The app's other files (icons, the manifest): fresh when there is a connection, the kept copy when there is none. */
async function freshFirst(request) {
  const cache = await caches.open(APP);
  try {
    const response = await fetch(request);
    if (response.ok) await keep(cache, request, response.clone()).catch(() => undefined);
    return response;
  } catch (failure) {
    const kept = await cache.match(request);
    if (kept) return kept;
    throw failure;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    event.respondWith(openPage(request));
    return;
  }
  if (!LOCAL || !request.url.startsWith(scope)) return;
  event.respondWith(request.url.startsWith(ASSETS) ? keptFirst(request) : freshFirst(request));
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === 'string' && data.title ? data.title : 'Jung';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === 'string' ? data.body : '',
      tag: typeof data.tag === 'string' ? data.tag : 'jung',
      icon: at('icons/icon-192.png'),
      badge: at('icons/badge.png'),
      lang: 'pt-PT',
      data: { url: typeof data.url === 'string' ? data.url : '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only ever opens a screen of this app, whatever the notification carried.
  let target = new URL(scope);
  try {
    // The notification names a screen as the app does ("/sombras"), from the folder the app is served under.
    const wanted = new URL(String(event.notification.data?.url ?? '').replace(/^\/+/, ''), scope);
    if (wanted.href.startsWith(scope)) target = wanted;
  } catch {
    /* keep the home screen */
  }
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) await client.navigate(target.href).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
