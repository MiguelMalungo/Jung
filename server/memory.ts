// Long-term memory. Every few messages, and whenever a place among the five shadows
// opens up, the recent conversations are distilled into: an updated summary of the
// person, short notes on the shadows that came up, and, when the evidence repeats,
// a new shadow that may be emerging.
import { withAi } from './ai';
import { buildPersonCtx } from './context';
import { currentShadows, db, getUser, nowIso } from './db';
import { MAX_CURRENT, appendNote, findShadowByName, insertShadow } from './shadows';
import { fold } from './util';

export const CONSOLIDATE_EVERY = 8;

const running = new Set<string>();

function recentTranscript(userId: string, count: number): string {
  const rows = db
    .prepare('SELECT role, text, context, created_at FROM messages WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, count) as { role: string; text: string; context: string; created_at: string }[];
  return rows
    .reverse()
    .map((m) => `${m.role === 'user' ? 'Pessoa' : 'App'} (${m.created_at.slice(0, 10)}): ${m.text.slice(0, 1200)}`)
    .join('\n');
}

function mappingMaterial(userId: string): string {
  const rows = db
    .prepare('SELECT n, question, answer FROM mapping_answers WHERE user_id = ? AND answer IS NOT NULL ORDER BY n')
    .all(userId) as { n: number; question: string; answer: string }[];
  if (!rows.length) return '';
  return `Respostas do mapeamento inicial:\n${rows.map((r) => `${r.n}. ${r.question}\n→ ${r.answer.slice(0, 900)}`).join('\n')}`;
}

/**
 * Runs in the background; failures are logged and never reach the person.
 * `lookForNew` is set when a place among the five has just been freed.
 */
export async function consolidate(userId: string, opts: { lookForNew?: boolean } = {}): Promise<void> {
  if (running.has(userId)) return;
  running.add(userId);
  try {
    const user = getUser(userId);
    if (!user) return;
    const openSlot = currentShadows(userId).length < MAX_CURRENT;
    const pendingCandidates = (db.prepare("SELECT COUNT(*) AS n FROM shadows WHERE user_id = ? AND status = 'candidata'").get(userId) as { n: number }).n;
    const wantCandidate = openSlot && pendingCandidates === 0;

    const count = Math.min(40, Math.max(12, user.msgs_since_consolidation * 2 + 4));
    let transcript = recentTranscript(userId, count);
    if (!transcript && !opts.lookForNew) return;
    // With little conversation to go on, the mapping answers are the other source for an emerging shadow.
    if (wantCandidate && transcript.length < 1500) transcript = [mappingMaterial(userId), transcript].filter(Boolean).join('\n\n');
    if (!transcript) return;

    const ctx = buildPersonCtx(user);
    const known = (db.prepare('SELECT name FROM shadows WHERE user_id = ?').all(userId) as { name: string }[]).map((k) => k.name);
    const { value } = await withAi((p) =>
      p.consolidate(ctx, { previousSummary: user.memory_summary, transcript, openSlot: wantCandidate, knownNames: known }),
    );

    db.prepare('UPDATE users SET memory_summary = ?, msgs_since_consolidation = 0 WHERE id = ?').run(
      (value.summary || user.memory_summary).slice(0, 3000),
      userId,
    );

    for (const n of value.shadowNotes) {
      const shadow = findShadowByName(userId, n.name);
      if (shadow && n.note) appendNote(shadow, n.note.slice(0, 300));
    }

    if (wantCandidate && value.candidate && value.candidate.name && value.candidate.description) {
      const key = fold(value.candidate.name);
      if (!known.some((k) => fold(k) === key)) {
        insertShadow(userId, value.candidate, {
          status: 'candidata',
          origin: 'emergente',
          eventText: 'Começou a aparecer nas tuas conversas.',
        });
      }
    }
  } catch (e) {
    console.warn('[memória] não foi possível consolidar:', (e as Error).message);
  } finally {
    running.delete(userId);
  }
}

/** Counts one more message from the person and consolidates when it is time. */
export function noteUserMessage(userId: string): void {
  db.prepare('UPDATE users SET msgs_since_consolidation = msgs_since_consolidation + 1, last_seen_at = ? WHERE id = ?').run(nowIso(), userId);
  const user = getUser(userId);
  if (user && user.msgs_since_consolidation >= CONSOLIDATE_EVERY) void consolidate(userId);
}
