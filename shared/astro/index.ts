// Astrology engine: natal charts and the tone of a day.
// Pure and isomorphic: depends only on astronomy-engine and the built-in Intl.

import { MakeTime, SiderealTime, e_tilt } from 'astronomy-engine';
import type { AstroTime } from 'astronomy-engine';
import { moonPhaseFrom, natalAspects, skyAspects, transitAspects } from './aspects';
import type { Point } from './aspects';
import { BODY_IDS, TRANSIT_IDS, bodyLongitude, isRetrograde, norm360, signOf } from './ephemeris';
import { houseOf, housesFromRamc } from './houses';
import type { Houses } from './houses';
import { isCivilDate, zonedTimeToUtc } from './time';
import type { BirthInput, BodyId, BodyPosition, Chart, DayTone } from './types';

export type * from './types';
export { utcToLocal, zonedTimeToUtc } from './time';
export {
  ASPECT_NAMES_PT,
  BODY_NAMES_PT,
  MOON_PHASE_NAMES_PT,
  POINT_NAMES_PT,
  SIGN_NAMES_PT,
  formatPosition,
} from './labels';

function assertCivilDate(year: number, month: number, day: number): void {
  if (!isCivilDate(year, month, day)) {
    throw new RangeError(`Invalid calendar date: ${year}-${month}-${day}`);
  }
}

/** Angles and houses for an instant and a place on Earth (degrees, north and east positive). */
function housesAt(time: AstroTime, lat: number, lon: number): Houses {
  // Greenwich apparent sidereal time (hours) plus east longitude = local apparent sidereal time.
  const ramc = norm360(SiderealTime(time) * 15 + lon);
  return housesFromRamc(ramc, e_tilt(time).tobl, lat);
}

/**
 * Where the Sun, the Moon and the planets are at local noon of a civil day: enough to draw
 * that day's sky. Longitudes are rounded to a hundredth of a degree.
 */
export function computeDaySky(date: { year: number; month: number; day: number }, tz: string): { id: BodyId; lon: number; retrograde: boolean }[] {
  const { year, month, day } = date;
  assertCivilDate(year, month, day);
  const noon = MakeTime(zonedTimeToUtc(year, month, day, 12, 0, tz));
  return TRANSIT_IDS.map((id) => ({
    id,
    lon: Math.round(bodyLongitude(id, noon) * 100) / 100,
    retrograde: id !== 'sun' && id !== 'moon' && isRetrograde(id, noon),
  }));
}

function moonSignAt(instant: Date): number {
  return signOf(bodyLongitude('moon', MakeTime(instant)));
}

/**
 * Computes a natal chart.
 *
 * With `hour` and `minute` null the chart is cast for local noon and carries no angles,
 * houses or aspects to the angles.
 */
