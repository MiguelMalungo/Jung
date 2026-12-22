// Settings of the build that runs inside the visitor's browser (in place of server/env.ts).
// Nothing is read from anywhere: there is no server, no key and no account. The paid
// services stay on hold, so the answers are the labelled examples, and the app opens
// straight in, as it does on a private computer: each browser holds one person's data
// and nobody else's.
import { keepsData } from './store';

export function paidSetting(_value: string): 'on' | 'hold' {
  return 'hold';
}

/** The names by which a computer addresses itself. Requests made inside the page carry one of them. */
export function isOwnMachine(hostname: string): boolean {
  const name = hostname.toLowerCase();
  return name === 'localhost' || name === '127.0.0.1' || name === '::1' || name === '[::1]' || name.endsWith('.localhost');
}

export function loginSetting(_requested: string, _isProd: boolean, _host: string): 'on' | 'off' {
  return 'off';
}

export const env = {
  root: '',
  isProd: false,
  /** The whole app runs in this browser and keeps its data on this device. */
  inBrowser: true,
  /** False when the browser refuses to store anything (some private windows). */
  keepsData,
  port: 0,
  host: 'localhost',
  paidServices: 'hold' as 'on' | 'hold',
  login: 'off' as 'on' | 'off',
  loginOffRefused: false,
  dataDir: '',
  distDir: '',
  publicUrl: '',
  allowedOrigins: [] as string[],

  aiMode: 'demo' as 'auto' | 'demo',
  model: '',
  modelLight: '',
  modelFree: '',

  images: 'simbolica' as 'auto' | 'ia' | 'simbolica',
  imageModel: '',
  imageQuality: 'medium' as 'low' | 'medium' | 'high',
  voice: false,
  ttsModel: '',
  ttsVoice: '',
  sttModel: '',

  dailyMessagesFree: 40,
  dailyMessagesPaid: 150,
  ritualAutoDays: 7,

  adminEmail: '',
  cronSecret: '',
  couplePrice: '3,99 € por mês',
  vapidSubject: '',
};

export function hasOpenAiKey(): boolean {
  return false;
}

export function paidOnHold(): boolean {
  return true;
}
