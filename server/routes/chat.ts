// The conversation: text, screenshots of chats, voice notes and trigger records in;
// always one concrete piece of work out.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { streamSSE } from 'hono/streaming';
import type { AiMode, Attachment, ChatContext, ChatMessage, ChatStreamEvent, WorkItem, WorkKind } from '../../shared/types';
import { AiError, withAi } from '../ai';
import { parseReply, visibleText } from '../ai/reply';
import type { HistoryTurn } from '../ai/types';
import { type AppEnv, hasPlan, requireUser } from '../auth';
import { buildPersonCtx } from '../context';
import { db, newId, nowIso } from '../db';
import { env } from '../env';
import { readJson, z } from '../http';
import { screenshotJpeg } from '../media/images';
import { transcribe } from '../media/openai';
import { noteUserMessage } from '../memory';
import { riskHint } from '../safety';
import { addEvent, findShadowByName } from '../shadows';
import { extForAudioMime, mediaUrl, readFile, saveFile } from '../storage';
import { HttpError, clampText, rateLimit } from '../util';

const HISTORY_TURNS = 24;
const IMAGES_WITHIN_LAST = 6;

interface MessageRow {
  id: string;
  user_id: string;
  role: 'user' | 'assistant';
  text: string;
  context: string;
  mode: string | null;
  crisis: number;
  created_at: string;
}

interface AttachmentRow {
  id: string;
  user_id: string;
  kind: string;
  file: string;
  mime: string;
  transcript: string | null;
  message_id: string | null;
}

interface WorkRow {
  id: string;
  user_id: string;
  message_id: string | null;
  kind: string;
  text: string;
  shadow_id: string | null;
  status: string;
  response: string | null;
  created_at: string;
  done_at: string | null;
  shadow_name?: string | null;
}

function toAttachment(a: AttachmentRow): Attachment {
  return { id: a.id, kind: a.kind === 'audio' ? 'audio' : 'image', url: mediaUrl(a.user_id, a.file) as string, transcript: a.transcript };
}

export function toWork(w: WorkRow): WorkItem {
  return {
    id: w.id,
    kind: w.kind as WorkKind,
    text: w.text,
    shadowId: w.shadow_id,
    shadowName: w.shadow_name ?? null,
    status: w.status as WorkItem['status'],
    response: w.response,
    createdAt: w.created_at,
    doneAt: w.done_at,
  };
}

const WORK_SELECT = 'SELECT w.*, s.name AS shadow_name FROM work_items w LEFT JOIN shadows s ON s.id = w.shadow_id';

function inList(ids: string[]): string {
  return ids.map(() => '?').join(',');
}

function toMessages(userId: string, rows: MessageRow[]): ChatMessage[] {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const atts = db.prepare(`SELECT * FROM attachments WHERE user_id = ? AND message_id IN (${inList(ids)}) ORDER BY created_at`).all(userId, ...ids) as AttachmentRow[];
  const works = db.prepare(`${WORK_SELECT} WHERE w.user_id = ? AND w.message_id IN (${inList(ids)})`).all(userId, ...ids) as WorkRow[];
  return rows.map((m) => {
    const work = works.find((w) => w.message_id === m.id);
    return {
      id: m.id,
      role: m.role,
      text: m.text,
      context: m.context as ChatContext,
      attachments: atts.filter((a) => a.message_id === m.id).map(toAttachment),
      work: work ? toWork(work) : null,
      mode: (m.mode as AiMode | null) ?? null,
      crisis: !!m.crisis,
      createdAt: m.created_at,
    };
  });
}

