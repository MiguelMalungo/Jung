// Accounts: email and password (scrypt), sessions in an httpOnly cookie.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { db, getUser, newId, nowIso, type UserRow } from './db';
import { env, isOwnMachine } from './env';
import { HttpError } from './util';

export type AppEnv = { Variables: { user: UserRow } };

const COOKIE = 'jung_session';
const SESSION_DAYS = 60;
const N = 32768;
const R = 8;
const P = 1;
const KEYLEN = 32;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: 96 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  const key = await scryptAsync(password, salt);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function startSession(c: Context, userId: string): void {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    hashToken(token),
    userId,
    nowIso(),
    expires.toISOString(),
  );
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: env.isProd,
    path: '/',
    expires,
  });
}

export function endSession(c: Context): void {
  const token = getCookie(c, COOKIE);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  deleteCookie(c, COOKIE, { path: '/' });
}

// ---------- No login, on this computer only (JUNG_LOGIN=off) ----------

/** An address that can never receive mail, for the one person who has no account of their own. */
const LOCAL_EMAIL = 'pessoa.local@jung.invalid';

/**
 * With the login switched off, whoever opens the app on this computer is the same one
 * person: the oldest account if there is one, otherwise a new person with no password.
 */
export function localUser(): UserRow {
  const first = db.prepare('SELECT * FROM users ORDER BY created_at, id LIMIT 1').get() as UserRow | undefined;
  if (first) return first;
  const id = newId();
  const now = nowIso();
  // "sem-palavra-passe" is not a valid hash, so no password can ever match it.
  db.prepare('INSERT INTO users (id, email, password_hash, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?)').run(id, LOCAL_EMAIL, 'sem-palavra-passe', now, now);
  return getUser(id)!;
}

/**
 * True when the request was addressed to this computer by one of its own names. A page on
 * another site that points its own name at this computer is turned away here.
 */
function addressedToThisMachine(c: Context): boolean {
  try {
    const host = c.req.header('host') ?? new URL(c.req.url).host;
    return isOwnMachine(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
}

export function sessionUser(c: Context): UserRow | null {
  if (env.login === 'off') return addressedToThisMachine(c) ? localUser() : null;
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const row = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?').get(hashToken(token)) as
    | { user_id: string; expires_at: string }
    | undefined;
  if (!row) return null;
  if (row.expires_at < nowIso()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    return null;
  }
  return getUser(row.user_id) ?? null;
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = sessionUser(c);
  if (!user) throw new HttpError(401, 'Inicia sessão para continuar.', 'sem_sessao');
  c.set('user', user);
  await next();
};

/**
 * Requests that change something must come from the app's own pages.
 * Browsers send Origin on every cross-site POST, so a mismatch is rejected.
 */
export const sameOrigin: MiddlewareHandler = async (c, next) => {
  const method = c.req.method;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const origin = c.req.header('origin');
    if (origin) {
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        /* malformed origin is treated as foreign */
      }
      const host = c.req.header('x-forwarded-host') ?? c.req.header('host') ?? '';
      const allowed = originHost === host || env.allowedOrigins.includes(origin);
      if (!allowed) throw new HttpError(403, 'Pedido recusado.', 'origem');
    }
  }
  await next();
};

export function isAdmin(user: UserRow): boolean {
  return !!env.adminEmail && user.email.toLowerCase() === env.adminEmail;
}

export function hasPlan(user: UserRow): boolean {
  return user.plan === 'casal' && (!user.plan_until || user.plan_until > nowIso());
}
