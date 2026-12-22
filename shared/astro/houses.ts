// Chart angles and house cusps from the local sidereal time.
//
// Inputs throughout: `ramc` = right ascension of the meridian = local apparent sidereal time
// in degrees, `obliquity` = true obliquity of the ecliptic of date in degrees, `lat` =
// geographic latitude in degrees (north positive). Longitudes come back in [0, 360).

import { norm360, wrap180 } from './ephemeris';

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** Placidus is replaced by whole-sign houses above this latitude (the polar circles are at ~66.56). */
export const PLACIDUS_MAX_LATITUDE = 66;

export interface Angles {
  asc: number;
  mc: number;
}

export interface Houses extends Angles {
  /** 12 cusp longitudes, index 0 = house 1. */
  cusps: number[];
  houseSystem: 'placidus' | 'whole-sign';
}

/**
 * Ascendant and Midheaven in closed form.
 *
 * MC: the ecliptic point whose right ascension is the RAMC.
 * ASC: the ecliptic point on the horizon, on its eastern half. The usual
 * atan2(cos RAMC, -(sin RAMC cos e + tan lat sin e)) is written here multiplied through by
 * cos lat so that it stays finite at the poles, and the eastern intersection is then chosen
 * explicitly: inside the polar circles the formula already returns it in both hemispheres,
 * beyond them it can return the setting point instead.
 */
export function anglesFromRamc(ramc: number, obliquity: number, lat: number): Angles {
  const theta = ramc * RAD;
  const eps = obliquity * RAD;
  const phi = lat * RAD;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const sinE = Math.sin(eps);
  const cosE = Math.cos(eps);

  const mc = norm360(Math.atan2(sinT, cosT * cosE) * DEG);

  let ascRad = Math.atan2(Math.cos(phi) * cosT, -(Math.cos(phi) * sinT * cosE + Math.sin(phi) * sinE));
  // Component of the candidate point along the local east direction (-sin RAMC, cos RAMC, 0),
  // in equatorial coordinates. Negative means it is the descendant.
  const east = -Math.cos(ascRad) * sinT + Math.sin(ascRad) * cosE * cosT;
  if (east < 0) ascRad += Math.PI;

  return { asc: norm360(ascRad * DEG), mc };
}

/**
 * How far an ecliptic point is from where the Placidus cusp belongs, in degrees of
 * right ascension. Zero on the cusp.
 *
 * Above the horizon (cusps 11 and 12) a point on the cusp has a meridian distance equal to
 * `fraction` of its own diurnal semi-arc; below it (cusps 2 and 3) its distance from the
 * lower meridian equals `fraction` of its nocturnal semi-arc.
 * NaN when the point never rises or never sets at this latitude.
 */
function semiArcResidual(
  lon: number,
  ramc: number,
  obliquity: number,
  lat: number,
  fraction: number,
  belowHorizon: boolean,
): number {
  const l = lon * RAD;
  const eps = obliquity * RAD;
  const rightAscension = Math.atan2(Math.sin(l) * Math.cos(eps), Math.cos(l)) * DEG;
  const declination = Math.asin(Math.sin(eps) * Math.sin(l));
  const x = Math.tan(lat * RAD) * Math.tan(declination);
  if (!(Math.abs(x) < 1)) return Number.NaN;
  const ascensionalDifference = Math.asin(x) * DEG;
  if (belowHorizon) {
    return wrap180(ramc + 180 - rightAscension) - fraction * (90 - ascensionalDifference);
  }
  return wrap180(rightAscension - ramc) - fraction * (90 + ascensionalDifference);
}

/**
 * Bisects for the cusp along the ecliptic arc that starts at `from` and runs `span` degrees
 * forward. Null when the arc does not bracket a solution.
 */
