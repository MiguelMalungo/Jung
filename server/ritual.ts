// The morning ritual. For each person and each local day, once:
//   1. code picks an authentic Jung quote from the verified library (never the model);
//   2. the model rereads the person's shadows in the light of that quote and writes a focus phrase;
//   3. the text is read aloud (when voice is available) and an image of the day is made.
import { markAngle, restingAngle, type MandalaInput, type MandalaMark } from '../shared/art/mandala';
import { computeDaySky, computeDayTone } from '../shared/astro';
import { STOIC_QUOTES, jungQuotesFor, quoteById, type Quote } from '../shared/content/quotes';
import type { AiMode, QuoteView, Ritual, RitualShadowLine, RitualTodayResponse, ShadowStatus } from '../shared/types';
import { AiError, withAi } from './ai';
import { dayToneFacts, dayToneText } from './astroText';
import { buildPersonCtx, chartOf } from './context';
import { currentShadows, db, getUser, newId, nowIso, type UserRow } from './db';
import { symbolicImage } from './media/art';
import { aiImagesReady, generateImage, speak } from './media/openai';
import { deleteFile, mediaUrl, readFile, saveFile } from './storage';
import { fold, hash32, localDate, localParts, longDatePt } from './util';

interface RitualRow {
  id: string;
  user_id: string;
  date: string;
  status: 'a_preparar' | 'pronto' | 'erro';
  quote_id: string | null;
  stoic_id: string | null;
  payload_json: string;
  audio_file: string | null;
  image_file: string | null;
  image_kind: string | null;
  mode: string | null;
  error: string | null;
  notified_at: string | null;
  opened_at: string | null;
  created_at: string;
}

interface Payload {
  reading: string;
  shadows: RitualShadowLine[];
  focus: string;
  themePhrase: string;
  astroTone: string;
  voiceText: string;
  /** What the symbolic image was drawn from. Missing in rituals made before the image was drawn live. */
  art?: MandalaInput;
}

const IMAGE_STYLE =
  'Style: dark slate background (#171A1F), thin gold (#CDAE6B) and pale teal (#9DCDD3) line work, concentric circles, the feel of an engraving or a technical blueprint, contemplative and minimal, soft grain. Square composition. No text, no letters, no numbers, no logos.';

function quoteView(q: Quote): QuoteView {
  return { id: q.id, author: q.author, text: q.text, source: q.source, ownTranslation: true };
}

export function getRitualRow(userId: string, date: string): RitualRow | undefined {
  return db.prepare('SELECT * FROM rituals WHERE user_id = ? AND date = ?').get(userId, date) as RitualRow | undefined;
}

function artSeed(userId: string, date: string): number {
  return hash32(`${userId}|${date}|arte`);
}

function skyOf(date: string, tz: string): MandalaInput['sky'] {
  const [year, month, day] = date.split('-').map(Number);
  return computeDaySky({ year, month, day }, tz);
}

/** The shadows as the image shows them: those in work at their places, the integrated ones at rest near the centre. */
function marksNow(userId: string, inWork: { status: string; position: number }[]): MandalaMark[] {
  const resting = (
    db.prepare("SELECT id FROM shadows WHERE user_id = ? AND status = 'integrada' ORDER BY updated_at DESC LIMIT 8").all(userId) as { id: string }[]
  ).map((_, i, all) => ({ status: 'integrada', angle: restingAngle(i, all.length) }));
  return [...inWork.map((s) => ({ status: s.status, angle: markAngle(s.position) })), ...resting];
}

/**
 * What the app needs to draw a ritual's symbolic image live. Rituals made before that was
 * kept get it worked out again: same seed and sky, and the shadows as the ritual listed them.
 */
