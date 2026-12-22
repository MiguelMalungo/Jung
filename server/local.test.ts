// The two settings that hold while the app is neither paid for nor public:
//   JUNG_PAID_SERVICES=hold  Claude and OpenAI are never contacted, whatever keys exist;
//   JUNG_LOGIN=off           the app opens as one local person, on this computer only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MeResponse } from '../shared/types';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jung-local-'));
process.env.JUNG_DATA_DIR = dataDir;
process.env.NODE_ENV = 'test';
process.env.JUNG_PAID_SERVICES = 'hold';
process.env.JUNG_LOGIN = 'off';
// Present on purpose: on hold, a key must change nothing. Neither of these is a real key.
process.env.OPENAI_API_KEY = 'chave-de-teste-que-nao-existe';
process.env.ANTHROPIC_API_KEY = 'chave-de-teste-que-nao-existe';

// Stand-ins that only count how often the outside services would have been reached.
const spies = vi.hoisted(() => ({ openAiBuilt: vi.fn(), claudeAsked: vi.fn(async () => null) }));
vi.mock('openai', () => ({
  default: class {
    constructor() {
      spies.openAiBuilt();
    }
  },
  toFile: async () => ({}),
}));
vi.mock('./ai/claude', () => ({ connectClaude: spies.claudeAsked }));

type App = Hono<any>;
let app: App;
let closeDb: () => void;

beforeAll(async () => {
  const { migrate, db } = await import('./db');
  const { initPush } = await import('./push');
  const { initAi } = await import('./ai');
  const { createApp } = await import('./app');
  migrate();
  initPush();
  await initAi();
  app = createApp() as unknown as App;
  closeDb = () => db.close();
});

afterAll(() => {
  closeDb?.();
  fs.rmSync(dataDir, { recursive: true, force: true });
  for (const key of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'JUNG_PAID_SERVICES', 'JUNG_LOGIN']) delete process.env[key];
});

async function me(url = '/api/me'): Promise<{ status: number; body: MeResponse }> {
  const res = await app.request(url);
  return { status: res.status, body: (await res.json()) as MeResponse };
}

describe('paid services on hold', () => {
  it('never looks for Claude, even with a key present', async () => {
    const { aiMode } = await import('./ai');
    expect(spies.claudeAsked).not.toHaveBeenCalled();
    expect(aiMode()).toBe('demo');
  });

  it('never builds an OpenAI client, even with a key present', async () => {
    const { aiImagesReady, generateImage, speak, transcribe, transcriptionReady, voiceReady } = await import('./media/openai');
    expect(voiceReady()).toBe(false);
    expect(transcriptionReady()).toBe(false);
    expect(aiImagesReady()).toBe(false);
    expect(await speak('alguem', 'Bom dia.')).toBeNull();
    expect(await transcribe('alguem', Buffer.from('som'), 'nota.webm', 3)).toBeNull();
    expect(await generateImage('alguem', 'um círculo dourado', null)).toBeNull();
    expect(spies.openAiBuilt).not.toHaveBeenCalled();
  });

  it('tells the screens that the services are on hold', async () => {
    const { body } = await me();
    expect(body.capabilities).toMatchObject({ ai: 'demo', voice: false, transcription: false, aiImages: false, paidOnHold: true });
  });

  it('reads the setting so that only a clear "on" switches the services on', async () => {
    const { paidSetting } = await import('./env');
    for (const v of ['on', 'ON', 'sim', 'true', '1']) expect(paidSetting(v), v).toBe('on');
    for (const v of ['hold', 'off', 'espera', 'onn', 'pause', '0']) expect(paidSetting(v), v).toBe('hold');
  });
});

describe('no login, on this computer only', () => {
  it('opens as one person, with no account and no cookie', async () => {
    const first = await me();
    expect(first.status).toBe(200);
    expect(first.body.capabilities.noLogin).toBe(true);
    expect(first.body.user.stage).toBe('identidade');
    const again = await me();
    expect(again.body.user.id).toBe(first.body.user.id);
  });

  it('answers only when addressed by one of this computer’s own names', async () => {
    expect((await app.request('http://outro-sitio.example:8787/api/me')).status).toBe(401);
    expect((await app.request('http://192.168.1.20:8787/api/me')).status).toBe(401);
    expect((await app.request('http://127.0.0.1:8787/api/me')).status).toBe(200);
    expect((await app.request('http://[::1]:8787/api/me')).status).toBe(200);
  });

  it('lets that person erase everything without a password, and starts again with a new person', async () => {
    const before = await me();
    const res = await app.request('/api/me/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(res.status).toBe(200);
    const after = await me();
    expect(after.status).toBe(200);
    expect(after.body.user.id).not.toBe(before.body.user.id);
  });

  it('can be switched off only while developing, with the server answering to this computer alone', async () => {
    const { loginSetting } = await import('./env');
    expect(loginSetting('off', false, '127.0.0.1')).toBe('off');
    expect(loginSetting('off', false, 'localhost')).toBe('off');
    expect(loginSetting('off', true, '127.0.0.1')).toBe('on'); // online
    expect(loginSetting('off', false, '0.0.0.0')).toBe('on'); // reachable from the network
    expect(loginSetting('on', false, '127.0.0.1')).toBe('on');
    expect(loginSetting('', false, '127.0.0.1')).toBe('on');
  });
});
