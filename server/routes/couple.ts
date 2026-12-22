// Couple mode. Two people, each with their own Jung, link their accounts. When one of
// them taps "antes da discussão", the two bots exchange a distilled note about what each
// person tends to project, and each person gets feedback about their own side only.
// Nothing either of them wrote is ever shown to the other: no messages, no answers,
// no shadows by name. Both must have agreed to this when linking.
import { randomInt } from 'node:crypto';
import { Hono } from 'hono';
import type { AiMode, CoupleFeedback, CoupleSession, CoupleState } from '../../shared/types';
import { withAi } from '../ai';
import { type AppEnv, hasPlan, requireUser } from '../auth';
import { buildPersonCtx } from '../context';
import { currentShadows, db, getUser, newId, nowIso, type UserRow } from '../db';
import { readJson, z } from '../http';
import { sendPush } from '../push';
import { HttpError, clampText, rateLimit } from '../util';

interface CoupleRow {
  id: string;
  a_user_id: string;
  b_user_id: string | null;
  status: 'convite' | 'ativo' | 'terminado';
  invite_code: string | null;
  created_at: string;
}

interface SessionRow {
  id: string;
  couple_id: string;
  started_by: string;
  topic: string;
  status: 'a_preparar' | 'pronto' | 'erro';
  feedback_a_json: string | null;
  feedback_b_json: string | null;
  mode: string | null;
  seen_a_at: string | null;
  seen_b_at: string | null;
  created_at: string;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode(): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return s;
}

function coupleOf(userId: string): CoupleRow | undefined {
  return db
    .prepare("SELECT * FROM couples WHERE (a_user_id = ? OR b_user_id = ?) AND status IN ('convite', 'ativo') ORDER BY created_at DESC LIMIT 1")
    .get(userId, userId) as CoupleRow | undefined;
}

function partnerOf(couple: CoupleRow, userId: string): UserRow | undefined {
  const id = couple.a_user_id === userId ? couple.b_user_id : couple.a_user_id;
  return id ? getUser(id) : undefined;
}

function toSession(s: SessionRow, couple: CoupleRow, userId: string): CoupleSession {
  const mine = couple.a_user_id === userId ? s.feedback_a_json : s.feedback_b_json;
  let feedback: CoupleFeedback | null = null;
  if (mine) {
    try {
      feedback = JSON.parse(mine) as CoupleFeedback;
    } catch {
      feedback = null;
    }
  }
  return {
    id: s.id,
    startedByMe: s.started_by === userId,
    topic: s.topic,
    status: s.status,
    feedback,
    mode: (s.mode as AiMode | null) ?? null,
    seen: !!(couple.a_user_id === userId ? s.seen_a_at : s.seen_b_at),
    createdAt: s.created_at,
  };
}

function stateFor(user: UserRow): CoupleState {
  const couple = coupleOf(user.id);
  if (!couple) return { status: 'nenhum', partnerName: null, inviteCode: null, unlocked: hasPlan(user), sessions: [] };
  if (couple.status === 'convite') {
    return { status: 'convite', partnerName: null, inviteCode: couple.invite_code, unlocked: hasPlan(user), sessions: [] };
  }
  const partner = partnerOf(couple, user.id);
  const sessions = db.prepare('SELECT * FROM couple_sessions WHERE couple_id = ? ORDER BY created_at DESC LIMIT 12').all(couple.id) as SessionRow[];
  return {
    status: 'ativo',
    partnerName: partner?.name || 'A outra pessoa',
    inviteCode: null,
    unlocked: hasPlan(user) || (!!partner && hasPlan(partner)),
    sessions: sessions.map((s) => toSession(s, couple, user.id)),
  };
}

async function runSession(sessionId: string, couple: CoupleRow, starterId: string, topic: string): Promise<void> {
  try {
    const a = getUser(couple.a_user_id);
    const b = couple.b_user_id ? getUser(couple.b_user_id) : undefined;
    if (!a || !b) throw new Error('ligação incompleta');
    const ctxA = buildPersonCtx(a);
    const ctxB = buildPersonCtx(b);
    // The briefs live only in memory, for the length of this exchange.
    const [briefA, briefB] = await Promise.all([withAi((p) => p.coupleBrief(ctxA, topic)), withAi((p) => p.coupleBrief(ctxB, topic))]);
    const [forA, forB] = await Promise.all([
      withAi((p) => p.coupleFeedback(ctxA, { topic, ownBrief: briefA.value, partnerBrief: briefB.value, partnerName: b.name })),
      withAi((p) => p.coupleFeedback(ctxB, { topic, ownBrief: briefB.value, partnerBrief: briefA.value, partnerName: a.name })),
    ]);
    const mode: AiMode = [briefA, briefB, forA, forB].every((r) => r.mode === 'claude') ? 'claude' : 'demo';
    db.prepare("UPDATE couple_sessions SET status = 'pronto', feedback_a_json = ?, feedback_b_json = ?, mode = ? WHERE id = ?").run(
      JSON.stringify(forA.value),
      JSON.stringify(forB.value),
      mode,
      sessionId,
    );
    const starter = starterId === a.id ? a : b;
    const other = starterId === a.id ? b : a;
    void sendPush(other.id, {
      title: 'Antes da discussão',
      body: `${starter.name || 'A outra pessoa'} pediu este momento. Vê o que podes estar a projetar antes de falarem.`,
      url: '/eu/casal',
      tag: 'casal',
    });
  } catch (e) {
    console.warn('[casal] falhou:', (e as Error).message);
    db.prepare("UPDATE couple_sessions SET status = 'erro' WHERE id = ?").run(sessionId);
  }
}