function artOf(row: RitualRow, p: Payload): MandalaInput | null {
  if (row.image_kind === 'ia') return null;
  if (p.art) return p.art;
  try {
    const user = getUser(row.user_id);
    if (!user) return null;
    const places = new Map(
      (db.prepare('SELECT id, position FROM shadows WHERE user_id = ?').all(row.user_id) as { id: string; position: number }[]).map((s) => [s.id, s.position]),
    );
    return {
      seed: artSeed(row.user_id, row.date),
      marks: p.shadows.map((s, i) => ({ status: s.status, angle: markAngle(places.get(s.shadowId ?? '') ?? i) })),
      sky: skyOf(row.date, user.tz),
      photo: !!(user.photo_in_image && user.photo_file),
    };
  } catch {
    return null;
  }
}

function toRitual(row: RitualRow): Ritual | null {
  const quote = quoteById(row.quote_id);
  if (!quote || row.status !== 'pronto') return null;
  let p: Payload;
  try {
    p = JSON.parse(row.payload_json) as Payload;
  } catch {
    return null;
  }
  const stoic = quoteById(row.stoic_id);
  return {
    id: row.id,
    date: row.date,
    quote: quoteView(quote),
    stoic: stoic ? quoteView(stoic) : null,
    reading: p.reading,
    shadows: p.shadows,
    focus: p.focus,
    themePhrase: p.themePhrase,
    astroTone: p.astroTone,
    voiceText: p.voiceText,
    audioUrl: mediaUrl(row.user_id, row.audio_file),
    imageUrl: mediaUrl(row.user_id, row.image_file) ?? '',
    imageKind: row.image_kind === 'ia' ? 'ia' : 'simbolica',
    art: artOf(row, p),
    mode: (row.mode as AiMode) ?? 'demo',
    openedAt: row.opened_at,
  };
}

/** A quote this person has not had yet; when all have been used, the oldest ones come round again. */
function pickJung(user: UserRow, date: string): Quote {
  const used = (db.prepare('SELECT quote_id FROM rituals WHERE user_id = ? AND quote_id IS NOT NULL ORDER BY date DESC').all(user.id) as { quote_id: string }[]).map(
    (r) => r.quote_id,
  );
  const all = jungQuotesFor(user.gender);
  let pool = all.filter((q) => !used.includes(q.id));
  if (!pool.length) {
    const recent = new Set(used.slice(0, Math.floor(all.length / 2)));
    pool = all.filter((q) => !recent.has(q.id));
  }
  return pool[hash32(`${user.id}|${date}`) % pool.length];
}

/** A Stoic line joins roughly one morning in three. */
function pickStoic(user: UserRow, date: string): Quote | null {
  if (hash32(`${user.id}|${date}|estoico`) % 3 !== 0) return null;
  const recent = new Set(
    (db.prepare('SELECT stoic_id FROM rituals WHERE user_id = ? AND stoic_id IS NOT NULL ORDER BY date DESC LIMIT 12').all(user.id) as { stoic_id: string }[]).map(
      (r) => r.stoic_id,
    ),
  );
  const pool = STOIC_QUOTES.filter((q) => !recent.has(q.id));
  const from = pool.length ? pool : STOIC_QUOTES;
  return from[hash32(`${date}|${user.id}`) % from.length];
}

function forVoice(text: string): string {
  return text
    .replace(/\s*\[…\]\s*/g, ' ')
    .replace(/[«»]/g, '')
    .trim();
}

function sentence(s: string): string {
  const t = s.trim();
  return !t || /[.!?…]$/.test(t) ? t : `${t}.`;
}

function buildVoiceText(args: { name: string; dateLabel: string; astroTone: string; quote: Quote; stoic: Quote | null; reading: string; lines: RitualShadowLine[]; focus: string }): string {
  const parts: string[] = [];
  parts.push(`Bom dia${args.name ? `, ${args.name}` : ''}. Hoje é ${args.dateLabel}.`);
  if (args.astroTone) parts.push(sentence(args.astroTone));
  parts.push(`A frase de hoje é de Carl Jung. ${sentence(forVoice(args.quote.text))}`);
  if (args.reading) parts.push(sentence(args.reading));
  if (args.lines.length) {
    parts.push('As tuas sombras, à luz desta frase.');
    for (const l of args.lines) parts.push(`${sentence(l.name)} ${sentence(l.text)}`);
  }
  if (args.stoic) parts.push(`E, a acompanhar, ${args.stoic.author}. ${sentence(forVoice(args.stoic.text))}`);
  parts.push(`O teu foco para hoje. ${sentence(args.focus)}`);
  return parts.join('\n\n');
}

