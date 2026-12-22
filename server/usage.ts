// Cost log. Every paid call is written here with its estimated cost in US dollars,
// so real numbers can replace the estimates after the first weeks.
import { db, nowIso } from './db';

/** US dollars per million tokens: [input, output]. Checked on 21 Dec 2026. */
const CLAUDE_PRICES: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-fable-5-2': [8, 40],
  'claude-opus-5': [5, 25],
  'claude-opus-4-8': [5, 25],
  'claude-sonnet-5': [2, 10],
};

export interface ClaudeUsage {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

function insert(row: {
  userId: string | null;
  kind: string;
  provider: string;
  model: string;
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
  units?: number;
  cost: number;
}): void {
  try {
    db.prepare(
      `INSERT INTO usage_events (user_id, kind, provider, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, units, cost_usd, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      row.userId,
      row.kind,
      row.provider,
      row.model,
      row.input ?? 0,
      row.output ?? 0,
      row.cacheRead ?? 0,
      row.cacheWrite ?? 0,
      row.units ?? 0,
      row.cost,
      nowIso(),
    );
  } catch (e) {
    console.warn('[usage] registo falhou:', (e as Error).message);
  }
}

export function logClaude(userId: string | null, kind: string, model: string, usage: ClaudeUsage | null | undefined): void {
  if (!usage) return;
  const [pin, pout] = CLAUDE_PRICES[model] ?? CLAUDE_PRICES['claude-opus-5-5'];
  const input = usage.input_tokens ?? 0;
  const output = usage.output_tokens ?? 0;
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const cost = (input * pin + cacheRead * pin * 0.05 + cacheWrite * pin * 1.25 + output * pout) / 1_000_000;
  insert({ userId, kind, provider: 'anthropic', model, input, output, cacheRead, cacheWrite, cost });
}

/** Voice: estimated from the number of characters read aloud. */
export function logSpeech(userId: string | null, model: string, chars: number): void {
  const perChar = model.startsWith('tts-1-hd') ? 30 / 1e6 : model.startsWith('tts-1') ? 15 / 1e6 : 17 / 1e6;
  insert({ userId, kind: 'voz', provider: 'openai', model, units: chars, cost: chars * perChar });
}

/** Transcription: billed by the minute. */
export function logTranscription(userId: string | null, model: string, seconds: number): void {
  const perMinute = model.includes('mini') ? 0.003 : 0.006;
  insert({ userId, kind: 'transcricao', provider: 'openai', model, units: seconds, cost: (seconds / 60) * perMinute });
}

export function logImage(userId: string | null, model: string, quality: string): void {
  const cost = quality === 'low' ? 0.006 : quality === 'high' ? 0.211 : 0.053;
  insert({ userId, kind: 'imagem', provider: 'openai', model, units: 1, cost });
}

export function usageSummary(days: number, userId?: string): { totalUsd: number; byKind: { kind: string; calls: number; usd: number }[] } {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = (
    userId
      ? db.prepare('SELECT kind, COUNT(*) AS calls, SUM(cost_usd) AS usd FROM usage_events WHERE created_at >= ? AND user_id = ? GROUP BY kind ORDER BY usd DESC').all(since, userId)
      : db.prepare('SELECT kind, COUNT(*) AS calls, SUM(cost_usd) AS usd FROM usage_events WHERE created_at >= ? GROUP BY kind ORDER BY usd DESC').all(since)
  ) as { kind: string; calls: number; usd: number }[];
  return { totalUsd: rows.reduce((s, r) => s + (r.usd ?? 0), 0), byKind: rows.map((r) => ({ ...r, usd: r.usd ?? 0 })) };
}

export function usagePerUser(days: number): { email: string; usd: number; calls: number }[] {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  return db
    .prepare(
      `SELECT COALESCE(u.email, '(sistema)') AS email, SUM(e.cost_usd) AS usd, COUNT(*) AS calls
       FROM usage_events e LEFT JOIN users u ON u.id = e.user_id
       WHERE e.created_at >= ? GROUP BY e.user_id ORDER BY usd DESC LIMIT 100`,
    )
    .all(since) as { email: string; usd: number; calls: number }[];
}
