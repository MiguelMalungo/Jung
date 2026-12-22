// The initial mapping: exactly twenty open questions, each one worded in the light of
// the answers before it, and then the first profile of five shadows.
import { Hono } from 'hono';
import { BASE_QUESTIONS, NO_ANSWER, TOTAL_QUESTIONS } from '../../shared/content/questions';
import type { MappingState } from '../../shared/types';
import { AiError, aiMode, withAi } from '../ai';
import type { QA } from '../ai/types';
import { type AppEnv, requireUser } from '../auth';
import { buildPersonCtx } from '../context';
import { db, getUser, nowIso, type UserRow } from '../db';
import { readJson, z } from '../http';
import { insertShadow, shadowsResponse } from '../shadows';
import { deleteFile } from '../storage';
import { HttpError, clampText, localDate, rateLimit } from '../util';

/** Fewer real answers than this and there is no pattern to read. */
const MIN_REAL_ANSWERS = 12;

interface Row {
  n: number;
  question: string;
  bridge: string;
  answer: string | null;
}

function rows(userId: string): Row[] {
  return db.prepare('SELECT n, question, bridge, answer FROM mapping_answers WHERE user_id = ? ORDER BY n').all(userId) as Row[];
}

function state(userId: string): MappingState {
  const all = rows(userId);
  const answered = all.filter((r) => r.answer !== null);
  const pending = all.find((r) => r.answer === null);
  return {
    total: TOTAL_QUESTIONS,
    answered: answered.map((r) => ({ n: r.n, question: r.question, answer: r.answer as string })),
    next: pending ? { n: pending.n, bridge: pending.bridge, question: pending.question } : null,
    profileReady: answered.length >= TOTAL_QUESTIONS,
  };
}

const working = new Map<string, Promise<void>>();

/** Makes sure the next question exists. One at a time per person. */
function ensureNext(user: UserRow): Promise<void> {
  const current = working.get(user.id);
  if (current) return current;
  const job = (async () => {
    const all = rows(user.id);
    const answered = all.filter((r) => r.answer !== null);
    if (answered.length >= TOTAL_QUESTIONS || all.some((r) => r.answer === null)) return;
    const n = answered.length + 1;
    const base = BASE_QUESTIONS[n - 1];
    let bridge = '';
    let question = base.text;
    if (n > 1) {
      try {
        const previous: QA[] = answered.map((r) => ({ n: r.n, question: r.question, answer: r.answer as string }));
        const { value } = await withAi((p) => p.mappingQuestion(buildPersonCtx(user), base, previous));
        bridge = clampText(value.bridge, 300);
        question = clampText(value.question, 700) || base.text;
      } catch (e) {
        // The base wording is always a valid question, so the flow never stops here.
        console.warn('[mapeamento] pergunta de base usada:', (e as Error).message);
      }
    }
    db.prepare('INSERT OR IGNORE INTO mapping_answers (user_id, n, question, bridge, created_at) VALUES (?, ?, ?, ?, ?)').run(user.id, n, question, bridge, nowIso());
  })().finally(() => working.delete(user.id));
  working.set(user.id, job);
  return job;
}

export const mapping = new Hono<AppEnv>();
mapping.use('*', requireUser);

mapping.get('/mapping', async (c) => {
  const user = c.get('user');
  if (user.stage === 'identidade' || user.stage === 'nascimento') throw new HttpError(409, 'Ainda falta um passo antes das perguntas.', 'passo');
  if (user.stage === 'mapeamento') await ensureNext(user);
  return c.json(state(user.id));
});

mapping.post('/mapping/answer', async (c) => {
  const user = c.get('user');
  if (user.stage !== 'mapeamento') throw new HttpError(409, 'O mapeamento já terminou.', 'passo');
  const body = await readJson(c, z.object({ n: z.number().int().min(1).max(TOTAL_QUESTIONS), answer: z.string().max(6000) }));
  const pending = rows(user.id).find((r) => r.answer === null);
  if (!pending || pending.n !== body.n) return c.json(state(user.id));
  const answer = clampText(body.answer, 4000) || NO_ANSWER;
  db.prepare('UPDATE mapping_answers SET answer = ?, answered_at = ? WHERE user_id = ? AND n = ?').run(answer, nowIso(), user.id, body.n);
  await ensureNext(user);
  return c.json(state(user.id));
});