async function prepare(userId: string, date: string): Promise<void> {
  const user = getUser(userId);
  if (!user) return;
  const shadows = currentShadows(userId);
  if (!shadows.length) return;

  const existing = getRitualRow(userId, date);
  if (existing?.status === 'pronto') return;
  const id = existing?.id ?? newId();
  if (existing) {
    db.prepare("UPDATE rituals SET status = 'a_preparar', error = NULL WHERE id = ?").run(id);
  } else {
    db.prepare("INSERT INTO rituals (id, user_id, date, status, created_at) VALUES (?, ?, ?, 'a_preparar', ?)").run(id, userId, date, nowIso());
  }

  try {
    const [year, month, day] = date.split('-').map(Number);
    const quote = quoteById(existing?.quote_id) ?? pickJung(user, date);
    const stoic = pickStoic(user, date);
    const tone = computeDayTone({ year, month, day }, user.tz, chartOf(userId));
    const noon = localParts(new Date(`${date}T12:00:00Z`), 'UTC');
    const dateLabel = longDatePt(noon);
    const photo = user.photo_in_image && user.photo_file ? readFile(userId, user.photo_file) : null;

    const ctx = buildPersonCtx(user);
    const { value: draft, mode } = await withAi((p) =>
      p.ritual(ctx, {
        quote: { author: quote.author, text: quote.text, source: quote.source },
        stoic: stoic ? { author: stoic.author, text: stoic.text, source: stoic.source } : null,
        dateLabel,
        astroFacts: dayToneFacts(tone, user.tz),
        hasPhoto: !!photo,
      }),
    );

    const lines: RitualShadowLine[] = shadows.map((s) => {
      const key = fold(s.name);
      const found = draft.shadows.find((d) => fold(d.name) === key) ?? draft.shadows.find((d) => fold(d.name).includes(key) || key.includes(fold(d.name)));
      return {
        shadowId: s.id,
        name: s.name,
        status: s.status as ShadowStatus,
        text: found?.text || `Hoje, repara no momento em que ${s.name} toma a palavra.`,
      };
    });
    const focus = draft.focus || 'Hoje, vê primeiro em ti o que te irritar nos outros.';
    // The app's own sentence is the fallback, and the only source in demonstration mode.
    const astroTone = mode === 'claude' && draft.astroTone ? draft.astroTone : dayToneText(tone);
    const voiceText = buildVoiceText({ name: user.name, dateLabel, astroTone, quote, stoic, reading: draft.reading, lines, focus });

    const art: MandalaInput = { seed: artSeed(userId, date), marks: marksNow(userId, shadows), sky: skyOf(date, user.tz), photo: !!photo };
    const [audio, image] = await Promise.all([
      speak(userId, voiceText),
      (async (): Promise<{ bytes: Uint8Array; kind: 'ia' | 'simbolica' }> => {
        if (aiImagesReady() && draft.imagePrompt) {
          const made = await generateImage(userId, `${draft.imagePrompt}\n\n${IMAGE_STYLE}`, photo);
          if (made) return { bytes: made, kind: 'ia' };
        }
        return { bytes: await symbolicImage({ seed: art.seed, marks: art.marks, sky: art.sky, photo }), kind: 'simbolica' };
      })(),
    ]);

    const payload: Payload = {
      reading: draft.reading,
      shadows: lines,
      focus,
      themePhrase: draft.themePhrase || 'Tornar consciente o que está no escuro',
      astroTone,
      voiceText,
      // Without a picture file there is no portrait to show: the app then draws the image itself.
      art: art.photo && !image.bytes.length ? { ...art, photo: false } : art,
    };
    db.prepare(
      `UPDATE rituals SET status = 'pronto', quote_id = ?, stoic_id = ?, payload_json = ?, audio_file = ?, image_file = ?, image_kind = ?, mode = ?, error = NULL
       WHERE id = ?`,
    ).run(quote.id, stoic?.id ?? null, JSON.stringify(payload), audio ? saveFile(userId, 'mp3', audio) : null, image.bytes.length ? saveFile(userId, 'jpg', image.bytes) : null, image.kind, mode, id);
  } catch (e) {
    const message = e instanceof AiError ? e.message : 'Não foi possível preparar o ritual de hoje.';
    console.warn('[ritual] falhou:', (e as Error).message);
    db.prepare("UPDATE rituals SET status = 'erro', error = ? WHERE id = ?").run(message, id);
  }
}

