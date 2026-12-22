// The build that runs in a browser, from the first request to "delete everything": the
// real server code, answered by the stand-ins in this folder (database, files, settings).
// Run from Node, so what only a page has is absent: nothing can be saved (the app must
// say so) and pictures cannot be drawn (checked by hand in a browser).
//
// In this test run "node:fs" is itself a stand-in (see vite.browser.config.ts), so the real
// one is asked for by its older name.
import { readFileSync } from 'fs';
import initSqlJs from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ChatStreamEvent, MappingState, MeResponse, RitualTodayResponse, ShadowsResponse, WorkItem } from '../shared/types';
import type { Handle } from './server';

const wasmBinary = readFileSync('node_modules/sql.js/dist/sql-wasm.wasm');
let handle: Handle;

beforeAll(async () => {
  const { start } = await import('./server');
  handle = await start({ wasmBinary });
  // One place stands for the list that a page would fetch (browser/cities.ts).
  const { unpackCities } = await import('../server/geo');
  unpackCities({ zones: ['Europe/Lisbon'], rows: [[2267057, 'Lisboa', 'PT', '14', 38.717, -9.133, 517802, 0, '\nlisboa\nlisbon\n', '', 0]] });
});

function call(method: string, path: string, body?: unknown, host = 'localhost'): Promise<Response> {
  const form = body instanceof FormData;
  return handle(
    new Request(`http://${host}/api${path}`, {
      method,
      headers: body !== undefined && !form ? { 'Content-Type': 'application/json' } : undefined,
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    }),
  );
}

async function json<T>(method: string, path: string, body?: unknown, status = 200): Promise<T> {
  const res = await call(method, path, body);
  const text = await res.text();
  expect(res.status, `${method} ${path}: ${text.slice(0, 200)}`).toBe(status);
  return JSON.parse(text) as T;
}

