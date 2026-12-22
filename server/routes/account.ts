// Account: sign up, sign in, profile, photo, and the person's rights over their data
// (a full export and a full deletion).
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AttractedTo, Capabilities, Gender, Me, MeResponse, Stage } from '../../shared/types';
import { aiMode } from '../ai';
import { type AppEnv, endSession, hasPlan, hashPassword, isAdmin, requireUser, startSession, verifyPassword } from '../auth';
import { db, getUser, newId, nowIso, type UserRow } from '../db';
import { env, paidOnHold } from '../env';
import { clientIp, readJson, z } from '../http';
import { portraitJpeg } from '../media/images';
import { aiImagesReady, transcriptionReady, voiceReady } from '../media/openai';
import { redrawTodayImage } from '../ritual';
import { deleteFile, mediaUrl, removeUserMedia, saveFile } from '../storage';
import { HttpError, clampText, isValidTz, rateLimit } from '../util';

export function toMe(u: UserRow): Me {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    gender: (u.gender as Gender | null) ?? null,
    attractedTo: (u.attracted_to as AttractedTo | null) ?? null,
    tz: u.tz,
    ritualTime: u.ritual_time,
    ritualEnabled: !!u.ritual_enabled,
    photoUrl: mediaUrl(u.id, u.photo_file),
    photoInImage: !!u.photo_in_image,
    stage: u.stage as Stage,
    plan: hasPlan(u) ? 'casal' : 'free',
    planUntil: u.plan_until,
    isAdmin: isAdmin(u),
    hasBirthData: !!db.prepare('SELECT 1 FROM birth_data WHERE user_id = ?').get(u.id),
    createdAt: u.created_at,
  };
}

export function capabilities(): Capabilities {
  return {
    ai: aiMode(),
    voice: voiceReady(),
    transcription: transcriptionReady(),
    aiImages: aiImagesReady(),
    push: !env.inBrowser,
    billingTest: true,
    paidOnHold: paidOnHold(),
    noLogin: env.login === 'off',
    inBrowser: env.inBrowser,
    volatile: env.inBrowser && !env.keepsData(),
  };
}