export const couple = new Hono<AppEnv>();
couple.use('*', requireUser);

couple.get('/couple', (c) => c.json(stateFor(c.get('user'))));

couple.post('/couple/invite', async (c) => {
  const user = c.get('user');
  const body = await readJson(c, z.object({ consent: z.boolean() }));
  if (!body.consent) throw new HttpError(400, 'Para ligar as contas precisas de aceitar o que é partilhado.', 'consentimento');
  if (!hasPlan(user)) throw new HttpError(402, 'O Modo Casal faz parte da subscrição.', 'plano');
  const existing = coupleOf(user.id);
  if (existing?.status === 'ativo') throw new HttpError(409, 'Já tens uma ligação ativa.', 'ligado');
  if (!existing) {
    db.prepare("INSERT INTO couples (id, a_user_id, status, invite_code, a_consent_at, created_at) VALUES (?, ?, 'convite', ?, ?, ?)").run(
      newId(),
      user.id,
      newCode(),
      nowIso(),
      nowIso(),
    );
  }
  return c.json(stateFor(user));
});

couple.post('/couple/join', async (c) => {
  const user = c.get('user');
  const body = await readJson(c, z.object({ code: z.string().max(20), consent: z.boolean() }));
  if (!body.consent) throw new HttpError(400, 'Para ligar as contas precisas de aceitar o que é partilhado.', 'consentimento');
  if (!rateLimit(`casal-codigo:${user.id}`, 10, 3_600_000)) throw new HttpError(429, 'Demasiadas tentativas. Tenta de novo mais tarde.', 'limite');
  const mine = coupleOf(user.id);
  if (mine?.status === 'ativo') throw new HttpError(409, 'Já tens uma ligação ativa. Termina-a antes de criares outra.', 'ligado');
  const code = body.code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const invite = db.prepare("SELECT * FROM couples WHERE invite_code = ? AND status = 'convite'").get(code) as CoupleRow | undefined;
  if (!invite || invite.a_user_id === user.id) throw new HttpError(404, 'Esse código não existe ou já foi usado.', 'codigo');
  db.transaction(() => {
    if (mine) db.prepare('DELETE FROM couples WHERE id = ?').run(mine.id);
    db.prepare("UPDATE couples SET b_user_id = ?, b_consent_at = ?, status = 'ativo', invite_code = NULL WHERE id = ?").run(user.id, nowIso(), invite.id);
  })();
  void sendPush(invite.a_user_id, { title: 'Modo Casal', body: `${user.name || 'A outra pessoa'} aceitou o teu convite.`, url: '/eu/casal', tag: 'casal' });
  return c.json(stateFor(user));
});

couple.post('/couple/leave', (c) => {
  const user = c.get('user');
  const row = coupleOf(user.id);
  if (row) {
    if (row.status === 'convite') db.prepare('DELETE FROM couples WHERE id = ?').run(row.id);
    else {
      // The readings belong to the link: when it ends, they go with it, on both sides.
      db.prepare('DELETE FROM couple_sessions WHERE couple_id = ?').run(row.id);
      db.prepare("UPDATE couples SET status = 'terminado', ended_at = ? WHERE id = ?").run(nowIso(), row.id);
    }
  }
  return c.json(stateFor(user));
});

/** The person opened their readings: the "one is waiting" notice can go. */
couple.post('/couple/seen', (c) => {
  const user = c.get('user');
  const row = coupleOf(user.id);
  if (row?.status === 'ativo') {
    const sql =
      row.a_user_id === user.id
        ? "UPDATE couple_sessions SET seen_a_at = ? WHERE couple_id = ? AND status = 'pronto' AND seen_a_at IS NULL"
        : "UPDATE couple_sessions SET seen_b_at = ? WHERE couple_id = ? AND status = 'pronto' AND seen_b_at IS NULL";
    db.prepare(sql).run(nowIso(), row.id);
  }
  return c.json(stateFor(user));
});

couple.post('/couple/before', async (c) => {
  const user = c.get('user');
  const body = await readJson(c, z.object({ topic: z.string().max(400).optional() }));
  const row = coupleOf(user.id);
  if (!row || row.status !== 'ativo') throw new HttpError(409, 'Primeiro liga a tua conta à da outra pessoa.', 'sem_ligacao');
  const partner = partnerOf(row, user.id);
  if (!partner) throw new HttpError(409, 'A outra pessoa já não tem conta.', 'sem_ligacao');
  if (!hasPlan(user) && !hasPlan(partner)) throw new HttpError(402, 'O Modo Casal faz parte da subscrição.', 'plano');
  if (!currentShadows(user.id).length) throw new HttpError(409, 'Termina primeiro o mapeamento das tuas sombras.', 'passo');
  if (!currentShadows(partner.id).length) throw new HttpError(409, 'A outra pessoa ainda não terminou o mapeamento das sombras dela.', 'passo');
  if (!rateLimit(`casal:${row.id}`, 6, 86_400_000)) throw new HttpError(429, 'Já usaram este momento várias vezes hoje. Fica para amanhã.', 'limite');
  const pending = db.prepare("SELECT 1 FROM couple_sessions WHERE couple_id = ? AND status = 'a_preparar' AND created_at > ?").get(row.id, new Date(Date.now() - 300_000).toISOString());
  if (!pending) {
    const id = newId();
    const topic = clampText(body.topic, 300);
    db.prepare("INSERT INTO couple_sessions (id, couple_id, started_by, topic, status, created_at) VALUES (?, ?, ?, ?, 'a_preparar', ?)").run(id, row.id, user.id, topic, nowIso());
    void runSession(id, row, user.id, topic);
  }
  return c.json(stateFor(user));
});
