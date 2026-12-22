// Shadows, the morning ritual, the lessons and the two journals (dreams, active imagination).
import { Hono } from 'hono';
import { LESSONS } from '../../shared/content/lessons';
import type { AiMode, JournalEntry, JournalKind, LessonProgress } from '../../shared/types';
import { withAi } from '../ai';
import { parseReply } from '../ai/reply';
import { type AppEnv, requireUser } from '../auth';
import { buildPersonCtx } from '../context';
import { db, getUser, newId, nowIso } from '../db';
import { readJson, z } from '../http';
import { consolidate } from '../memory';
import { markOpened, retryRitual, ritualHistory, todayRitual } from '../ritual';
import { acceptCandidate, changeStatus, dismissCandidate, findShadowByName, shadowsResponse } from '../shadows';
import { HttpError, clampText, rateLimit } from '../util';
import { addStandaloneWork } from './chat';

export const work = new Hono<AppEnv>();
work.use('*', requireUser);

// ---------- shadows ----------

work.get('/shadows', (c) => c.json(shadowsResponse(c.get('user'))));

work.patch('/shadows/:id', async (c) => {
  const user = c.get('user');
  const body = await readJson(c, z.object({ status: z.enum(['ativa', 'em_resolucao', 'integrada']), note: z.string().max(600).optional() }));
  const freed = changeStatus(user, c.req.param('id'), body.status, clampText(body.note, 500));
  // A place among the five has opened: go and see whether another shadow is emerging.
  if (freed) void consolidate(user.id, { lookForNew: true });
  return c.json(shadowsResponse(getUser(user.id)!));
});

work.post('/shadows/:id/accept', (c) => {
  const user = c.get('user');
  acceptCandidate(user, c.req.param('id'));
  return c.json(shadowsResponse(user));
});

work.post('/shadows/:id/dismiss', (c) => {
  const user = c.get('user');
  dismissCandidate(user, c.req.param('id'));
  return c.json(shadowsResponse(user));
});

// ---------- morning ritual ----------

work.get('/ritual/today', (c) => c.json(todayRitual(c.get('user'))));

work.post('/ritual/retry', (c) => {
  const user = c.get('user');
  if (!rateLimit(`ritual:${user.id}`, 6, 3_600_000)) throw new HttpError(429, 'Demasiadas tentativas. Tenta de novo mais tarde.', 'limite');
  retryRitual(user);
  return c.json(todayRitual(user));
});

work.get('/ritual/history', (c) => c.json(ritualHistory(c.get('user').id)));

work.post('/ritual/:id/opened', (c) => {
  markOpened(c.get('user').id, c.req.param('id'));
  return c.json({ ok: true });
});

// ---------- lessons ----------

function progress(userId: string): LessonProgress {
  const rows = db.prepare('SELECT lesson_id FROM lesson_progress WHERE user_id = ?').all(userId) as { lesson_id: string }[];
  return { completed: rows.map((r) => r.lesson_id) };
}

work.get('/lessons/progress', (c) => c.json(progress(c.get('user').id)));

work.post('/lessons/:id/done', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  if (!LESSONS.some((l) => l.id === id)) throw new HttpError(404, 'Lição não encontrada.');
  db.prepare('INSERT OR IGNORE INTO lesson_progress (user_id, lesson_id, completed_at) VALUES (?, ?, ?)').run(user.id, id, nowIso());
  return c.json(progress(user.id));
});

// ---------- journals ----------

interface JournalRow {
  id: string;
  kind: string;
  title: string;
  fields_json: string;
  reflection: string;
  mode: string | null;
  created_at: string;
}

function toEntry(r: JournalRow): JournalEntry {
  let fields: Record<string, string> = {};
  try {
    fields = JSON.parse(r.fields_json) as Record<string, string>;
  } catch {
    /* an unreadable entry still lists with its title */
  }
  return { id: r.id, kind: r.kind as JournalKind, title: r.title, fields, reflection: r.reflection, mode: (r.mode as AiMode | null) ?? null, createdAt: r.created_at };
}

work.get('/journal', (c) => {
  const user = c.get('user');
  const kind = c.req.query('kind') === 'imaginacao' ? 'imaginacao' : 'sonho';
  const rows = db.prepare('SELECT * FROM journal_entries WHERE user_id = ? AND kind = ? ORDER BY created_at DESC LIMIT 60').all(user.id, kind) as JournalRow[];
  return c.json(rows.map(toEntry));
});

work.post('/journal', async (c) => {
  const user = c.get('user');
  const body = await readJson(
    c,
    z.object({ kind: z.enum(['sonho', 'imaginacao']), title: z.string().max(160), fields: z.record(z.string().max(40), z.string().max(8000)) }),
  );
  if (!rateLimit(`diario:${user.id}`, 20, 3_600_000)) throw new HttpError(429, 'Demasiados registos numa hora. Tenta de novo mais tarde.', 'limite');
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(body.fields).slice(0, 8)) {
    const value = clampText(v, 6000);
    if (value) fields[k] = value;
  }
  const main = body.kind === 'sonho' ? fields.sonho : fields.dialogo;
  if (!main) throw new HttpError(400, body.kind === 'sonho' ? 'Escreve o sonho, mesmo que seja só um fragmento.' : 'Escreve o diálogo, mesmo que tenha sido curto.');

  const { value, mode } = await withAi((p) => p.journalReflection(buildPersonCtx(user), { kind: body.kind, fields }));
  const parsed = parseReply(value);
  const reflection = [parsed.body, parsed.work?.text].filter(Boolean).join('\n\n');
  if (parsed.work) addStandaloneWork(user.id, parsed.work.kind, parsed.work.text, findShadowByName(user.id, parsed.shadowName)?.id ?? null);

  const id = newId();
  const title = clampText(body.title, 120) || main.split(/[.\n]/)[0].slice(0, 60);
  db.prepare('INSERT INTO journal_entries (id, user_id, kind, title, fields_json, reflection, mode, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    user.id,
    body.kind,
    title,
    JSON.stringify(fields),
    reflection,
    mode,
    nowIso(),
  );
  return c.json(toEntry(db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(id) as JournalRow), 201);
});

work.delete('/journal/:id', (c) => {
  const user = c.get('user');
  db.prepare('DELETE FROM journal_entries WHERE id = ? AND user_id = ?').run(c.req.param('id'), user.id);
  return c.json({ ok: true });
});