async function until<T>(get: () => Promise<T>, done: (value: T) => boolean, what: string): Promise<T> {
  for (let i = 0; i < 200; i++) {
    const value = await get();
    if (done(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`esperei demasiado por: ${what}`);
}

const ANSWERS = [
  'Fico em silêncio e depois expludo quando já ninguém espera, sobretudo com o meu pai.',
  'Irrita-me profundamente gente arrogante que fala por cima dos outros nas reuniões.',
  'Tenho vergonha de pedir ajuda, prefiro fazer tudo por minha conta mesmo quando não aguento.',
  'Sinto inveja quando alguém próximo tem sucesso e disfarço com elogios exagerados.',
  'Evito conflitos em casa e digo que sim a tudo para ninguém se zangar comigo.',
  'Controlo tudo no trabalho porque acho que os outros vão falhar e eu pago a conta.',
  'Quando não me respondem às mensagens entro em ansiedade e imagino que me vão deixar.',
  'Critico muito a preguiça dos outros, mas adio as minhas próprias decisões há anos.',
];

describe('Jung running without a server', () => {
  let shadows: ShadowsResponse;
  let voiceNote = '';

  it('opens straight in, as one person, and says plainly what this build is', async () => {
    const me = await json<MeResponse>('GET', '/me');
    expect(me.user.stage).toBe('identidade');
    expect(me.capabilities).toEqual({
      ai: 'demo',
      voice: false,
      transcription: false,
      aiImages: false,
      push: false,
      billingTest: true,
      paidOnHold: true,
      noLogin: true,
      inBrowser: true,
      // Node has nowhere to keep the data, and the app has to admit it.
      volatile: true,
    });
    // The same person every time.
    expect((await json<MeResponse>('GET', '/me')).user.id).toBe(me.user.id);
  });

  it('only answers requests made by its own page', async () => {
    expect((await call('GET', '/me', undefined, 'outro-sitio.example')).status).toBe(401);
    expect((await call('GET', '/nada')).status).toBe(404);
  });

  it('takes a person from their name to exactly five named shadows, with a birth chart', async () => {
    const named = await json<MeResponse>('PATCH', '/me', { name: 'Alex', gender: 'homem', attractedTo: 'mulheres', tz: 'Europe/Lisbon' });
    expect(named.user.stage).toBe('nascimento');

    const [lisboa] = await json<{ label: string; lat: number; lon: number; tz: string }[]>('GET', `/geo/cities?q=${encodeURIComponent('lisb')}`);
    expect(lisboa).toMatchObject({ label: 'Lisboa, Portugal', tz: 'Europe/Lisbon' });
    const born = await json<{ birth: { tz: string }; chart: { asc: number | null; timeKnown: boolean } | null }>('PUT', '/birth', {
      year: 1990,
      month: 5,
      day: 12,
      hour: 14,
      minute: 30,
      placeLabel: lisboa.label,
      lat: lisboa.lat,
      lon: lisboa.lon,
    });
    expect(born.birth.tz).toBe('Europe/Lisbon');
    expect(born.chart?.timeKnown).toBe(true);
    expect(born.chart?.asc).toBeTypeOf('number');
    await json('POST', '/birth/continue');

    let state = await json<MappingState>('GET', '/mapping');
    expect(state.total).toBe(20);
    while (state.next) {
      state = await json<MappingState>('POST', '/mapping/answer', { n: state.next.n, answer: ANSWERS[(state.next.n - 1) % ANSWERS.length] });
    }
    expect(state.answered).toHaveLength(20);

    shadows = await json<ShadowsResponse>('POST', '/mapping/profile');
    expect(shadows.current).toHaveLength(5);
    expect(new Set(shadows.current.map((s) => s.name)).size).toBe(5);
    expect(shadows.mode).toBe('demo');
    expect((await json<MeResponse>('POST', '/me/ready')).user.stage).toBe('pronto');
  }, 60_000);

  it('prepares the ritual of the day when it is asked for, to be drawn by the app itself', async () => {
    const today = await until(
      () => json<RitualTodayResponse>('GET', '/ritual/today'),
      (r) => r.status !== 'a_preparar',
      'o ritual de hoje',
    );
    expect(today.status).toBe('pronto');
    const ritual = today.ritual!;
    expect(ritual.quote.author).toMatch(/Jung/);
    expect(ritual.shadows).toHaveLength(5);
    expect(ritual.focus.length).toBeGreaterThan(10);
    expect(ritual.mode).toBe('demo');
    // No picture file and no recorded voice: the app draws the image from these numbers and the device reads the text.
    expect(ritual.imageKind).toBe('simbolica');
    expect(ritual.imageUrl).toBe('');
    expect(ritual.audioUrl).toBeNull();
    expect(ritual.art?.photo).toBe(false);
    expect(ritual.art?.marks).toHaveLength(5);
    expect(ritual.art?.sky.map((b) => b.id)).toEqual(expect.arrayContaining(['sun', 'moon', 'saturn']));
    expect((await json<RitualTodayResponse>('GET', '/ritual/today')).ritual?.id).toBe(ritual.id);
    await json('POST', `/ritual/${ritual.id}/opened`);
  }, 30_000);

  it('answers in the conversation as it is written, ending in one piece of work', async () => {
    const res = await call('POST', '/chat/messages', { text: 'Disseram-me que nunca oiço e saí da sala a bater com a porta.', context: 'gatilho', attachmentIds: [] });
    expect(res.status).toBe(200);
    const events = (await res.text())
      .split('\n\n')
      .map((block) =>
        block
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim())
          .join(''),
      )
      .filter(Boolean)
      .map((d) => JSON.parse(d) as ChatStreamEvent);
    expect(events[0].type).toBe('user');
    expect(events.some((e) => e.type === 'delta')).toBe(true);
    const done = events[events.length - 1];
    expect(done.type).toBe('done');
    if (done.type !== 'done') return;
    expect(done.message.work?.text.length).toBeGreaterThan(15);
    const open = await json<WorkItem[]>('GET', '/work');
    expect(open.map((w) => w.id)).toContain(done.message.work!.id);
  }, 30_000);

  it('keeps a voice note on the device and refuses a file that is too large', async () => {
    const form = new FormData();
    form.append('kind', 'audio');
    form.append('seconds', '4');
    form.append('file', new File([new Uint8Array(4000).fill(7)], 'nota.webm', { type: 'audio/webm' }));
    const kept = await json<{ id: string; kind: string; url: string; transcript: string | null }>('POST', '/uploads', form, 201);
    expect(kept.kind).toBe('audio');
    expect(kept.transcript).toBeNull();
    // An address that only this page can open, with exactly the bytes that were sent.
    expect(kept.url).toMatch(/^blob:/);
    voiceNote = kept.url;
    expect(new Uint8Array(await (await fetch(kept.url)).arrayBuffer())).toEqual(new Uint8Array(4000).fill(7));

    const huge = new FormData();
    huge.append('kind', 'audio');
    huge.append('file', new File([new Uint8Array(17 * 1024 * 1024)], 'longa.webm', { type: 'audio/webm' }));
    const refused = await call('POST', '/uploads', huge);
    expect(refused.status).toBe(413);
    expect(((await refused.json()) as { error: string }).error).toMatch(/16 MB/);
  });

  it('lets a shadow be integrated and offers another for the free place', async () => {
    const first = shadows.current[0];
    await json<ShadowsResponse>('PATCH', `/shadows/${first.id}`, { status: 'em_resolucao', note: 'Já a apanho a meio.' });
    const integrated = await json<ShadowsResponse>('PATCH', `/shadows/${first.id}`, { status: 'integrada' });
    expect(integrated.current).toHaveLength(4);
    expect(integrated.integrated.map((s) => s.id)).toEqual([first.id]);
    const offered = await until(
      () => json<ShadowsResponse>('GET', '/shadows'),
      (s) => s.candidates.length > 0,
      'uma sombra candidata',
    );
    const accepted = await json<ShadowsResponse>('POST', `/shadows/${offered.candidates[0].id}/accept`);
    expect(accepted.current).toHaveLength(5);
  }, 30_000);

  it('keeps a dream journal and records a lesson read', async () => {
    const entry = await json<{ id: string; reflection: string }>('POST', '/journal', { kind: 'sonho', title: '', fields: { sonho: 'Estava numa casa antiga com uma porta que não abria.', emocao: 'Medo' } }, 201);
    expect(entry.reflection.length).toBeGreaterThan(20);
    expect(await json<unknown[]>('GET', '/journal?kind=sonho')).toHaveLength(1);
    const { LESSONS } = await import('../shared/content/lessons');
    expect((await json<{ completed: string[] }>('POST', `/lessons/${LESSONS[0].id}/done`)).completed).toEqual([LESSONS[0].id]);
  });

  it('hands out a database file that holds all of it, and stays whole afterwards', async () => {
    const { exportDatabase } = await import('./shims/better-sqlite3');
    const bytes = exportDatabase() as Uint8Array;
    const SQL = await initSqlJs({ wasmBinary });
    const copy = new SQL.Database(bytes);
    const count = (table: string) => copy.exec(`SELECT count(*) FROM ${table}`)[0].values[0][0];
    expect(count('users')).toBe(1);
    expect(count('mapping_answers')).toBe(20);
    expect(count('shadows')).toBeGreaterThanOrEqual(6);
    expect(count('messages')).toBe(2);
    expect(count('rituals')).toBe(1);
    copy.close();
    // The app goes on working on its own copy.
    expect((await json<MeResponse>('GET', '/me')).user.name).toBe('Alex');
  });

  it('gives the person all their data, then deletes all of it and starts again', async () => {
    const res = await call('GET', '/me/export');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Disposition')).toMatch(/attachment; filename="jung-os-meus-dados-\d{4}-\d{2}-\d{2}\.json"/);
    const dump = (await res.json()) as Record<string, unknown[]>;
    expect(dump.mapeamento).toHaveLength(20);
    expect(dump.conversa.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(dump)).not.toContain('password_hash');

    const before = (await json<MeResponse>('GET', '/me')).user.id;
    await json('POST', '/me/delete', {});
    const after = await json<MeResponse>('GET', '/me');
    expect(after.user.id).not.toBe(before);
    expect(after.user.stage).toBe('identidade');
    expect(after.user.name).toBe('');
    // The voice note went with the rest.
    await expect(fetch(voiceNote)).rejects.toThrow();
  });
});