/** What the model is shown of the recent conversation. Older turns live on in the memory summary. */
function buildHistory(userId: string): HistoryTurn[] {
  const rows = (db.prepare('SELECT * FROM messages WHERE user_id = ? ORDER BY created_at DESC LIMIT ?').all(userId, HISTORY_TURNS) as MessageRow[]).reverse();
  while (rows.length && rows[0].role !== 'user') rows.shift();
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const atts = db.prepare(`SELECT * FROM attachments WHERE user_id = ? AND message_id IN (${inList(ids)}) ORDER BY created_at`).all(userId, ...ids) as AttachmentRow[];
  const works = db.prepare(`${WORK_SELECT} WHERE w.user_id = ? AND w.message_id IN (${inList(ids)})`).all(userId, ...ids) as WorkRow[];

  return rows.map((m, i) => {
    const mine = atts.filter((a) => a.message_id === m.id);
    let text = m.text;
    if (m.role === 'assistant') {
      // Rebuilt in the exact format the model is asked to write, so it keeps to it.
      const w = works.find((x) => x.message_id === m.id);
      if (w) text += `\n---TRABALHO:${w.kind}---\n${w.text}${w.shadow_name ? `\n---SOMBRA:${w.shadow_name}---` : ''}`;
      return { role: 'assistant' as const, text };
    }
    for (const a of mine.filter((x) => x.kind === 'audio')) {
      text += a.transcript ? `\n[Nota de voz, transcrita]: ${a.transcript}` : '\n[Enviou uma nota de voz que não foi possível transcrever.]';
    }
    const pictures = mine.filter((x) => x.kind === 'image');
    if (!pictures.length) return { role: 'user' as const, text };
    if (i < rows.length - IMAGES_WITHIN_LAST) {
      return { role: 'user' as const, text: `${text}\n[Enviou ${pictures.length === 1 ? 'uma captura de ecrã' : `${pictures.length} capturas de ecrã`} com esta mensagem.]`.trim() };
    }
    const images = pictures.map((p) => readFile(userId, p.file)).filter((b): b is Uint8Array => b !== null);
    return { role: 'user' as const, text, images };
  });
}

function messagesInLastDay(userId: string): number {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  return (db.prepare("SELECT COUNT(*) AS n FROM messages WHERE user_id = ? AND role = 'user' AND created_at >= ?").get(userId, since) as { n: number }).n;
}

export function dailyLimit(user: Parameters<typeof hasPlan>[0]): number {
  return hasPlan(user) ? env.dailyMessagesPaid : env.dailyMessagesFree;
}

export { messagesInLastDay };

export const chat = new Hono<AppEnv>();
chat.use('*', requireUser);

chat.get('/chat/messages', (c) => {
  const user = c.get('user');
  const before = c.req.query('before');
  const limit = 40;
  const rows = (
    before
      ? db.prepare('SELECT * FROM messages WHERE user_id = ? AND created_at < ? ORDER BY created_at DESC LIMIT ?').all(user.id, before, limit + 1)
      : db.prepare('SELECT * FROM messages WHERE user_id = ? ORDER BY created_at DESC LIMIT ?').all(user.id, limit + 1)
  ) as MessageRow[];
  const hasMore = rows.length > limit;
  return c.json({ messages: toMessages(user.id, rows.slice(0, limit).reverse()), hasMore });
});

const busy = new Set<string>();

