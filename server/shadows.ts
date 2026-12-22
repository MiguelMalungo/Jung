// The five shadows: at most five in work at any time, each one active or being
// resolved. Marking one as integrated frees its place, and a shadow that emerges from
// the conversations can take it. Nothing here is ever a closed diagnosis.
import type { AiMode, Shadow, ShadowEvent, ShadowsResponse, ShadowStatus } from '../shared/types';
import type { NewShadow } from './ai/types';
import { currentShadows, db, newId, nowIso, type ShadowRow, type UserRow } from './db';
import { HttpError, fold } from './util';

export const MAX_CURRENT = 5;

const STATUS_PT: Record<string, string> = {
  ativa: 'ativa',
  em_resolucao: 'em resolução',
  integrada: 'integrada',
  candidata: 'a emergir',
  arquivada: 'posta de lado',
};

export function toShadow(r: ShadowRow): Shadow {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    evidence: r.evidence,
    trigger: r.trigger,
    projection: r.projection,
    gold: r.gold,
    status: r.status as ShadowStatus,
    origin: r.origin === 'emergente' ? 'emergente' : 'mapeamento',
    position: r.position,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function addEvent(userId: string, shadowId: string, kind: ShadowEvent['kind'], text: string): void {
  db.prepare('INSERT INTO shadow_events (id, shadow_id, user_id, kind, text, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    newId(),
    shadowId,
    userId,
    kind,
    text,
    nowIso(),
  );
}

function freePosition(userId: string): number {
  const used = new Set(currentShadows(userId).map((s) => s.position));
  for (let i = 0; i < MAX_CURRENT; i++) if (!used.has(i)) return i;
  return 0;
}

export function insertShadow(
  userId: string,
  s: NewShadow,
  opts: { status: 'ativa' | 'candidata'; origin: 'mapeamento' | 'emergente'; position?: number; eventText: string },
): string {
  const id = newId();
  const now = nowIso();
  db.prepare(
    `INSERT INTO shadows (id, user_id, name, description, evidence, trigger, projection, gold, status, origin, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, userId, s.name, s.description, s.evidence, s.trigger, s.projection, s.gold, opts.status, opts.origin, opts.position ?? 0, now, now);
  addEvent(userId, id, 'criada', opts.eventText);
  return id;
}

function ownShadow(userId: string, id: string): ShadowRow {
  const row = db.prepare('SELECT * FROM shadows WHERE id = ? AND user_id = ?').get(id, userId) as ShadowRow | undefined;
  if (!row) throw new HttpError(404, 'Sombra não encontrada.');
  return row;
}

export function findShadowByName(userId: string, name: string | null | undefined): ShadowRow | undefined {
  if (!name) return undefined;
  const key = fold(name).replace(/^(o|a|os|as)\s+/, '');
  const rows = db.prepare("SELECT * FROM shadows WHERE user_id = ? AND status != 'arquivada'").all(userId) as ShadowRow[];
  return rows.find((r) => fold(r.name).replace(/^(o|a|os|as)\s+/, '') === key);
}

/** Adds a dated note and keeps only the most recent ones. */
export function appendNote(shadow: ShadowRow, note: string): void {
  const stamp = nowIso().slice(0, 10);
  const lines = [...shadow.notes.split('\n').filter(Boolean), `${stamp}: ${note.replace(/\s+/g, ' ').trim()}`].slice(-5);
  db.prepare('UPDATE shadows SET notes = ?, updated_at = ? WHERE id = ?').run(lines.join('\n'), nowIso(), shadow.id);
  addEvent(shadow.user_id, shadow.id, 'nota', note.replace(/\s+/g, ' ').trim());
}

/**
 * Changes the state of a shadow. Returns true when a place among the five was freed,
 * so the caller can go and look for a shadow that may be emerging.
 */
export function changeStatus(user: UserRow, shadowId: string, status: 'ativa' | 'em_resolucao' | 'integrada', note: string): boolean {
  const row = ownShadow(user.id, shadowId);
  if (!['ativa', 'em_resolucao', 'integrada'].includes(row.status)) throw new HttpError(409, 'Esta sombra ainda não está em trabalho.');
  if (row.status === status) return false;

  const reopening = row.status === 'integrada';
  let position = row.position;
  if (reopening) {
    if (currentShadows(user.id).length >= MAX_CURRENT) {
      throw new HttpError(409, 'Já tens cinco sombras em trabalho. Marca uma como integrada antes de reabrir esta.', 'cheio');
    }
    position = freePosition(user.id);
  }
  db.prepare('UPDATE shadows SET status = ?, position = ?, updated_at = ? WHERE id = ?').run(status, position, nowIso(), row.id);
  const text = `Passou de ${STATUS_PT[row.status]} para ${STATUS_PT[status]}.${note ? ` ${note}` : ''}`;
  addEvent(user.id, row.id, 'estado', text);
  return status === 'integrada';
}

export function acceptCandidate(user: UserRow, shadowId: string): void {
  const row = ownShadow(user.id, shadowId);
  if (row.status !== 'candidata') throw new HttpError(409, 'Esta sombra já não está por decidir.');
  if (currentShadows(user.id).length >= MAX_CURRENT) {
    throw new HttpError(409, 'Já tens cinco sombras em trabalho. Para acolher esta, marca primeiro uma como integrada.', 'cheio');
  }
  db.prepare("UPDATE shadows SET status = 'ativa', position = ?, updated_at = ? WHERE id = ?").run(freePosition(user.id), nowIso(), row.id);
  addEvent(user.id, row.id, 'substituicao', 'Entrou para as cinco sombras em trabalho.');
}

export function dismissCandidate(user: UserRow, shadowId: string): void {
  const row = ownShadow(user.id, shadowId);
  if (row.status !== 'candidata') throw new HttpError(409, 'Esta sombra já não está por decidir.');
  db.prepare("UPDATE shadows SET status = 'arquivada', updated_at = ? WHERE id = ?").run(nowIso(), row.id);
  addEvent(user.id, row.id, 'estado', 'Posta de lado: não te reconheceste nela.');
}

export function shadowsResponse(user: UserRow): ShadowsResponse {
  const all = db.prepare("SELECT * FROM shadows WHERE user_id = ? AND status != 'arquivada' ORDER BY position, created_at").all(user.id) as ShadowRow[];
  const events = db
    .prepare('SELECT id, shadow_id, kind, text, created_at FROM shadow_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 60')
    .all(user.id) as { id: string; shadow_id: string; kind: ShadowEvent['kind']; text: string; created_at: string }[];
  return {
    portrait: user.portrait,
    current: all.filter((s) => s.status === 'ativa' || s.status === 'em_resolucao').map(toShadow),
    integrated: all
      .filter((s) => s.status === 'integrada')
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map(toShadow),
    candidates: all.filter((s) => s.status === 'candidata').map(toShadow),
    events: events.map((e) => ({ id: e.id, shadowId: e.shadow_id, kind: e.kind, text: e.text, createdAt: e.created_at })),
    mode: (user.profile_mode as AiMode | null) ?? null,
  };
}
