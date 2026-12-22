// Settings. Everything is read from the environment; `.env.local` in the project
// folder is loaded first so keys never have to be typed anywhere else.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

// On a developer's machine, a service address inherited from the program that started
// the app (a coding tool's own proxy, for instance) must not redirect Jung's calls or
// receive its keys. Only an address written in `.env.local` counts there.
if (process.env.NODE_ENV !== 'production') {
  delete process.env.ANTHROPIC_BASE_URL;
  delete process.env.OPENAI_BASE_URL;
}

// The automated tests never read the settings files: they must behave the same on every
// machine, and must never pick up a real key that someone typed into `.env.local`.
for (const file of process.env.NODE_ENV === 'test' ? [] : ['.env.local', '.env']) {
  const p = path.join(ROOT, file);
  if (fs.existsSync(p)) {
    try {
      process.loadEnvFile(p);
    } catch (e) {
      console.warn(`[env] não foi possível ler ${file}:`, (e as Error).message);
    }
  }
}

// A blank line such as "OPENAI_API_KEY=" must count as "not set". For the Claude key
// this matters: an empty key would hide a browser sign-in made with `ant auth login`.
for (const key of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'OPENAI_API_KEY']) {
  if (process.env[key] !== undefined && process.env[key]!.trim() === '') delete process.env[key];
}

function num(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && process.env[name] !== undefined && process.env[name] !== '' ? v : fallback;
}

function str(name: string, fallback: string): string {
  const v = process.env[name];
  return v !== undefined && v.trim() !== '' ? v.trim() : fallback;
}

/**
 * Paid services (Claude and OpenAI) run only on a clear "on". Any other value keeps them
 * on hold, so a typing mistake can never start a bill. A missing line means "on".
 */
export function paidSetting(value: string): 'on' | 'hold' {
  return ['on', 'ligado', 'sim', 'yes', 'true', '1'].includes(value.toLowerCase()) ? 'on' : 'hold';
}

/** The names by which a computer addresses itself. */
export function isOwnMachine(hostname: string): boolean {
  const name = hostname.toLowerCase();
  return name === 'localhost' || name === '127.0.0.1' || name === '::1' || name === '[::1]' || name.endsWith('.localhost');
}

/**
 * The login can be switched off only where nobody else can reach the app: while
 * developing, with the server answering to this computer alone. Anywhere else the
 * request is ignored and the login stays on.
 */
export function loginSetting(requested: string, isProd: boolean, host: string): 'on' | 'off' {
  if (requested.toLowerCase() !== 'off') return 'on';
  return !isProd && isOwnMachine(host) ? 'off' : 'on';
}

const IS_PROD = process.env.NODE_ENV === 'production';
// Online the server must answer on every network interface; on a developer's machine, only to that machine.
const HOST = str('HOST', IS_PROD ? '0.0.0.0' : '127.0.0.1');

export const env = {
  root: ROOT,
  isProd: IS_PROD,
  /** False here. True in the build where this same code runs inside the visitor's browser (see browser/). */
  inBrowser: false,
  /** Whether what people write is being kept. Always true on a server; a browser may refuse to store anything. */
  keepsData: (): boolean => true,
  // Online, the host says which port to use (PORT). While developing, tools often set
  // PORT for the web app's own address, so the server keeps to a port of its own.
  port: IS_PROD ? num('PORT', 8787) : num('JUNG_API_PORT', 8787),
  host: HOST,
  /**
   * 'hold' keeps Claude and OpenAI switched off even when a key or a sign-in exists on
   * this machine. Neither is contacted, so nothing can be charged; the app answers with
   * its labelled examples, the device's own voice and its own symbolic art.
   */
  paidServices: paidSetting(str('JUNG_PAID_SERVICES', 'on')),
  /** 'off' opens the app straight in, as one local person, with no account screen. See loginSetting. */
  login: loginSetting(str('JUNG_LOGIN', 'on'), IS_PROD, HOST),
  /** True when JUNG_LOGIN=off was asked for but refused because this is not a private, local run. */
  loginOffRefused: str('JUNG_LOGIN', 'on').toLowerCase() === 'off' && loginSetting('off', IS_PROD, HOST) === 'on',
  dataDir: path.resolve(ROOT, str('JUNG_DATA_DIR', 'data.nosync')),
  distDir: path.resolve(ROOT, 'dist.nosync'),
  /** Public address of the app, used in links inside notifications. */
  publicUrl: str('PUBLIC_URL', ''),
  allowedOrigins: str('ALLOWED_ORIGINS', '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  /** 'auto' uses Claude when credentials exist; 'demo' forces the stand-in answers. */
  aiMode: str('JUNG_AI', 'auto') as 'auto' | 'demo',
  /** Main model. One line to switch to a cheaper one. */
  model: str('JUNG_MODEL', 'claude-opus-5-5'),
  /** Optional cheaper model for the small jobs (question wording, memory notes). Empty = main model. */
  modelLight: str('JUNG_MODEL_LIGHT', ''),
  /** Optional model for people on the free plan. Empty = main model. */
  modelFree: str('JUNG_MODEL_FREE', ''),

  /** 'auto' = AI images when an OpenAI key exists; 'ia' | 'simbolica' force one or the other. */
  images: str('JUNG_IMAGES', 'auto') as 'auto' | 'ia' | 'simbolica',
  imageModel: str('JUNG_IMAGE_MODEL', 'gpt-image-2'),
  imageQuality: str('JUNG_IMAGE_QUALITY', 'medium') as 'low' | 'medium' | 'high',
  voice: str('JUNG_VOICE', 'on') !== 'off',
  ttsModel: str('JUNG_TTS_MODEL', 'gpt-4o-mini-tts'),
  ttsVoice: str('JUNG_TTS_VOICE', 'sage'),
  sttModel: str('JUNG_STT_MODEL', 'gpt-4o-mini-transcribe'),

  dailyMessagesFree: num('JUNG_DAILY_MESSAGES_FREE', 40),
  dailyMessagesPaid: num('JUNG_DAILY_MESSAGES_PAID', 150),
  /** The morning ritual is prepared ahead only for people seen in the last N days. Others get it when they open the app. */
  ritualAutoDays: num('JUNG_RITUAL_AUTO_DAYS', 7),

  adminEmail: str('ADMIN_EMAIL', '').toLowerCase(),
  cronSecret: str('CRON_SECRET', ''),
  couplePrice: str('JUNG_COUPLE_PRICE', '3,99 € por mês'),
  vapidSubject: str('VAPID_SUBJECT', 'mailto:admin@example.com'),
};

export function hasOpenAiKey(): boolean {
  return !!process.env.OPENAI_API_KEY;
}

export function paidOnHold(): boolean {
  return env.paidServices === 'hold';
}