export function computeChart(input: BirthInput): Chart {
  const { year, month, day, lat, lon, tz } = input;
  assertCivilDate(year, month, day);
  if (!Number.isFinite(lat) || Math.abs(lat) > 90) throw new RangeError(`Invalid latitude: ${lat}`);
  if (!Number.isFinite(lon) || Math.abs(lon) > 180) throw new RangeError(`Invalid longitude: ${lon}`);

  const timeKnown = input.hour != null && input.minute != null;
  const hour = timeKnown ? (input.hour as number) : 12;
  const minute = timeKnown ? (input.minute as number) : 0;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    throw new RangeError(`Invalid time of day: ${hour}:${minute}`);
  }

  const instant = zonedTimeToUtc(year, month, day, hour, minute, tz);
  const time = MakeTime(instant);
  const houses = timeKnown ? housesAt(time, lat, lon) : null;

  const bodies: BodyPosition[] = BODY_IDS.map((id) => {
    const bodyLon = bodyLongitude(id, time);
    const sign = signOf(bodyLon);
    return {
      id,
      lon: bodyLon,
      sign,
      degree: bodyLon - sign * 30,
      retrograde: isRetrograde(id, time),
      house: houses ? houseOf(bodyLon, houses.cusps) : null,
    };
  });

  const points: Point[] = bodies.map(({ id, lon: bodyLon }) => ({ id, lon: bodyLon }));
  if (houses) {
    points.push({ id: 'asc', lon: houses.asc }, { id: 'mc', lon: houses.mc });
  }

  const sun = bodies[0]!;
  const moon = bodies[1]!;

  let moonSignUncertain = false;
  if (!timeKnown) {
    // The Moon covers a sign in about two and a half days, so it can cross at most one
    // boundary between the two midnights that bound the civil day.
    const dayStart = zonedTimeToUtc(year, month, day, 0, 0, tz);
    const dayEnd = zonedTimeToUtc(year, month, day + 1, 0, 0, tz);
    moonSignUncertain = moonSignAt(dayStart) !== moonSignAt(dayEnd);
  }

  return {
    utc: instant.toISOString(),
    timeKnown,
    bodies,
    asc: houses ? houses.asc : null,
    mc: houses ? houses.mc : null,
    cusps: houses ? houses.cusps : null,
    houseSystem: houses ? houses.houseSystem : null,
    aspects: natalAspects(points),
    moonPhase: moonPhaseFrom(sun.lon, moon.lon),
    sunSign: sun.sign,
    moonSign: moon.sign,
    ascSign: houses ? signOf(houses.asc) : null,
    moonSignUncertain,
  };
}

/** The instant the Moon changes sign between two instants, to the millisecond, or null. */
function findMoonIngress(start: Date, end: Date): { at: Date; sign: number } | null {
  const signAtStart = moonSignAt(start);
  const signAtEnd = moonSignAt(end);
  if (signAtStart === signAtEnd) return null;
  let lo = start.getTime(); // Moon still in the old sign
  let hi = end.getTime(); // Moon already in the new sign
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (moonSignAt(new Date(mid)) === signAtStart) lo = mid;
    else hi = mid;
  }
  return { at: new Date(hi), sign: signAtEnd };
}

const pad = (value: number, width: number): string => String(value).padStart(width, '0');

/**
 * The astrological weather of one civil day in `tz`, read at local noon, optionally
 * against a natal chart.
 */
export function computeDayTone(
  date: { year: number; month: number; day: number },
  tz: string,
  natal?: Chart | null,
): DayTone {
  const { year, month, day } = date;
  assertCivilDate(year, month, day);

  const noon = MakeTime(zonedTimeToUtc(year, month, day, 12, 0, tz));
  const sky: Point<BodyId>[] = TRANSIT_IDS.map((id) => ({ id, lon: bodyLongitude(id, noon) }));
  const sunLon = sky[0]!.lon;
  const moonLon = sky[1]!.lon;

  const ingress = findMoonIngress(
    zonedTimeToUtc(year, month, day, 0, 0, tz),
    zonedTimeToUtc(year, month, day + 1, 0, 0, tz),
  );

  let natalPoints: Point[] = [];
  if (natal) {
    // Without a birth time the natal Moon may be several degrees away from where it is drawn
    // (it moves about 13 degrees a day), so nothing is read against it.
    natalPoints = natal.bodies.filter(({ id }) => natal.timeKnown || id !== 'moon').map(({ id, lon }) => ({ id, lon }));
    if (natal.asc != null) natalPoints.push({ id: 'asc', lon: natal.asc });
    if (natal.mc != null) natalPoints.push({ id: 'mc', lon: natal.mc });
  }

  return {
    date: `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`,
    sunSign: signOf(sunLon),
    moonSign: signOf(moonLon),
    moonSignChangeAt: ingress ? ingress.at.toISOString() : null,
    moonNextSign: ingress ? ingress.sign : null,
    moonPhase: moonPhaseFrom(sunLon, moonLon),
    aspects: skyAspects(sky),
    transits: transitAspects(sky, natalPoints),
    retrogrades: TRANSIT_IDS.filter((id) => isRetrograde(id, noon)),
  };
}
