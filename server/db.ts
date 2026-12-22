// SQLite storage. One file, plain SQL, migrations applied at start-up.
import Database from 'better-sqlite3';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './env';

fs.mkdirSync(env.dataDir, { recursive: true });
fs.mkdirSync(path.join(env.dataDir, 'media'), { recursive: true });

export const db = new Database(path.join(env.dataDir, 'jung.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

const MIGRATIONS: string[] = [
  // 1: first schema
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    gender TEXT,
    attracted_to TEXT,
    tz TEXT NOT NULL DEFAULT 'Europe/Lisbon',
    ritual_time TEXT NOT NULL DEFAULT '08:00',
    ritual_enabled INTEGER NOT NULL DEFAULT 1,
    photo_file TEXT,
    photo_in_image INTEGER NOT NULL DEFAULT 0,
    stage TEXT NOT NULL DEFAULT 'identidade',
    portrait TEXT NOT NULL DEFAULT '',
    profile_mode TEXT,
    memory_summary TEXT NOT NULL DEFAULT '',
    msgs_since_consolidation INTEGER NOT NULL DEFAULT 0,
    plan TEXT NOT NULL DEFAULT 'free',
    plan_until TEXT,
    adult_confirmed_at TEXT,
    consent_at TEXT,
    last_seen_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);

  CREATE TABLE birth_data (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    year INTEGER NOT NULL, month INTEGER NOT NULL, day INTEGER NOT NULL,
    hour INTEGER, minute INTEGER,
    place_label TEXT NOT NULL,
    lat REAL NOT NULL, lon REAL NOT NULL, tz TEXT NOT NULL,
    chart_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE mapping_answers (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    n INTEGER NOT NULL,
    question TEXT NOT NULL,
    bridge TEXT NOT NULL DEFAULT '',
    answer TEXT,
    created_at TEXT NOT NULL,
    answered_at TEXT,
    PRIMARY KEY (user_id, n)
  );

  CREATE TABLE shadows (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    evidence TEXT NOT NULL DEFAULT '',
    trigger TEXT NOT NULL DEFAULT '',
    projection TEXT NOT NULL DEFAULT '',
    gold TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'ativa',
    origin TEXT NOT NULL DEFAULT 'mapeamento',
    position INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX shadows_user ON shadows(user_id, status);

  CREATE TABLE shadow_events (
    id TEXT PRIMARY KEY,
    shadow_id TEXT NOT NULL REFERENCES shadows(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX shadow_events_user ON shadow_events(user_id, created_at);

  CREATE TABLE attachments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    file TEXT NOT NULL,
    mime TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    transcript TEXT,
    message_id TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    text TEXT NOT NULL,
    context TEXT NOT NULL DEFAULT 'conversa',
    mode TEXT,
    crisis INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX messages_user ON messages(user_id, created_at);

  CREATE TABLE work_items (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_id TEXT,
    kind TEXT NOT NULL,
    text TEXT NOT NULL,
    shadow_id TEXT,
    status TEXT NOT NULL DEFAULT 'aberto',
    response TEXT,
    created_at TEXT NOT NULL,
    done_at TEXT
  );
  CREATE INDEX work_user ON work_items(user_id, status, created_at);

  CREATE TABLE rituals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    status TEXT NOT NULL,
    quote_id TEXT,
    stoic_id TEXT,
    payload_json TEXT NOT NULL DEFAULT '{}',
    audio_file TEXT,
    image_file TEXT,
    image_kind TEXT,
    mode TEXT,
    error TEXT,
    notified_at TEXT,
    opened_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, date)
  );

  CREATE TABLE journal_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    fields_json TEXT NOT NULL,
    reflection TEXT NOT NULL DEFAULT '',
    mode TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX journal_user ON journal_entries(user_id, created_at);

  CREATE TABLE lesson_progress (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id TEXT NOT NULL,
    completed_at TEXT NOT NULL,
    PRIMARY KEY (user_id, lesson_id)
  );

  CREATE TABLE push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    keys_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE couples (
    id TEXT PRIMARY KEY,
    a_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    b_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    invite_code TEXT UNIQUE,
    a_consent_at TEXT,
    b_consent_at TEXT,
    created_at TEXT NOT NULL,
    ended_at TEXT
  );

  CREATE TABLE couple_sessions (
    id TEXT PRIMARY KEY,
    couple_id TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
    started_by TEXT NOT NULL,
    topic TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    feedback_a_json TEXT,
    feedback_b_json TEXT,
    mode TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE usage_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    kind TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    cache_read_tokens INTEGER NOT NULL DEFAULT 0,
    cache_write_tokens INTEGER NOT NULL DEFAULT 0,
    units REAL NOT NULL DEFAULT 0,
    cost_usd REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX usage_created ON usage_events(created_at);

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // 2: each person's "I have seen this reading" mark, so the app can say one is waiting.
  `
  ALTER TABLE couple_sessions ADD COLUMN seen_a_at TEXT;
  ALTER TABLE couple_sessions ADD COLUMN seen_b_at TEXT;
  `,
  // 3: "man or woman" has two answers. One saved as anything else is cleared, and the app asks again.
  `
  UPDATE users SET gender = NULL WHERE gender NOT IN ('homem', 'mulher');
  `,
];

export function migrate(): void {
  const current = db.pragma('user_version', { simple: true }) as number;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}

export function newId(bytes = 12): string {
  return randomBytes(bytes).toString('base64url');
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function getSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  gender: string | null;
  attracted_to: string | null;
  tz: string;
  ritual_time: string;
  ritual_enabled: number;
  photo_file: string | null;
  photo_in_image: number;
  stage: string;
  portrait: string;
  profile_mode: string | null;
  memory_summary: string;
  msgs_since_consolidation: number;
  plan: string;
  plan_until: string | null;
  adult_confirmed_at: string | null;
  consent_at: string | null;
  last_seen_at: string | null;
  created_at: string;
}

export interface ShadowRow {
  id: string;
  user_id: string;
  name: string;
  description: string;
  evidence: string;
  trigger: string;
  projection: string;
  gold: string;
  status: string;
  origin: string;
  position: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export function getUser(id: string): UserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
}

/** Shadows in work, in their fixed order. */
export function currentShadows(userId: string): ShadowRow[] {
  return db
    .prepare("SELECT * FROM shadows WHERE user_id = ? AND status IN ('ativa','em_resolucao') ORDER BY position, created_at")
    .all(userId) as ShadowRow[];
}