function meResponse(u: UserRow): MeResponse {
  return { user: toMe(u), capabilities: capabilities() };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Checked against when the email is unknown, so both cases take the same time. Worked out
// on the first sign-in after a start, whoever it is for, never while the app is loading.
let dummyHash: Promise<string> | undefined;

export const account = new Hono<AppEnv>();

account.post('/auth/signup', async (c) => {
  if (!rateLimit(`signup:${clientIp(c)}`, 8, 3_600_000)) throw new HttpError(429, 'Demasiadas tentativas. Tenta de novo mais tarde.', 'limite');
  const body = await readJson(
    c,
    z.object({ email: z.string().max(200), password: z.string().max(200), adult: z.boolean(), consent: z.boolean(), tz: z.string().max(80).optional() }),
  );
  const email = body.email.trim().toLowerCase();
  if (!EMAIL.test(email)) throw new HttpError(400, 'Escreve um endereço de email válido.', 'email');
  if (body.password.length < 8) throw new HttpError(400, 'A palavra-passe precisa de pelo menos 8 caracteres.', 'password');
  if (!body.adult) throw new HttpError(400, 'A Jung é só para maiores de 18 anos.', 'idade');
  if (!body.consent) throw new HttpError(400, 'Para criar conta precisas de aceitar a forma como os teus dados são usados.', 'consentimento');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'Já existe uma conta com este email. Entra com ela.', 'existe');

  const id = newId();
  const now = nowIso();
  const tz = body.tz && isValidTz(body.tz) ? body.tz : 'Europe/Lisbon';
  db.prepare(
    'INSERT INTO users (id, email, password_hash, tz, adult_confirmed_at, consent_at, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(id, email, await hashPassword(body.password), tz, now, now, now, now);
  startSession(c, id);
  return c.json(meResponse(getUser(id)!), 201);
});

account.post('/auth/login', async (c) => {
  const body = await readJson(c, z.object({ email: z.string().max(200), password: z.string().max(200) }));
  const email = body.email.trim().toLowerCase();
  if (!rateLimit(`login:${clientIp(c)}`, 20, 900_000) || !rateLimit(`login:${email}`, 8, 900_000)) {
    throw new HttpError(429, 'Demasiadas tentativas. Espera uns minutos e tenta de novo.', 'limite');
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;
  const decoy = await (dummyHash ??= hashPassword('uma-palavra-passe-que-ninguem-usa'));
  const ok = await verifyPassword(body.password, user?.password_hash ?? decoy);
  if (!user || !ok) throw new HttpError(401, 'Email ou palavra-passe errados.', 'credenciais');
  startSession(c, user.id);
  return c.json(meResponse(user));
});

account.post('/auth/logout', (c) => {
  endSession(c);
  return c.json({ ok: true });
});

account.get('/me', requireUser, (c) => {
  const user = c.get('user');
  // "Seen recently" decides who gets the morning ritual prepared ahead of time.
  if (!user.last_seen_at || Date.now() - Date.parse(user.last_seen_at) > 1_800_000) {
    db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(nowIso(), user.id);
  }
  return c.json(meResponse(user));
});

account.patch('/me', requireUser, async (c) => {
  const user = c.get('user');
  const body = await readJson(
    c,
    z.object({
      name: z.string().max(80).optional(),
      gender: z.enum(['homem', 'mulher', 'nao_binario', 'nd']).optional(),
      attractedTo: z.enum(['mulheres', 'homens', 'todos', 'nd']).optional(),
      tz: z.string().max(80).optional(),
      ritualTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
      ritualEnabled: z.boolean().optional(),
      photoInImage: z.boolean().optional(),
    }),
  );
  const name = body.name !== undefined ? clampText(body.name, 60) : user.name;
  const gender = body.gender ?? user.gender;
  const attracted = body.attractedTo ?? user.attracted_to;
  const tz = body.tz && isValidTz(body.tz) ? body.tz : user.tz;
  let stage = user.stage;
  if (stage === 'identidade' && name && gender && attracted) stage = 'nascimento';
  db.prepare(
    'UPDATE users SET name = ?, gender = ?, attracted_to = ?, tz = ?, ritual_time = ?, ritual_enabled = ?, photo_in_image = ?, stage = ? WHERE id = ?',
  ).run(
    name,
    gender,
    attracted,
    tz,
    body.ritualTime ?? user.ritual_time,
    body.ritualEnabled === undefined ? user.ritual_enabled : body.ritualEnabled ? 1 : 0,
    body.photoInImage === undefined ? user.photo_in_image : body.photoInImage ? 1 : 0,
    stage,
    user.id,
  );
  if (body.photoInImage !== undefined && body.photoInImage !== !!user.photo_in_image && user.photo_file) await redrawTodayImage(user.id);
  return c.json(meResponse(getUser(user.id)!));
});

/** The profile of five shadows has been read: the first-run flow is over. */
account.post('/me/ready', requireUser, (c) => {
  const user = c.get('user');
  if (user.stage === 'perfil') db.prepare("UPDATE users SET stage = 'pronto' WHERE id = ?").run(user.id);
  return c.json(meResponse(getUser(user.id)!));
});

account.post(
  '/me/photo',
  requireUser,
  bodyLimit({ maxSize: 12 * 1024 * 1024, onError: (c) => c.json({ error: 'A fotografia é demasiado grande (máximo 12 MB).' }, 413) }),
  async (c) => {
    const user = c.get('user');
    if (!rateLimit(`foto:${user.id}`, 12, 3_600_000)) throw new HttpError(429, 'Demasiadas tentativas. Tenta de novo mais tarde.', 'limite');
    const form = await c.req.parseBody();
    const file = form.file;
    if (!(file instanceof File)) throw new HttpError(400, 'Escolhe uma fotografia.');
    let jpeg: Uint8Array;
    try {
      jpeg = await portraitJpeg(new Uint8Array(await file.arrayBuffer()));
    } catch {
      throw new HttpError(400, 'Não foi possível ler essa imagem. Experimenta um JPEG ou PNG.');
    }
    const name = saveFile(user.id, 'jpg', jpeg);
    deleteFile(user.id, user.photo_file);
    db.prepare('UPDATE users SET photo_file = ? WHERE id = ?').run(name, user.id);
    if (user.photo_in_image) await redrawTodayImage(user.id);
    return c.json(meResponse(getUser(user.id)!));
  },
);

account.delete('/me/photo', requireUser, async (c) => {
  const user = c.get('user');
  deleteFile(user.id, user.photo_file);
  db.prepare('UPDATE users SET photo_file = NULL, photo_in_image = 0 WHERE id = ?').run(user.id);
  if (user.photo_in_image && user.photo_file) await redrawTodayImage(user.id);
  return c.json(meResponse(getUser(user.id)!));
});

/** Everything the app holds about the person, as one file they can keep. */
account.get('/me/export', requireUser, (c) => {
  const user = c.get('user');
  const all = (sql: string) => db.prepare(sql).all(user.id);
  const { password_hash: _hidden, ...profile } = user;
  const data = {
    exportado_em: nowIso(),
    conta: profile,
    nascimento: db.prepare('SELECT * FROM birth_data WHERE user_id = ?').get(user.id) ?? null,
    mapeamento: all('SELECT n, question, answer, answered_at FROM mapping_answers WHERE user_id = ? ORDER BY n'),
    sombras: all('SELECT * FROM shadows WHERE user_id = ? ORDER BY created_at'),
    historico_das_sombras: all('SELECT shadow_id, kind, text, created_at FROM shadow_events WHERE user_id = ? ORDER BY created_at'),
    conversa: all('SELECT role, text, context, crisis, created_at FROM messages WHERE user_id = ? ORDER BY created_at'),
    anexos: all('SELECT kind, file, transcript, created_at FROM attachments WHERE user_id = ? ORDER BY created_at'),
    trabalho: all('SELECT kind, text, status, response, created_at, done_at FROM work_items WHERE user_id = ? ORDER BY created_at'),
    rituais: all("SELECT date, quote_id, stoic_id, payload_json FROM rituals WHERE user_id = ? AND status = 'pronto' ORDER BY date"),
    diario: all('SELECT kind, title, fields_json, reflection, created_at FROM journal_entries WHERE user_id = ? ORDER BY created_at'),
    licoes: all('SELECT lesson_id, completed_at FROM lesson_progress WHERE user_id = ?'),
    modo_casal: db.prepare('SELECT status, created_at, ended_at FROM couples WHERE a_user_id = ? OR b_user_id = ?').all(user.id, user.id),
  };
  c.header('Content-Disposition', `attachment; filename="jung-os-meus-dados-${nowIso().slice(0, 10)}.json"`);
  return c.json(data);
});

/**
 * Deletes the account and everything attached to it. Asks for the password again,
 * except where the login is switched off: the one local person has no password.
 */
account.post('/me/delete', requireUser, async (c) => {
  const user = c.get('user');
  const body = await readJson(c, z.object({ password: z.string().max(200).optional() }));
  if (!rateLimit(`apagar:${user.id}`, 6, 900_000)) throw new HttpError(429, 'Demasiadas tentativas. Espera uns minutos.', 'limite');
  if (env.login !== 'off' && !(await verifyPassword(body.password ?? '', user.password_hash))) {
    throw new HttpError(401, 'A palavra-passe não está certa.', 'credenciais');
  }
  endSession(c);
  db.prepare('DELETE FROM couple_sessions WHERE couple_id IN (SELECT id FROM couples WHERE a_user_id = ? OR b_user_id = ?)').run(user.id, user.id);
  db.prepare('DELETE FROM usage_events WHERE user_id = ?').run(user.id);
  db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
  removeUserMedia(user.id);
  return c.json({ ok: true });
});
