// The HTTP application: the API under /api, each person's files under /media,
// and (in production) the built web app.
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { AiError } from './ai';
import { type AppEnv, sameOrigin, sessionUser } from './auth';
import { env } from './env';
import { account } from './routes/account';
import { astro } from './routes/astro';
import { chat } from './routes/chat';
import { couple } from './routes/couple';
import { extras } from './routes/extras';
import { mapping } from './routes/mapping';
import { work } from './routes/work';
import { tick } from './scheduler';
import { filePath, mimeOf } from './storage';
import { HttpError } from './util';

const AI_STATUS: Record<AiError['code'], number> = {
  recusa: 422,
  formato: 502,
  credenciais: 503,
  creditos: 503,
  limite: 429,
  indisponivel: 503,
};

function slice(buf: Buffer, start: number, end: number): ArrayBuffer {
  return buf.buffer.slice(buf.byteOffset + start, buf.byteOffset + end) as ArrayBuffer;
}

export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use(
    '*',
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        mediaSrc: ["'self'", 'blob:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        workerSrc: ["'self'"],
        manifestSrc: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
      referrerPolicy: 'same-origin',
      permissionsPolicy: { microphone: ['self'], camera: [], geolocation: [] },
    }),
  );

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message, code: err.code }, err.status as 400);
    if (err instanceof AiError) return c.json({ error: err.message, code: err.code }, AI_STATUS[err.code] as 503);
    console.error('[erro]', err);
    return c.json({ error: 'Algo correu mal do nosso lado. Tenta de novo.' }, 500);
  });

  // ---------- API ----------
  const api = new Hono<AppEnv>();
  api.use('*', sameOrigin);
  api.use('*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });
  api.get('/health', (c) => c.json({ ok: true }));

  // For hosts that put the app to sleep: an outside timer can call this once a minute.
  api.post('/cron/tick', async (c) => {
    if (!env.cronSecret || c.req.header('authorization') !== `Bearer ${env.cronSecret}`) return c.json({ error: 'Não autorizado.' }, 401);
    return c.json(await tick());
  });

  api.route('/', account);
  api.route('/', astro);
  api.route('/', mapping);
  api.route('/', chat);
  api.route('/', work);
  api.route('/', couple);
  api.route('/', extras);
  api.all('*', (c) => c.json({ error: 'Não encontrado.' }, 404));
  app.route('/api', api);

  // ---------- files that belong to one person ----------
  // Served only to their owner. Byte ranges are honoured because iPhones need them to play audio.
  app.get('/media/:userId/:file', (c) => {
    const user = sessionUser(c);
    const { userId, file } = c.req.param();
    const p = user && user.id === userId ? filePath(userId, file) : null;
    if (!p) return c.json({ error: 'Não encontrado.' }, 404);
    const buf = fs.readFileSync(p);
    const headers: Record<string, string> = {
      'Content-Type': mimeOf(file),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    };
    const range = /^bytes=(\d*)-(\d*)$/.exec(c.req.header('range') ?? '');
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : Math.max(0, buf.length - Number(range[2]));
      let end = range[1] && range[2] ? Number(range[2]) : buf.length - 1;
      end = Math.min(end, buf.length - 1);
      if (start > end || start >= buf.length) {
        return c.body(null, 416, { 'Content-Range': `bytes */${buf.length}` });
      }
      start = Math.max(0, start);
      return c.body(slice(buf, start, end + 1), 206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${buf.length}`, 'Content-Length': String(end - start + 1) });
    }
    return c.body(slice(buf, 0, buf.length), 200, { ...headers, 'Content-Length': String(buf.length) });
  });

  // ---------- the built web app (production) ----------
  if (env.isProd && fs.existsSync(path.join(env.distDir, 'index.html'))) {
    const TYPES: Record<string, string> = {
      html: 'text/html; charset=utf-8',
      js: 'text/javascript; charset=utf-8',
      css: 'text/css; charset=utf-8',
      json: 'application/json; charset=utf-8',
      webmanifest: 'application/manifest+json; charset=utf-8',
      svg: 'image/svg+xml',
      png: 'image/png',
      jpg: 'image/jpeg',
      ico: 'image/x-icon',
      woff2: 'font/woff2',
      txt: 'text/plain; charset=utf-8',
    };
    app.get('*', (c) => {
      const requested = decodeURIComponent(new URL(c.req.url).pathname);
      let file = path.join(env.distDir, requested);
      const inside = file.startsWith(env.distDir + path.sep);
      const isFile = inside && fs.existsSync(file) && fs.statSync(file).isFile();
      // Any address that is not a file is a screen of the app: the app itself routes it.
      if (!isFile) file = path.join(env.distDir, 'index.html');
      const ext = file.split('.').pop() ?? '';
      const immutable = requested.startsWith('/assets/');
      const buf = fs.readFileSync(file);
      return c.body(slice(buf, 0, buf.length), 200, {
        'Content-Type': TYPES[ext] ?? 'application/octet-stream',
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
    });
  }

  return app;
}
