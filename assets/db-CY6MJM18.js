import{v as e}from"./index-Ca5311TA.js";import{t}from"./server-bdiB-zVN.js";import{t as n}from"./env-5klIbkqg.js";function r(){throw Error(`Não há ficheiros nesta versão da app.`)}var i={existsSync:e=>!1,mkdirSync:(e,t)=>void 0,rmSync:(e,t)=>void 0,readFileSync:r,writeFileSync:r,statSync:r},a=`/`;function o(...e){return e.filter(Boolean).join(a).replace(/\/{2,}/g,a)}var s={sep:a,join:o,resolve:o},c=class extends Uint8Array{toString(e){if(e===`hex`)return Array.from(this,e=>e.toString(16).padStart(2,`0`)).join(``);let t=``;for(let e of this)t+=String.fromCharCode(e);let n=btoa(t);return e===`base64url`?n.replace(/\+/g,`-`).replace(/\//g,`_`).replace(/=+$/,``):n}};function l(e){let t=new c(e);return crypto.getRandomValues(t),t}function u(e,t){let n=t===void 0?0:e,r=(t===void 0?e:t)-n;if(!Number.isSafeInteger(r)||r<=0||r>0xffffffff)throw RangeError(`Intervalo inválido.`);let i=Math.floor(4294967296/r)*r,a=new Uint32Array(1);do crypto.getRandomValues(a);while(a[0]>=i);return n+a[0]%r}function d(e,t){if(e.length!==t.length)throw RangeError(`Os dois valores têm de ter o mesmo tamanho.`);let n=0;for(let r=0;r<e.length;r++)n|=e[r]^t[r];return n===0}var f=`Nesta versão da app não há contas nem palavras-passe.`;function p(e){throw Error(f)}function m(e,t,n,r,i){i(Error(f),new c(0))}var h=e({currentShadows:()=>w,db:()=>g,getSetting:()=>x,getUser:()=>C,migrate:()=>v,newId:()=>y,nowIso:()=>b,setSetting:()=>S});i.mkdirSync(n.dataDir,{recursive:!0}),i.mkdirSync(s.join(n.dataDir,`media`),{recursive:!0});var g=new t(s.join(n.dataDir,`jung.sqlite`));g.pragma(`journal_mode = WAL`),g.pragma(`foreign_keys = ON`),g.pragma(`busy_timeout = 5000`);var _=[`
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
  `,`
  ALTER TABLE couple_sessions ADD COLUMN seen_a_at TEXT;
  ALTER TABLE couple_sessions ADD COLUMN seen_b_at TEXT;
  `,`
  UPDATE users SET gender = NULL WHERE gender NOT IN ('homem', 'mulher');
  `];function v(){let e=g.pragma(`user_version`,{simple:!0});for(let t=e;t<_.length;t++)g.transaction(()=>{g.exec(_[t]),g.pragma(`user_version = ${t+1}`)})()}function y(e=12){return l(e).toString(`base64url`)}function b(){return new Date().toISOString()}function x(e){let t=g.prepare(`SELECT value FROM settings WHERE key = ?`).get(e);return t?t.value:null}function S(e,t){g.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(e,t)}function C(e){return g.prepare(`SELECT * FROM users WHERE id = ?`).get(e)}function w(e){return g.prepare(`SELECT * FROM shadows WHERE user_id = ? AND status IN ('ativa','em_resolucao') ORDER BY position, created_at`).all(e)}export{y as a,l as c,d,s as f,C as i,u as l,g as n,b as o,i as p,h as r,p as s,w as t,m as u};