const inFlight = new Map<string, Promise<void>>();

/** Starts preparing a ritual unless that is already under way. Resolves when it is done. */
export function startRitual(userId: string, date: string): Promise<void> {
  const key = `${userId}|${date}`;
  let p = inFlight.get(key);
  if (!p) {
    p = prepare(userId, date).finally(() => inFlight.delete(key));
    inFlight.set(key, p);
  }
  return p;
}

/**
 * The person changed whether their photograph goes into the image of the day, or changed
 * the photograph. Today's image is made again, so they see it now and not only tomorrow.
 * Only the image the app draws itself: one made by the image service costs money and stays.
 */
export async function redrawTodayImage(userId: string): Promise<void> {
  const before = getUser(userId);
  if (!before) return;
  const date = localDate(before.tz);
  // A ritual being prepared right now may have read the old choice.
  await inFlight.get(`${userId}|${date}`)?.catch(() => undefined);

  const user = getUser(userId);
  const row = getRitualRow(userId, date);
  if (!user || !row || row.status !== 'pronto' || row.image_kind === 'ia') return;
  try {
    const payload = JSON.parse(row.payload_json) as Payload;
    const art = artOf(row, payload);
    if (!art) return;
    const photo = user.photo_in_image && user.photo_file ? readFile(userId, user.photo_file) : null;
    const bytes = await symbolicImage({ seed: art.seed, marks: art.marks, sky: art.sky, photo });
    const next: Payload = { ...payload, art: { ...art, photo: !!photo && bytes.length > 0 } };
    db.prepare('UPDATE rituals SET payload_json = ?, image_file = ? WHERE id = ?').run(JSON.stringify(next), bytes.length ? saveFile(userId, 'jpg', bytes) : null, row.id);
    deleteFile(userId, row.image_file);
  } catch (e) {
    console.warn('[ritual] a imagem de hoje ficou como estava:', (e as Error).message);
  }
}

export function todayRitual(user: UserRow): RitualTodayResponse {
  if (!currentShadows(user.id).length) return { status: 'sem_perfil', ritual: null };
  const date = localDate(user.tz);
  const row = getRitualRow(user.id, date);
  if (row?.status === 'pronto') {
    const ritual = toRitual(row);
    if (ritual) return { status: 'pronto', ritual };
  }
  if (row?.status === 'erro') return { status: 'erro', ritual: null, error: row.error ?? 'Não foi possível preparar o ritual de hoje.' };
  void startRitual(user.id, date);
  return { status: 'a_preparar', ritual: null };
}

export function retryRitual(user: UserRow): void {
  const date = localDate(user.tz);
  const row = getRitualRow(user.id, date);
  if (row && row.status !== 'pronto') void startRitual(user.id, date);
}

export function ritualHistory(userId: string, limit = 30): Ritual[] {
  const rows = db.prepare("SELECT * FROM rituals WHERE user_id = ? AND status = 'pronto' ORDER BY date DESC LIMIT ?").all(userId, limit) as RitualRow[];
  return rows.map(toRitual).filter((r): r is Ritual => r !== null);
}

export function markOpened(userId: string, ritualId: string): void {
  db.prepare('UPDATE rituals SET opened_at = COALESCE(opened_at, ?) WHERE id = ? AND user_id = ?').run(nowIso(), ritualId, userId);
}
