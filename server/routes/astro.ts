// Birth data, the chart, and the tone of the day.
import { Hono } from 'hono';
import { computeChart, computeDayTone } from '../../shared/astro';
import type { Chart, DayTone } from '../../shared/astro/types';
import type { AstroToday, BirthData, BirthResponse } from '../../shared/types';
import { dayToneText } from '../astroText';
import { type AppEnv, requireUser } from '../auth';
import { chartOf } from '../context';
import { db, nowIso } from '../db';
import { searchCities, tzFor } from '../geo';
import { readJson, z } from '../http';
import { HttpError, clampText, localParts, rateLimit } from '../util';

export const astro = new Hono<AppEnv>();
astro.use('*', requireUser);

astro.get('/geo/cities', async (c) => {
  const user = c.get('user');
  const q = clampText(c.req.query('q'), 80);
  if (q.length < 2) return c.json([]);
  if (!rateLimit(`geo:${user.id}`, 240, 60_000)) throw new HttpError(429, 'Demasiados pedidos. Espera um momento.', 'limite');
  return c.json(await searchCities(q, 8));
});

function birthOf(userId: string): BirthData | null {
  const r = db.prepare('SELECT * FROM birth_data WHERE user_id = ?').get(userId) as
    | { year: number; month: number; day: number; hour: number | null; minute: number | null; place_label: string; lat: number; lon: number; tz: string }
    | undefined;
  if (!r) return null;
  return { year: r.year, month: r.month, day: r.day, hour: r.hour, minute: r.minute, placeLabel: r.place_label, lat: r.lat, lon: r.lon, tz: r.tz };
}

astro.get('/birth', (c) => {
  const user = c.get('user');
  const res: BirthResponse = { birth: birthOf(user.id), chart: chartOf(user.id) };
  return c.json(res);
});

astro.put('/birth', async (c) => {
  const user = c.get('user');
  const body = await readJson(
    c,
    z.object({
      year: z.number().int().min(1900).max(2100),
      month: z.number().int().min(1).max(12),
      day: z.number().int().min(1).max(31),
      hour: z.number().int().min(0).max(23).nullable(),
      minute: z.number().int().min(0).max(59).nullable(),
      placeLabel: z.string().min(1).max(160),
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
    }),
    'Confirma a data e o local de nascimento.',
  );
  const timeKnown = body.hour !== null && body.minute !== null;
  const hour = timeKnown ? body.hour : null;
  const minute = timeKnown ? body.minute : null;

  // The app is for adults only: a birth date under 18 stops here.
  const today = localParts(new Date(), user.tz);
  let age = today.year - body.year;
  if (today.month < body.month || (today.month === body.month && today.day < body.day)) age--;
  if (age < 0) throw new HttpError(400, 'Essa data ainda não chegou.', 'data');
  if (age < 18) throw new HttpError(403, 'A Jung é só para maiores de 18 anos.', 'idade');

  const tz = tzFor(body.lat, body.lon);
  let chart: Chart;
  try {
    chart = computeChart({ year: body.year, month: body.month, day: body.day, hour, minute, lat: body.lat, lon: body.lon, tz });
  } catch {
    throw new HttpError(400, 'Essa data não existe. Confirma o dia e o mês.', 'data');
  }
  db.prepare(
    `INSERT INTO birth_data (user_id, year, month, day, hour, minute, place_label, lat, lon, tz, chart_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET year = excluded.year, month = excluded.month, day = excluded.day, hour = excluded.hour,
       minute = excluded.minute, place_label = excluded.place_label, lat = excluded.lat, lon = excluded.lon, tz = excluded.tz,
       chart_json = excluded.chart_json, updated_at = excluded.updated_at`,
  ).run(user.id, body.year, body.month, body.day, hour, minute, clampText(body.placeLabel, 160), body.lat, body.lon, tz, JSON.stringify(chart), nowIso());
  toneCache.delete(user.id);
  const res: BirthResponse = { birth: birthOf(user.id), chart };
  return c.json(res);
});

/** Leaves the birth-data step, with or without a chart. */
astro.post('/birth/continue', (c) => {
  const user = c.get('user');
  if (user.stage === 'nascimento') db.prepare("UPDATE users SET stage = 'mapeamento' WHERE id = ?").run(user.id);
  return c.json({ ok: true });
});

const toneCache = new Map<string, { date: string; value: AstroToday }>();

export function toneFor(userId: string, tz: string): DayTone {
  const p = localParts(new Date(), tz);
  return computeDayTone({ year: p.year, month: p.month, day: p.day }, tz, chartOf(userId));
}

astro.get('/astro/today', (c) => {
  const user = c.get('user');
  const p = localParts(new Date(), user.tz);
  const date = `${p.year}-${p.month}-${p.day}`;
  const cached = toneCache.get(user.id);
  if (cached && cached.date === date) return c.json(cached.value);
  const tone = toneFor(user.id, user.tz);
  const value: AstroToday = { tone, text: dayToneText(tone) };
  toneCache.set(user.id, { date, value });
  return c.json(value);
});