/** Starts the twenty questions again from the first one. */
mapping.post('/mapping/restart', (c) => {
  const user = c.get('user');
  if (user.stage !== 'mapeamento') throw new HttpError(409, 'O mapeamento já terminou.', 'passo');
  db.prepare('DELETE FROM mapping_answers WHERE user_id = ?').run(user.id);
  return c.json({ ok: true });
});

/**
 * Goes back to the twenty questions after a profile that was only an example
 * (built while the AI was not connected). The example shadows stay until the new
 * profile replaces them. A real profile is never thrown away this way.
 */
mapping.post('/mapping/redo', (c) => {
  const user = c.get('user');
  if (user.stage !== 'perfil' && user.stage !== 'pronto') throw new HttpError(409, 'O mapeamento ainda está a decorrer.', 'passo');
  if (user.profile_mode !== 'demo') throw new HttpError(409, 'O teu perfil já foi feito com as tuas respostas. As sombras mudam a partir das conversas.', 'perfil_real');
  if (aiMode() !== 'claude') throw new HttpError(409, 'A inteligência artificial ainda não está ligada, por isso o resultado seria outro exemplo.', 'demo');
  db.transaction(() => {
    db.prepare('DELETE FROM mapping_answers WHERE user_id = ?').run(user.id);
    db.prepare("UPDATE users SET stage = 'mapeamento' WHERE id = ?").run(user.id);
  })();
  return c.json({ ok: true });
});

const profiling = new Map<string, Promise<void>>();

mapping.post('/mapping/profile', async (c) => {
  const user = c.get('user');
  if (user.stage !== 'mapeamento') return c.json(shadowsResponse(user));
  const answers = rows(user.id).filter((r) => r.answer !== null);
  if (answers.length < TOTAL_QUESTIONS) throw new HttpError(409, 'Ainda faltam perguntas.', 'passo');
  const real = answers.filter((r) => r.answer !== NO_ANSWER && (r.answer as string).trim().length >= 12);
  if (real.length < MIN_REAL_ANSWERS) {
    throw new HttpError(
      422,
      `Com ${real.length} respostas não dá para ver um padrão com honestidade. Recomeça as perguntas e responde a pelo menos ${MIN_REAL_ANSWERS}.`,
      'poucas_respostas',
    );
  }
  if (!rateLimit(`perfil:${user.id}`, 6, 3_600_000)) throw new HttpError(429, 'Demasiadas tentativas. Tenta de novo mais tarde.', 'limite');

  let job = profiling.get(user.id);
  if (!job) {
    job = (async () => {
      const qa: QA[] = answers.map((r) => ({ n: r.n, question: r.question, answer: r.answer as string }));
      const ctx = buildPersonCtx(user);
      let result = await withAi((p) => p.shadowProfile(ctx, qa));
      let shadows = result.value.shadows.filter((s) => s.name && s.description);
      if (shadows.length < 5) {
        // The count is checked here, in code. One more try before giving up.
        result = await withAi((p) => p.shadowProfile(ctx, qa));
        shadows = result.value.shadows.filter((s) => s.name && s.description);
      }
      if (shadows.length < 5) throw new AiError('formato', 'O perfil veio incompleto. Tenta de novo.');
      // A ritual written for the shadows being replaced would no longer describe this person.
      const today = localDate(user.tz);
      const stale = db.prepare('SELECT audio_file, image_file FROM rituals WHERE user_id = ? AND date >= ?').all(user.id, today) as {
        audio_file: string | null;
        image_file: string | null;
      }[];
      db.transaction(() => {
        db.prepare('DELETE FROM shadows WHERE user_id = ?').run(user.id);
        db.prepare('DELETE FROM rituals WHERE user_id = ? AND date >= ?').run(user.id, today);
        shadows.slice(0, 5).forEach((s, i) =>
          insertShadow(user.id, s, { status: 'ativa', origin: 'mapeamento', position: i, eventText: 'Identificada no mapeamento inicial.' }),
        );
        db.prepare("UPDATE users SET portrait = ?, profile_mode = ?, stage = 'perfil' WHERE id = ?").run(clampText(result.value.portrait, 1500), result.mode, user.id);
      })();
      for (const r of stale) {
        if (r.audio_file) deleteFile(user.id, r.audio_file);
        if (r.image_file) deleteFile(user.id, r.image_file);
      }
    })().finally(() => profiling.delete(user.id));
    profiling.set(user.id, job);
  }
  await job;
  return c.json(shadowsResponse(getUser(user.id)!));
});
