// European Portuguese names for everything the engine returns, and position formatting.
//
// This file has no runtime imports on purpose: the web app loads it on its own, and it
// must not pull the ephemeris (astronomy-engine) into the browser bundle.

import type { AspectType, BodyId, ChartPoint, MoonPhaseName } from './types';

/** Reduces an angle to [0, 360). */
function norm360(degrees: number): number {
  const r = degrees % 360;
  const positive = r < 0 ? r + 360 : r;
  return positive >= 360 ? 0 : positive + 0;
}

/** Indexed by sign, 0 (Aries) to 11 (Pisces). */
export const SIGN_NAMES_PT: string[] = [
  'Carneiro',
  'Touro',
  'Gémeos',
  'Caranguejo',
  'Leão',
  'Virgem',
  'Balança',
  'Escorpião',
  'Sagitário',
  'Capricórnio',
  'Aquário',
  'Peixes',
];

export const BODY_NAMES_PT: Record<BodyId, string> = {
  sun: 'Sol',
  moon: 'Lua',
  mercury: 'Mercúrio',
  venus: 'Vénus',
  mars: 'Marte',
  jupiter: 'Júpiter',
  saturn: 'Saturno',
  uranus: 'Urano',
  neptune: 'Neptuno',
  pluto: 'Plutão',
  node: 'Nodo Norte',
};

export const POINT_NAMES_PT: Record<ChartPoint, string> = {
  ...BODY_NAMES_PT,
  asc: 'Ascendente',
  mc: 'Meio do Céu',
};

export const ASPECT_NAMES_PT: Record<AspectType, string> = {
  conjunction: 'conjunção',
  sextile: 'sextil',
  square: 'quadratura',
  trine: 'trígono',
  opposition: 'oposição',
};

export const MOON_PHASE_NAMES_PT: Record<MoonPhaseName, string> = {
  new: 'Lua nova',
  'waxing-crescent': 'Lua crescente',
  'first-quarter': 'Quarto crescente',
  'waxing-gibbous': 'Gibosa crescente',
  full: 'Lua cheia',
  'waning-gibbous': 'Gibosa minguante',
  'last-quarter': 'Quarto minguante',
  'waning-crescent': 'Lua minguante',
};

/**
 * A longitude as degrees and minutes inside its sign, e.g. "12°34′ Leão".
 * Minutes are truncated, never rounded up, so a position is not shown in the next
 * degree or sign before it gets there.
 */
export function formatPosition(lon: number): string {
  // Whole arcminutes around the circle; the epsilon absorbs binary noise such as 12.999999999999998.
  const totalMinutes = Math.floor(norm360(lon) * 60 + 1e-7) % (360 * 60);
  const sign = Math.floor(totalMinutes / (30 * 60));
  const inSign = totalMinutes - sign * 30 * 60;
  const degrees = Math.floor(inSign / 60);
  const minutes = inSign % 60;
  return `${degrees}°${String(minutes).padStart(2, '0')}′ ${SIGN_NAMES_PT[sign]}`;
}
