// Tropical longitudes of the chart bodies.
//
// Every longitude returned here is apparent and geocentric, measured on the true ecliptic
// from the true equinox OF DATE (astronomy-engine calls that frame "ECT").
//
// astronomy-engine 2.1.19 notes, checked against its source and against JPL Horizons:
// - GeoVector(body, t, true) returns a J2000 mean-equator (EQJ) vector corrected for
//   light-time and aberration.
// - Ecliptic(eqjVector) converts EQJ to ECT, taking the date from the vector's own time.
//   Older releases of the library returned J2000 ecliptic coordinates from this same call,
//   which is about 0.7 degrees away for a 1950 birth. The Horizons comparison in
//   ephemeris.test.ts fails loudly if a dependency change ever brings that back.
// - GeoVector(Body.Moon) is purely geometric, hence the explicit light-time step below.

import { Body, C_AUDAY, Ecliptic, GeoMoon, GeoVector, Vector, e_tilt } from 'astronomy-engine';
import type { AstroTime } from 'astronomy-engine';
import type { BodyId } from './types';

/** Chart bodies in display order. */
export const BODY_IDS: BodyId[] = [
  'sun',
  'moon',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
  'node',
];

/** The bodies that move through the sky as transits: everything except the node. */
export const TRANSIT_IDS: BodyId[] = BODY_IDS.filter((id) => id !== 'node');

const ENGINE_BODY: Record<Exclude<BodyId, 'node'>, Body> = {
  sun: Body.Sun,
  moon: Body.Moon,
  mercury: Body.Mercury,
  venus: Body.Venus,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
  pluto: Body.Pluto,
};

/** Reduces an angle to [0, 360). */
export function norm360(degrees: number): number {
  const r = degrees % 360;
  const positive = r < 0 ? r + 360 : r;
  // A tiny negative remainder rounds up to exactly 360; "+ 0" turns -0 into 0.
  return positive >= 360 ? 0 : positive + 0;
}

/** Reduces an angle to (-180, 180]. */
export function wrap180(degrees: number): number {
  const r = norm360(degrees);
  return r > 180 ? r - 360 : r;
}

/** Zodiac sign index, 0 (Aries) to 11 (Pisces), of a longitude already in [0, 360). */
export function signOf(lon: number): number {
  return Math.min(11, Math.floor(lon / 30));
}

/**
 * Mean longitude of the Moon's ascending node referred to the mean equinox of date,
 * Meeus, Astronomical Algorithms (2nd ed.), chapter 47. `tt` is Terrestrial Time in days from J2000.
 */
export function meanNodeOfDate(tt: number): number {
  const T = tt / 36525;
  return norm360(
    125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + (T * T * T) / 467441 - (T * T * T * T) / 60616000,
  );
}

function moonLongitude(time: AstroTime): number {
  // Light leaves the Moon about 1.3 s before it is seen. Evaluating the geocentric lunar
  // theory at that earlier moment is the complete first-order light-time + aberration
  // correction for a body that shares the Earth's motion around the Sun (about 0.7").
  const geometric = GeoMoon(time);
  const lightDays = geometric.Length() / C_AUDAY;
  const seen = GeoMoon(time.AddDays(-lightDays));
  // Keep the observation time on the vector: Ecliptic() takes its frame from it.
  return Ecliptic(new Vector(seen.x, seen.y, seen.z, time)).elon;
}

/** Apparent geocentric longitude of a chart body on the true ecliptic and equinox of date. */
export function bodyLongitude(id: BodyId, time: AstroTime): number {
  if (id === 'node') {
    // Meeus gives the node from the mean equinox. Adding the nutation in longitude refers it
    // to the true equinox, like every other longitude in the chart (and like Swiss Ephemeris).
    return norm360(meanNodeOfDate(time.tt) + e_tilt(time).dpsi / 3600);
  }
  if (id === 'moon') return norm360(moonLongitude(time));
  return norm360(Ecliptic(GeoVector(ENGINE_BODY[id], time, true)).elon);
}

/** Half-width of the central difference used to read the direction of motion. */
const MOTION_HALF_STEP_DAYS = 1 / 24;

/**
 * True when the body is moving backwards through the zodiac at `time`.
 * The Sun and Moon never do; the mean node always does.
 */
export function isRetrograde(id: BodyId, time: AstroTime): boolean {
  if (id === 'sun' || id === 'moon') return false;
  if (id === 'node') return true;
  const ahead = bodyLongitude(id, time.AddDays(MOTION_HALF_STEP_DAYS));
  const behind = bodyLongitude(id, time.AddDays(-MOTION_HALF_STEP_DAYS));
  return wrap180(ahead - behind) < 0;
}