function bisectCusp(
  from: number,
  span: number,
  ramc: number,
  obliquity: number,
  lat: number,
  fraction: number,
  belowHorizon: boolean,
): number | null {
  const residual = (offset: number) =>
    semiArcResidual(from + offset, ramc, obliquity, lat, fraction, belowHorizon);

  let lo = 0;
  let hi = span;
  const atLo = residual(lo);
  const atHi = residual(hi);
  if (Number.isNaN(atLo) || Number.isNaN(atHi) || atLo === 0 || atHi === 0 || atLo > 0 === atHi > 0) {
    return null;
  }
  const loIsNegative = atLo < 0;
  for (let i = 0; i < 100 && hi - lo > 1e-12; i += 1) {
    const mid = (lo + hi) / 2;
    const value = residual(mid);
    if (Number.isNaN(value)) return null;
    if (value < 0 === loIsNegative) lo = mid;
    else hi = mid;
  }
  if (hi - lo > 1e-9) return null;
  return norm360(from + (lo + hi) / 2);
}

/**
 * Placidus cusps by iteration, or null when they cannot be had: beyond the polar circles
 * parts of the ecliptic never rise or set and the system is undefined.
 */
export function placidusCusps(ramc: number, obliquity: number, lat: number, angles: Angles): number[] | null {
  const { asc, mc } = angles;
  const ic = norm360(mc + 180);
  const upperSpan = norm360(asc - mc); // MC -> ASC, through houses 10, 11, 12
  const lowerSpan = norm360(ic - asc); // ASC -> IC, through houses 1, 2, 3
  if (!(upperSpan > 0 && upperSpan < 180 && lowerSpan > 0 && lowerSpan < 180)) return null;

  const c11 = bisectCusp(mc, upperSpan, ramc, obliquity, lat, 1 / 3, false);
  const c12 = bisectCusp(mc, upperSpan, ramc, obliquity, lat, 2 / 3, false);
  const c2 = bisectCusp(asc, lowerSpan, ramc, obliquity, lat, 2 / 3, true);
  const c3 = bisectCusp(asc, lowerSpan, ramc, obliquity, lat, 1 / 3, true);
  if (c11 === null || c12 === null || c2 === null || c3 === null) return null;

  // The intermediate cusps must fall in zodiacal order between the angles.
  if (!(norm360(c11 - mc) < norm360(c12 - mc) && norm360(c2 - asc) < norm360(c3 - asc))) return null;

  const opposite = (lon: number) => norm360(lon + 180);
  return [asc, c2, c3, ic, opposite(c11), opposite(c12), opposite(asc), opposite(c2), opposite(c3), mc, c11, c12];
}

/** Whole-sign houses: house 1 is the whole sign the ascendant falls in. */
export function wholeSignCusps(asc: number): number[] {
  const first = Math.min(11, Math.floor(norm360(asc) / 30)) * 30;
  return Array.from({ length: 12 }, (_, i) => norm360(first + 30 * i));
}

/** Angles and houses: Placidus where it exists, whole-sign otherwise. */
export function housesFromRamc(ramc: number, obliquity: number, lat: number): Houses {
  const angles = anglesFromRamc(ramc, obliquity, lat);
  const placidus = Math.abs(lat) <= PLACIDUS_MAX_LATITUDE ? placidusCusps(ramc, obliquity, lat, angles) : null;
  if (placidus) return { ...angles, cusps: placidus, houseSystem: 'placidus' };
  return { ...angles, cusps: wholeSignCusps(angles.asc), houseSystem: 'whole-sign' };
}

/** House (1-12) that holds a longitude, given the 12 cusps (index 0 = house 1). */
export function houseOf(lon: number, cusps: number[]): number {
  for (let i = 0; i < 12; i += 1) {
    const start = cusps[i]!;
    const width = norm360(cusps[(i + 1) % 12]! - start);
    if (norm360(lon - start) < width) return i + 1;
  }
  // Only reachable through rounding at a boundary: fall back to the nearest cusp behind.
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < 12; i += 1) {
    const distance = norm360(lon - cusps[i]!);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  return best + 1;
}