chat.post('/chat/messages', async (c) => {
  const user = c.get('user');
  if (user.stage !== 'pronto') throw new HttpError(409, 'Termina primeiro o mapeamento das tuas sombras.', 'passo');
  const body = await readJson(
    c,
    z.object({
      text: z.string().max(8000),
      context: z.enum(['conversa', 'gatilho', 'sonho', 'imaginacao']).optional(),
      attachmentIds: z.array(z.string().max(40)).max(4).optional(),
    }),
  );
  const text = clampText(body.text, 6000);
  const context: ChatContext = body.context ?? 'conversa';
  const ids = [...new Set(body.attachmentIds ?? [])];
  const attachments = ids.length
    ? (db.prepare(`SELECT * FROM attachments WHERE user_id = ? AND message_id IS NULL AND id IN (${inList(ids)})`).all(user.id, ...ids) as AttachmentRow[])
    : [];
  if (!text && !attachments.length) throw new HttpError(400, 'Escreve alguma coisa ou junta uma captura.');

  const limit = dailyLimit(user);
  if (messagesInLastDay(user.id) >= limit) {
    throw new HttpError(429, `Chegaste ao limite de ${limit} mensagens em 24 horas. O trabalho que já tens em aberto continua aqui.`, 'limite');
  }
  if (busy.has(user.id)) throw new HttpError(409, 'Ainda estou a responder à tua mensagem anterior.', 'ocupado');
  busy.add(user.id);

  const userMessageId = newId();
  db.transaction(() => {
    db.prepare("INSERT INTO messages (id, user_id, role, text, context, created_at) VALUES (?, ?, 'user', ?, ?, ?)").run(userMessageId, user.id, text, context, nowIso());
    for (const a of attachments) db.prepare('UPDATE attachments SET message_id = ? WHERE id = ?').run(userMessageId, a.id);
  })();
  noteUserMessage(user.id);

  return streamSSE(c, async (stream) => {
    const send = async (event: ChatStreamEvent): Promise<void> => {
      if (stream.aborted || stream.closed) return;
      try {
        await stream.writeSSE({ data: JSON.stringify(event) });
      } catch {
        /* the person left; the reply is still saved below */
      }
    };
    try {
      const [userMessage] = toMessages(user.id, [db.prepare('SELECT * FROM messages WHERE id = ?').get(userMessageId) as MessageRow]);
      await send({ type: 'user', message: userMessage });

      const history = buildHistory(user.id);
      const said = history.length ? history[history.length - 1].text : text;
      const hint = riskHint(said);
      const ctx = buildPersonCtx(user);

      let raw = '';
      let shown = '';
      const { value, mode } = await withAi((p) => {
        raw = '';
        return p.chat(ctx, { history, context, riskHint: hint }, (delta) => {
          raw += delta;
          const visible = visibleText(raw);
          if (visible.length > shown.length && visible.startsWith(shown)) {
            const piece = visible.slice(shown.length);
            shown = visible;
            void send({ type: 'delta', text: piece });
          }
        });
      });

      const parsed = parseReply(value);
      const crisis = parsed.crisis || (mode === 'demo' && hint);
      const shadow = findShadowByName(user.id, parsed.shadowName);
      const replyId = newId();
      // One millisecond later than "now" at least, so the reply always sorts after the message it answers.
      const at = new Date(Math.max(Date.now(), Date.parse(userMessage.createdAt) + 1)).toISOString();
      db.transaction(() => {
        db.prepare("INSERT INTO messages (id, user_id, role, text, context, mode, crisis, created_at) VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?)").run(
          replyId,
          user.id,
          parsed.body || 'Não consegui formular uma resposta. Diz-me outra vez, por outras palavras.',
          context,
          mode,
          crisis ? 1 : 0,
          at,
        );
        if (parsed.work) {
          db.prepare('INSERT INTO work_items (id, user_id, message_id, kind, text, shadow_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
            newId(),
            user.id,
            replyId,
            parsed.work.kind,
            parsed.work.text.slice(0, 1200),
            shadow?.id ?? null,
            at,
          );
        }
      })();
      const [reply] = toMessages(user.id, [db.prepare('SELECT * FROM messages WHERE id = ?').get(replyId) as MessageRow]);
      await send({ type: 'done', message: reply });
    } catch (e) {
      console.warn('[conversa] falhou:', (e as Error).message);
      await send({ type: 'error', message: e instanceof AiError ? e.message : 'Não consegui responder agora. A tua mensagem ficou guardada; tenta de novo daqui a pouco.' });
    } finally {
      busy.delete(user.id);
    }
  });
});

