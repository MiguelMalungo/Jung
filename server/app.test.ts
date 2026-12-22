// The whole product, end to end, through the real HTTP application: two people sign
// up, answer the twenty questions, get their five shadows, their morning ritual, talk,
// evolve a shadow and use Couple Mode. Runs in demonstration mode (no AI calls, no
// network) against a throwaway database.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  BillingState,
  BirthResponse,
  ChatStreamEvent,
  CityHit,
  CoupleState,
  JournalEntry,
  MappingState,
  MeResponse,
  RitualTodayResponse,
  ShadowsResponse,
  WorkItem,
} from '../shared/types';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jung-teste-'));
process.env.JUNG_DATA_DIR = dataDir;
process.env.JUNG_AI = 'demo';
process.env.JUNG_VOICE = 'off';
process.env.JUNG_IMAGES = 'simbolica';
process.env.NODE_ENV = 'test';
// This run is about accounts: the login is on, whatever the machine's own settings say.
process.env.JUNG_LOGIN = 'on';

type App = Hono<any>;
let app: App;
let closeDb: () => void;

beforeAll(async () => {
  const { migrate, db } = await import('./db');
  const { initPush } = await import('./push');
  const { createApp } = await import('./app');
  migrate();
  initPush();
  app = createApp() as unknown as App;
  closeDb = () => db.close();
});

