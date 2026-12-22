// Once a minute: prepare the morning ritual a little before each person's chosen
// time (08:00 by default, in their own time zone) and notify them when the time comes.
// Only people seen recently get it prepared ahead; anyone else gets theirs the moment
// they open the app, so nothing is spent on accounts that are not being used.
import { db, nowIso, type UserRow } from './db';
import { env } from './env';
import { sendPush } from './push';
import { getRitualRow, startRitual } from './ritual';
import { deleteFile } from './storage';
import { background, dateString, localParts } from './util';

const LEAD_MINUTES = 15;
const NOTIFY_WINDOW_MINUTES = 180;
const MAX_PARALLEL = 2;

let active = 0;
let ticking = false;

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
}

export async function tick(now = new Date()): Promise<{ prepared: number; notified: number }> {
  if (ticking) return { prepared: 0, notified: 0 };
  ticking = true;
  let prepared = 0;
  let notified = 0;
  try {
    const since = new Date(now.getTime() - env.ritualAutoDays * 86_400_000).toISOString();
    const users = db.prepare("SELECT * FROM users WHERE stage = 'pronto' AND ritual_enabled = 1 AND last_seen_at >= ?").all(since) as UserRow[];
    for (const user of users) {
      const lp = localParts(now, user.tz);
      const date = dateString(lp);
      const minutes = lp.hour * 60 + lp.minute;
      const target = minutesOf(user.ritual_time);
      const row = getRitualRow(user.id, date);

      if (!row && minutes >= target - LEAD_MINUTES && minutes < target + NOTIFY_WINDOW_MINUTES && active < MAX_PARALLEL) {
        active++;
        prepared++;
        void startRitual(user.id, date).finally(() => {
          active--;
        });
        continue;
      }

      if (row?.status === 'pronto' && !row.notified_at && minutes >= target) {
        db.prepare('UPDATE rituals SET notified_at = ? WHERE id = ?').run(nowIso(), row.id);
        // No notification for a ritual already opened, or one that got ready long after its time.
        if (!row.opened_at && minutes < target + NOTIFY_WINDOW_MINUTES) {
          const sent = await sendPush(user.id, {
            title: 'O teu ritual da manhã está pronto',
            body: 'Uma frase de Carl Jung, as tuas sombras à luz dela e o foco de hoje.',
            url: '/',
            tag: 'ritual',
          });
          if (sent) notified++;
        }
      }
    }
  } catch (e) {
    console.warn('[agenda] falhou:', (e as Error).message);
  } finally {
    ticking = false;
  }
  return { prepared, notified };
}

/** Voice files are only needed for a while; the text of every ritual is kept. */
function cleanOldAudio(): void {
  const before = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const rows = db.prepare('SELECT id, user_id, audio_file FROM rituals WHERE audio_file IS NOT NULL AND date < ? LIMIT 200').all(before) as {
    id: string;
    user_id: string;
    audio_file: string;
  }[];
  for (const r of rows) {
    deleteFile(r.user_id, r.audio_file);
    db.prepare('UPDATE rituals SET audio_file = NULL WHERE id = ?').run(r.id);
  }
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(nowIso());

  // Screenshots and voice notes that were uploaded but never sent with a message.
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const orphans = db.prepare('SELECT id, user_id, file FROM attachments WHERE message_id IS NULL AND created_at < ? LIMIT 200').all(dayAgo) as {
    id: string;
    user_id: string;
    file: string;
  }[];
  for (const o of orphans) {
    deleteFile(o.user_id, o.file);
    db.prepare('DELETE FROM attachments WHERE id = ?').run(o.id);
  }
}

export function startScheduler(): void {
  background(setInterval(() => void tick(), 60_000));
  background(setInterval(cleanOldAudio, 6 * 3_600_000));
  background(setTimeout(() => void tick(), 5_000));
}