chat.post(
  '/uploads',
  bodyLimit({ maxSize: 16 * 1024 * 1024, onError: (c) => c.json({ error: 'O ficheiro é demasiado grande (máximo 16 MB).' }, 413) }),
  async (c) => {
    const user = c.get('user');
    if (!rateLimit(`upload:${user.id}`, 60, 3_600_000)) throw new HttpError(429, 'Demasiados envios numa hora. Tenta de novo mais tarde.', 'limite');
    const form = await c.req.parseBody();
    const file = form.file;
    if (!(file instanceof File)) throw new HttpError(400, 'Falta o ficheiro.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const id = newId();
    let row: { kind: string; file: string; mime: string; size: number; transcript: string | null };

    if (form.kind === 'audio') {
      if (bytes.length < 800) throw new HttpError(400, 'A gravação ficou vazia. Tenta outra vez.');
      const ext = extForAudioMime(file.type || 'audio/mp4');
      const seconds = Math.min(600, Math.max(0, Number(form.seconds) || 0));
      row = {
        kind: 'audio',
        file: saveFile(user.id, ext, bytes),
        mime: file.type || 'audio/mp4',
        size: bytes.length,
        transcript: await transcribe(user.id, bytes, `nota.${ext}`, seconds),
      };
    } else {
      let jpeg: Uint8Array;
      try {
        jpeg = await screenshotJpeg(bytes);
      } catch {
        throw new HttpError(400, 'Não foi possível ler essa imagem. Experimenta um JPEG ou PNG.');
      }
      row = { kind: 'image', file: saveFile(user.id, 'jpg', jpeg), mime: 'image/jpeg', size: jpeg.length, transcript: null };
    }
    db.prepare('INSERT INTO attachments (id, user_id, kind, file, mime, bytes, transcript, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      id,
      user.id,
      row.kind,
      row.file,
      row.mime,
      row.size,
      row.transcript,
      nowIso(),
    );
    return c.json(toAttachment({ id, user_id: user.id, kind: row.kind, file: row.file, mime: row.mime, transcript: row.transcript, message_id: null }), 201);
  },
);

// ---------- the work that came out of the conversations ----------

chat.get('/work', (c) => {
  const user = c.get('user');
  const status = c.req.query('status') === 'feito' ? 'feito' : 'aberto';
  const order = status === 'feito' ? 'w.done_at DESC' : 'w.created_at DESC';
  const rows = db.prepare(`${WORK_SELECT} WHERE w.user_id = ? AND w.status = ? ORDER BY ${order} LIMIT 30`).all(user.id, status) as WorkRow[];
  return c.json(rows.map(toWork));
});

chat.patch('/work/:id', async (c) => {
  const user = c.get('user');
  const body = await readJson(c, z.object({ status: z.enum(['aberto', 'feito', 'saltado']), response: z.string().max(4000).optional() }));
  const row = db.prepare(`${WORK_SELECT} WHERE w.id = ? AND w.user_id = ?`).get(c.req.param('id'), user.id) as WorkRow | undefined;
  if (!row) throw new HttpError(404, 'Não encontrei esse trabalho.');
  const response = body.response !== undefined ? clampText(body.response, 3000) : row.response;
  db.prepare('UPDATE work_items SET status = ?, response = ?, done_at = ? WHERE id = ?').run(body.status, response, body.status === 'aberto' ? null : nowIso(), row.id);
  if (body.status === 'feito' && row.status !== 'feito' && row.shadow_id) {
    addEvent(user.id, row.shadow_id, 'trabalho', `Trabalho feito: ${row.text.slice(0, 200)}`);
  }
  const updated = db.prepare(`${WORK_SELECT} WHERE w.id = ?`).get(row.id) as WorkRow;
  return c.json(toWork(updated));
});

/** Used by the dream journal and the active imagination sessions to file the work they produce. */
export function addStandaloneWork(userId: string, kind: WorkKind, text: string, shadowId: string | null): void {
  db.prepare('INSERT INTO work_items (id, user_id, message_id, kind, text, shadow_id, created_at) VALUES (?, ?, NULL, ?, ?, ?, ?)').run(
    newId(),
    userId,
    kind,
    text.slice(0, 1200),
    shadowId,
    nowIso(),
  );
}