afterAll(() => {
  closeDb?.();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

class Person {
  cookie = '';

  async call(method: string, url: string, body?: unknown, extra: Record<string, string> = {}): Promise<Response> {
    const headers: Record<string, string> = { ...extra };
    if (this.cookie) headers.cookie = this.cookie;
    let payload: string | undefined;
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await app.request(url, { method, headers, body: payload });
    const set = res.headers.get('set-cookie');
    const m = set ? /jung_session=([^;]*)/.exec(set) : null;
    if (m) this.cookie = m[1] ? `jung_session=${m[1]}` : '';
    return res;
  }

  async json<T>(method: string, url: string, body?: unknown, expected = 200): Promise<T> {
    const res = await this.call(method, url, body);
    const text = await res.text();
    expect(res.status, `${method} ${url} → ${text.slice(0, 300)}`).toBe(expected);
    return JSON.parse(text) as T;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function until<T>(read: () => Promise<T>, done: (v: T) => boolean, what: string): Promise<T> {
  for (let i = 0; i < 150; i++) {
    const v = await read();
    if (done(v)) return v;
    await sleep(100);
  }
  throw new Error(`esperei demasiado por: ${what}`);
}

const ANSWERS = [
  'Fico calado e depois explodo quando já ninguém espera, sobretudo com o meu pai.',
  'Irrita-me profundamente gente arrogante que fala por cima dos outros nas reuniões.',
  'Tenho vergonha de pedir ajuda, prefiro fazer tudo sozinho mesmo quando não aguento.',
  'Sinto inveja quando um amigo tem sucesso e eu disfarço com elogios exagerados.',
  'Evito conflitos em casa e digo que sim a tudo para ninguém ficar zangado comigo.',
  'Controlo tudo no trabalho porque acho que os outros vão falhar e eu pago a conta.',
  'Quando ela não responde às mensagens fico ansioso e imagino que me vai deixar.',
  'Critico muito a preguiça dos outros, mas adio as minhas próprias decisões há anos.',
];

/** Takes a new account through the whole first-run flow, up to the five shadows. */
async function onboard(p: Person, email: string, name: string): Promise<ShadowsResponse> {
  const signup = await p.json<MeResponse>('POST', '/api/auth/signup', { email, password: 'uma-senha-de-teste', adult: true, consent: true, tz: 'Europe/Lisbon' }, 201);
  expect(signup.user.stage).toBe('identidade');
  expect(signup.capabilities.ai).toBe('demo');

  const named = await p.json<MeResponse>('PATCH', '/api/me', { name, gender: 'homem', attractedTo: 'mulheres' });
  expect(named.user.stage).toBe('nascimento');

  await p.json('POST', '/api/birth/continue');
  let state = await p.json<MappingState>('GET', '/api/mapping');
  expect(state.total).toBe(20);
  expect(state.next?.n).toBe(1);

  for (let n = 1; n <= 20; n++) {
    expect(state.next?.n).toBe(n);
    expect(state.next?.question.length).toBeGreaterThan(20);
    state = await p.json<MappingState>('POST', '/api/mapping/answer', { n, answer: ANSWERS[(n - 1) % ANSWERS.length] });
  }
  expect(state.answered).toHaveLength(20);
  expect(state.next).toBeNull();
  expect(state.profileReady).toBe(true);

  const profile = await p.json<ShadowsResponse>('POST', '/api/mapping/profile');
  const ready = await p.json<MeResponse>('POST', '/api/me/ready');
  expect(ready.user.stage).toBe('pronto');
  return profile;
}

describe('Jung, from the first screen to Couple Mode', () => {
  const ana = new Person();
  const rui = new Person();
  let anaShadows: ShadowsResponse;

  it('answers the health check and refuses anything without a session', async () => {
    expect((await app.request('/api/health')).status).toBe(200);
    expect((await app.request('/api/me')).status).toBe(401);
    expect((await app.request('/api/shadows')).status).toBe(401);
    // An address that does not exist says nothing to someone without a session.
    expect((await app.request('/api/nada')).status).toBe(401);
  });

  it('only creates accounts for adults who accept how their data is used', async () => {
    const p = new Person();
    const base = { email: 'menor@example.com', password: 'uma-senha-de-teste', consent: true, adult: true };
    expect((await p.call('POST', '/api/auth/signup', { ...base, adult: false })).status).toBe(400);
    expect((await p.call('POST', '/api/auth/signup', { ...base, consent: false })).status).toBe(400);
    expect((await p.call('POST', '/api/auth/signup', { ...base, password: 'curta' })).status).toBe(400);
    expect((await p.call('POST', '/api/auth/signup', { ...base, email: 'isto-nao-e-email' })).status).toBe(400);
    expect(p.cookie).toBe('');
  });

  it('refuses requests that change something when they come from another site', async () => {
    const p = new Person();
    const res = await p.call('POST', '/api/auth/login', { email: 'a@example.com', password: 'x' }, { origin: 'https://outro-site.example', host: 'jung.example' });
    expect(res.status).toBe(403);
  });

  it('asks whether the person is a man or a woman, and takes no other answer', async () => {
    const p = new Person();
    // From an address of its own, so as not to use up the sign-ups the other people here need.
    const signup = await p.call('POST', '/api/auth/signup', { email: 'resposta@example.com', password: 'uma-senha-de-teste', adult: true, consent: true }, { 'x-forwarded-for': '192.0.2.7' });
    expect(signup.status).toBe(201);
    for (const gender of ['nao_binario', 'nd', 'outro', '']) {
      expect((await p.call('PATCH', '/api/me', { name: 'Resposta', gender, attractedTo: 'mulheres' })).status, gender || 'vazio').toBe(400);
    }
    // Without that answer nobody moves on.
    const waiting = await p.json<MeResponse>('PATCH', '/api/me', { name: 'Resposta', attractedTo: 'mulheres' });
    expect(waiting.user).toMatchObject({ gender: null, stage: 'identidade' });
    const answered = await p.json<MeResponse>('PATCH', '/api/me', { gender: 'mulher' });
    expect(answered.user).toMatchObject({ gender: 'mulher', stage: 'nascimento' });
  });

  it('takes a person from sign-up to exactly five named shadows', async () => {
    anaShadows = await onboard(ana, 'ana@example.com', 'Ana Teste');
    expect(anaShadows.current).toHaveLength(5);
    expect(anaShadows.candidates).toHaveLength(0);
    expect(new Set(anaShadows.current.map((s) => s.name)).size).toBe(5);
    for (const s of anaShadows.current) {
      expect(s.name.length).toBeGreaterThan(2);
      expect(s.description.length).toBeGreaterThan(10);
      expect(s.status).toBe('ativa');
    }
    expect(anaShadows.mode).toBe('demo');
  }, 60_000);

  it('will not build a profile from too few real answers', async () => {
    const p = new Person();
    await p.json('POST', '/api/auth/signup', { email: 'pressa@example.com', password: 'uma-senha-de-teste', adult: true, consent: true }, 201);
    await p.json('PATCH', '/api/me', { name: 'Pressa', gender: 'mulher', attractedTo: 'todos' });
    await p.json('POST', '/api/birth/continue');
    await p.json('GET', '/api/mapping');
    for (let n = 1; n <= 20; n++) await p.json('POST', '/api/mapping/answer', { n, answer: '' });
    const res = await p.call('POST', '/api/mapping/profile');
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('poucas_respostas');
    // Starting again is always possible.
    await p.json('POST', '/api/mapping/restart');
    expect((await p.json<MappingState>('GET', '/api/mapping')).next?.n).toBe(1);
  }, 30_000);

  it('finds a birthplace, computes the chart and refuses a birth date under 18', async () => {
    const hits = await ana.json<CityHit[]>('GET', `/api/geo/cities?q=${encodeURIComponent('Lisboa')}`);
    expect(hits.length).toBeGreaterThan(0);
    const lisboa = hits[0];
    expect(lisboa.countryName).toMatch(/Portugal/i);
    expect(lisboa.tz).toBe('Europe/Lisbon');

    const born = await ana.json<BirthResponse>('PUT', '/api/birth', { year: 1990, month: 5, day: 12, hour: 14, minute: 30, placeLabel: lisboa.label, lat: lisboa.lat, lon: lisboa.lon });
    expect(born.birth?.tz).toBe('Europe/Lisbon');
    expect(born.chart).not.toBeNull();
    // 12 May: the Sun is in Taurus, whatever the hour.
    expect(born.chart!.sunSign).toBe(1);
    expect(born.chart!.bodies.find((b) => b.id === 'sun')?.sign).toBe(1);
    expect(born.chart!.timeKnown).toBe(true);
    expect(born.chart!.asc).not.toBeNull();
    expect(born.chart!.cusps).toHaveLength(12);

    // Without a birth time there is a chart, but no ascendant is invented.
    const noTime = await ana.json<BirthResponse>('PUT', '/api/birth', { year: 1990, month: 5, day: 12, hour: null, minute: null, placeLabel: lisboa.label, lat: lisboa.lat, lon: lisboa.lon });
    expect(noTime.chart!.timeKnown).toBe(false);
    expect(noTime.chart!.asc).toBeNull();
    expect(noTime.chart!.ascSign).toBeNull();

    const year = new Date().getFullYear() - 10;
    const child = await ana.call('PUT', '/api/birth', { year, month: 1, day: 1, hour: null, minute: null, placeLabel: lisboa.label, lat: lisboa.lat, lon: lisboa.lon });
    expect(child.status).toBe(403);
    const impossible = await ana.call('PUT', '/api/birth', { year: 1990, month: 2, day: 31, hour: null, minute: null, placeLabel: lisboa.label, lat: lisboa.lat, lon: lisboa.lon });
    expect(impossible.status).toBe(400);
  });

  it('prepares a morning ritual around an authentic quote, with all five shadows and an image', async () => {
    const { quoteById } = await import('../shared/content/quotes');
    const today = await until(
      () => ana.json<RitualTodayResponse>('GET', '/api/ritual/today'),
      (r) => r.status !== 'a_preparar',
      'o ritual de hoje',
    );
    expect(today.status).toBe('pronto');
    const ritual = today.ritual!;
    const source = quoteById(ritual.quote.id);
    expect(source, 'a frase vem da biblioteca verificada').not.toBeNull();
    expect(ritual.quote.text).toBe(source!.text);
    expect(ritual.quote.author).toMatch(/Jung/);
    expect(ritual.quote.source.length).toBeGreaterThan(5);
    expect(ritual.shadows.map((s) => s.name).sort()).toEqual(anaShadows.current.map((s) => s.name).sort());
    expect(ritual.focus.length).toBeGreaterThan(10);
    expect(ritual.themePhrase.length).toBeGreaterThan(5);
    // What the image is drawn from comes along, so the app can draw it live: five shadows under that day's sky.
    expect(ritual.imageKind).toBe('simbolica');
    expect(ritual.art?.marks).toHaveLength(5);
    expect(ritual.art?.sky.map((b) => b.id)).toEqual(expect.arrayContaining(['sun', 'moon', 'saturn']));
    expect(ritual.art?.photo).toBe(false);
    expect(ritual.voiceText).toContain(ritual.focus.replace(/\.$/, ''));
    expect(ritual.voiceText).toContain('Ana');

    // The image of the day is served to its owner, and to nobody else.
    const image = await ana.call('GET', ritual.imageUrl);
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/jpeg');
    expect((await image.arrayBuffer()).byteLength).toBeGreaterThan(5000);
    expect((await app.request(ritual.imageUrl)).status).toBe(404);
    const part = await ana.call('GET', ritual.imageUrl, undefined, { range: 'bytes=0-99' });
    expect(part.status).toBe(206);
    expect((await part.arrayBuffer()).byteLength).toBe(100);

    // Asking again gives the same ritual: one per person per day.
    const again = await ana.json<RitualTodayResponse>('GET', '/api/ritual/today');
    expect(again.ritual?.id).toBe(ritual.id);
    await ana.json('POST', `/api/ritual/${ritual.id}/opened`);
  }, 30_000);

  it('puts the photograph into the image of the day as soon as the person asks, and takes it out again', async () => {
    const sharp = (await import('sharp')).default;
    const face = await sharp({ create: { width: 600, height: 800, channels: 3, background: { r: 190, g: 150, b: 120 } } })
      .jpeg()
      .toBuffer();
    const form = new FormData();
    form.append('file', new File([new Uint8Array(face)], 'rosto.jpg', { type: 'image/jpeg' }));
    const sent = await app.request('/api/me/photo', { method: 'POST', headers: { cookie: ana.cookie }, body: form });
    expect(sent.status).toBe(200);
    const withPhoto = (await sent.json()) as MeResponse;
    expect(withPhoto.user.photoUrl).toMatch(/^\/media\//);
    expect(withPhoto.user.photoInImage).toBe(false);

    // Having a photograph changes nothing by itself: using it is a separate choice.
    const before = (await ana.json<RitualTodayResponse>('GET', '/api/ritual/today')).ritual!;
    expect(before.art?.photo).toBe(false);

    await ana.json<MeResponse>('PATCH', '/api/me', { photoInImage: true });
    const during = (await ana.json<RitualTodayResponse>('GET', '/api/ritual/today')).ritual!;
    expect(during.id).toBe(before.id);
    expect(during.art?.photo).toBe(true);
    expect(during.art?.marks).toEqual(before.art?.marks);
    expect(during.imageUrl).not.toBe(before.imageUrl);
    const picture = await ana.call('GET', during.imageUrl);
    expect(picture.status).toBe(200);
    expect(picture.headers.get('content-type')).toBe('image/jpeg');
    // The image it replaced is gone.
    expect((await ana.call('GET', before.imageUrl)).status).toBe(404);

    await ana.json<MeResponse>('DELETE', '/api/me/photo');
    const after = (await ana.json<RitualTodayResponse>('GET', '/api/ritual/today')).ritual!;
    expect(after.art?.photo).toBe(false);
    expect(after.imageUrl).not.toBe(during.imageUrl);
    expect((await ana.call('GET', after.imageUrl)).status).toBe(200);
    expect((await ana.call('GET', during.imageUrl)).status).toBe(404);
    expect((await ana.json<MeResponse>('GET', '/api/me')).user.photoUrl).toBeNull();
  }, 30_000);

  it('ends every reply in the conversation with one concrete piece of work', async () => {
    const res = await ana.call('POST', '/api/chat/messages', { text: 'Ela disse que eu nunca a oiço e eu saí da sala a bater com a porta.', context: 'gatilho' });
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
    expect(done.message.role).toBe('assistant');
    expect(done.message.text).not.toMatch(/---|TRABALHO|SOMBRA/);
    expect(done.message.work).not.toBeNull();
    expect(['percecao', 'pergunta', 'exercicio', 'decisao']).toContain(done.message.work!.kind);
    expect(done.message.work!.text.length).toBeGreaterThan(15);
    // What was streamed is the beginning of what was saved.
    const streamed = events.filter((e) => e.type === 'delta').map((e) => (e.type === 'delta' ? e.text : '')).join('');
    expect(done.message.text.startsWith(streamed.trim().slice(0, 40))).toBe(true);

    const open = await ana.json<WorkItem[]>('GET', '/api/work');
    expect(open.map((w) => w.id)).toContain(done.message.work!.id);
    const finished = await ana.json<WorkItem>('PATCH', `/api/work/${done.message.work!.id}`, { status: 'feito', response: 'Fiz e custou.' });
    expect(finished.status).toBe('feito');
    expect(finished.doneAt).not.toBeNull();

    const listed = await ana.json<{ messages: { role: string }[]; hasMore: boolean }>('GET', '/api/chat/messages');
    expect(listed.messages.map((m) => m.role)).toEqual(['user', 'assistant']);

    expect((await ana.call('POST', '/api/chat/messages', { text: '   ' })).status).toBe(400);
  }, 30_000);

  it('shows the help lines when a message carries signs of risk', async () => {
    const res = await ana.call('POST', '/api/chat/messages', { text: 'Às vezes só me apetece morrer.' });
    const text = await res.text();
    const last = text.trim().split('\n\n').pop() as string;
    const done = JSON.parse(last.replace(/^data:\s*/, '')) as ChatStreamEvent;
    expect(done.type).toBe('done');
    if (done.type === 'done') expect(done.message.crisis).toBe(true);
  }, 30_000);

  it('lets a shadow move to "em resolução" and "integrada", and offers a new one for the free place', async () => {
    const first = anaShadows.current[0];
    const resolving = await ana.json<ShadowsResponse>('PATCH', `/api/shadows/${first.id}`, { status: 'em_resolucao', note: 'Já a apanho a meio.' });
    expect(resolving.current.find((s) => s.id === first.id)?.status).toBe('em_resolucao');
    expect(resolving.current).toHaveLength(5);

    const integrated = await ana.json<ShadowsResponse>('PATCH', `/api/shadows/${first.id}`, { status: 'integrada' });
    expect(integrated.current).toHaveLength(4);
    expect(integrated.integrated.map((s) => s.id)).toEqual([first.id]);
    expect(integrated.events.some((e) => e.shadowId === first.id && e.kind === 'estado')).toBe(true);

    const withCandidate = await until(
      () => ana.json<ShadowsResponse>('GET', '/api/shadows'),
      (s) => s.candidates.length > 0,
      'uma sombra candidata',
    );
    const candidate = withCandidate.candidates[0];
    expect(withCandidate.current.map((s) => s.name)).not.toContain(candidate.name);

    const accepted = await ana.json<ShadowsResponse>('POST', `/api/shadows/${candidate.id}/accept`);
    expect(accepted.current).toHaveLength(5);
    expect(accepted.current.map((s) => s.id)).toContain(candidate.id);
    expect(accepted.candidates).toHaveLength(0);

    // Five in work: an integrated shadow cannot be reopened until a place is free.
    const reopen = await ana.call('PATCH', `/api/shadows/${first.id}`, { status: 'ativa' });
    expect(reopen.status).toBe(409);
    // And nobody can touch a shadow that is not theirs.
    const stranger = new Person();
    await stranger.json('POST', '/api/auth/signup', { email: 'estranho@example.com', password: 'uma-senha-de-teste', adult: true, consent: true }, 201);
    expect((await stranger.call('PATCH', `/api/shadows/${first.id}`, { status: 'ativa' })).status).toBe(404);
  }, 30_000);

  it('keeps a dream journal and files the work that comes out of it', async () => {
    const before = (await ana.json<WorkItem[]>('GET', '/api/work')).length;
    const entry = await ana.json<JournalEntry>('POST', '/api/journal', { kind: 'sonho', title: '', fields: { sonho: 'Estava numa casa antiga com uma porta que não abria.', emocao: 'Medo' } }, 201);
    expect(entry.title).toMatch(/casa antiga/);
    expect(entry.reflection.length).toBeGreaterThan(20);
    expect(entry.reflection).not.toMatch(/---/);
    expect((await ana.json<WorkItem[]>('GET', '/api/work')).length).toBe(before + 1);
    expect(await ana.json<JournalEntry[]>('GET', '/api/journal?kind=sonho')).toHaveLength(1);
    expect((await ana.call('POST', '/api/journal', { kind: 'imaginacao', title: '', fields: { partida: 'Uma imagem' } })).status).toBe(400);
    await ana.json('DELETE', `/api/journal/${entry.id}`);
    expect(await ana.json<JournalEntry[]>('GET', '/api/journal?kind=sonho')).toHaveLength(0);
  });

  it('records lessons read', async () => {
    const { LESSONS } = await import('../shared/content/lessons');
    const done = await ana.json<{ completed: string[] }>('POST', `/api/lessons/${LESSONS[0].id}/done`);
    expect(done.completed).toEqual([LESSONS[0].id]);
    expect((await ana.call('POST', '/api/lessons/nao-existe/done')).status).toBe(404);
    expect((await ana.call('GET', '/api/nada')).status).toBe(404);
  });

  it('runs Couple Mode: each person sees only their own side', async () => {
    await onboard(rui, 'rui@example.com', 'Rui Teste');

    // Locked until one of them subscribes (test mode: nobody is charged).
    expect((await ana.call('POST', '/api/couple/invite', { consent: true })).status).toBe(402);
    const billing = await ana.json<BillingState>('POST', '/api/billing/subscribe');
    expect(billing.plan).toBe('casal');
    expect(billing.testMode).toBe(true);

    expect((await ana.call('POST', '/api/couple/invite', { consent: false })).status).toBe(400);
    const invited = await ana.json<CoupleState>('POST', '/api/couple/invite', { consent: true });
    expect(invited.status).toBe('convite');
    expect(invited.inviteCode).toMatch(/^[A-Z2-9]{8}$/);

    expect((await rui.call('POST', '/api/couple/join', { code: 'ZZZZZZZZ', consent: true })).status).toBe(404);
    expect((await rui.call('POST', '/api/couple/join', { code: invited.inviteCode, consent: false })).status).toBe(400);
    const joined = await rui.json<CoupleState>('POST', '/api/couple/join', { code: invited.inviteCode!.toLowerCase(), consent: true });
    expect(joined.status).toBe('ativo');
    expect(joined.partnerName).toBe('Ana Teste');
    // One subscription unlocks it for both.
    expect(joined.unlocked).toBe(true);

    await rui.json<CoupleState>('POST', '/api/couple/before', { topic: 'As férias de Natal' });
    const forRui = await until(
      () => rui.json<CoupleState>('GET', '/api/couple'),
      (s) => s.sessions[0]?.status === 'pronto',
      'a leitura do Modo Casal',
    );
    const forAna = await ana.json<CoupleState>('GET', '/api/couple');
    expect(forRui.sessions[0].startedByMe).toBe(true);
    expect(forAna.sessions[0].startedByMe).toBe(false);
    expect(forAna.sessions[0].topic).toBe('As férias de Natal');
    // Each person has their own "seen" mark: opening one side does not clear the other.
    expect(forAna.sessions[0].seen).toBe(false);
    const anaSeen = await ana.json<CoupleState>('POST', '/api/couple/seen');
    expect(anaSeen.sessions[0].seen).toBe(true);
    expect((await rui.json<CoupleState>('GET', '/api/couple')).sessions[0].seen).toBe(false);
    for (const side of [forRui, forAna]) {
      const f = side.sessions[0].feedback!;
      for (const key of ['mainProjection', 'howItShows', 'whatIsYours', 'whatMayBeTheirs', 'beforeYouTalk', 'question'] as const) {
        expect(f[key].length, key).toBeGreaterThan(10);
      }
    }
    // Nothing of the other person's shadows travels: each reading only names its owner's.
    const ruiShadowNames = (await rui.json<ShadowsResponse>('GET', '/api/shadows')).current.map((s) => s.name);
    const anaShadowNames = (await ana.json<ShadowsResponse>('GET', '/api/shadows')).current.map((s) => s.name);
    const onlyRui = ruiShadowNames.filter((n) => !anaShadowNames.includes(n));
    const anaReading = JSON.stringify(forAna.sessions[0].feedback);
    for (const name of onlyRui) expect(anaReading).not.toContain(name);

    // Ending the link removes the readings on both sides.
    const left = await ana.json<CoupleState>('POST', '/api/couple/leave');
    expect(left.status).toBe('nenhum');
    const ruiAfter = await rui.json<CoupleState>('GET', '/api/couple');
    expect(ruiAfter.status).toBe('nenhum');
    expect(ruiAfter.sessions).toHaveLength(0);
  }, 90_000);

  it('gives a person all their data and deletes all of it on request', async () => {
    const res = await ana.call('GET', '/api/me/export');
    expect(res.status).toBe(200);
    const dump = (await res.json()) as Record<string, unknown>;
    expect(JSON.stringify(dump)).not.toContain('password_hash');
    expect(JSON.stringify(dump)).not.toContain('scrypt$');
    expect((dump.mapeamento as unknown[]).length).toBe(20);
    expect((dump.sombras as unknown[]).length).toBeGreaterThanOrEqual(5);
    expect((dump.conversa as unknown[]).length).toBeGreaterThanOrEqual(2);

    const { db } = await import('./db');
    const id = (await ana.json<MeResponse>('GET', '/api/me')).user.id;
    expect((await ana.call('POST', '/api/me/delete', { password: 'errada' })).status).toBe(401);
    await ana.json('POST', '/api/me/delete', { password: 'uma-senha-de-teste' });
    expect((await ana.call('GET', '/api/me')).status).toBe(401);
    for (const table of ['users', 'shadows', 'messages', 'mapping_answers', 'rituals', 'work_items', 'birth_data', 'sessions', 'usage_events']) {
      const column = table === 'users' ? 'id' : 'user_id';
      const left = db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`).get(id) as { n: number };
      expect(left.n, table).toBe(0);
    }
    expect(fs.existsSync(path.join(dataDir, 'media', id))).toBe(false);
    // Signing in again is impossible: the account is gone.
    expect((await new Person().call('POST', '/api/auth/login', { email: 'ana@example.com', password: 'uma-senha-de-teste' })).status).toBe(401);
  });

  it('signs in and out', async () => {
    expect((await rui.call('POST', '/api/auth/logout')).status).toBe(200);
    expect((await rui.call('GET', '/api/me')).status).toBe(401);
    expect((await rui.call('POST', '/api/auth/login', { email: 'rui@example.com', password: 'errada-errada' })).status).toBe(401);
    const back = await rui.json<MeResponse>('POST', '/api/auth/login', { email: 'RUI@example.com ', password: 'uma-senha-de-teste' });
    expect(back.user.name).toBe('Rui Teste');
    expect(back.user.stage).toBe('pronto');
  });
});
