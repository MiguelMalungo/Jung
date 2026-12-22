// Major aspects between chart points, and the Moon's phase.

import { norm360 } from './ephemeris';
import type { Aspect, AspectType, BodyId, ChartPoint, MoonPhase, MoonPhaseName, Transit } from './types';

export interface Point<Id extends ChartPoint = ChartPoint> {
  id: Id;
  lon: number;
}

const ASPECT_ANGLES: Array<[AspectType, number]> = [
  ['conjunction', 0],
  ['sextile', 60],
  ['square', 90],
  ['trine', 120],
  ['opposition', 180],
];

/** Shortest angular distance between two longitudes, 0-180. */
export function separation(lonA: number, lonB: number): number {
  const d = norm360(lonA - lonB);
  return d > 180 ? 360 - d : d;
}

/** The major aspect nearest to the separation of two longitudes, with its orb. */
export function nearestAspect(lonA: number, lonB: number): { type: AspectType; orb: number } {
  const sep = separation(lonA, lonB);
  let type: AspectType = 'conjunction';
  let orb = Infinity;
  for (const [candidate, angle] of ASPECT_ANGLES) {
    const distance = Math.abs(sep - angle);
    if (distance < orb) {
      type = candidate;
      orb = distance;
    }
  }
  return { type, orb };
}

const isAngle = (id: ChartPoint): boolean => id === 'asc' || id === 'mc';
const isLuminary = (id: ChartPoint): boolean => id === 'sun' || id === 'moon';
const isHardAxis = (type: AspectType): boolean => type === 'conjunction' || type === 'opposition';

/** Largest orb allowed for a natal aspect between two points, or null when the pair does not count. */
export function natalOrbLimit(a: ChartPoint, b: ChartPoint, type: AspectType): number | null {
  if (isAngle(a) && isAngle(b)) return null;
  if (a === 'node' || b === 'node') return isHardAxis(type) ? 4 : null;
  if (isAngle(a) || isAngle(b)) return 4;
  if (type === 'sextile') return 5;
  return isLuminary(a) || isLuminary(b) ? 8 : 7;
}

const byOrb = (x: { orb: number }, y: { orb: number }): number => x.orb - y.orb;

/** Natal aspects among the given points (listed in display order), tightest first. */
export function natalAspects(points: Point[]): Aspect[] {
  const found: Aspect[] = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const a = points[i]!;
      const b = points[j]!;
      const { type, orb } = nearestAspect(a.lon, b.lon);
      const limit = natalOrbLimit(a.id, b.id, type);
      if (limit !== null && orb <= limit) found.push({ a: a.id, b: b.id, type, orb });
    }
  }
  return found.sort(byOrb);
}

/** Aspects in the sky of the day: tight orbs, a little wider when the Moon is involved. */
export function skyAspects(points: Point<BodyId>[]): Aspect[] {
  const found: Aspect[] = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const a = points[i]!;
      const b = points[j]!;
      const { type, orb } = nearestAspect(a.lon, b.lon);
      const limit = a.id === 'moon' || b.id === 'moon' ? 3 : 2;
      if (orb <= limit) found.push({ a: a.id, b: b.id, type, orb });
    }
  }
  return found.sort(byOrb);
}

/** Transiting bodies against natal points, tightest first. */
export function transitAspects(transiting: Point<BodyId>[], natal: Point[]): Transit[] {
  const found: Transit[] = [];
  for (const t of transiting) {
    const limit = t.id === 'moon' ? 2.5 : 1.5;
    for (const n of natal) {
      const { type, orb } = nearestAspect(t.lon, n.lon);
      if (orb > limit) continue;
      // A body against its own natal place only counts as a return or a half-return.
      if (t.id === n.id && !isHardAxis(type)) continue;
      found.push({ transit: t.id, natal: n.id, type, orb });
    }
  }
  return found.sort(byOrb);
}

const PHASE_NAMES: MoonPhaseName[] = [
  'new',
  'waxing-crescent',
  'first-quarter',
  'waxing-gibbous',
  'full',
  'waning-gibbous',
  'last-quarter',
  'waning-crescent',
];

/** Phase from the Moon's elongation in longitude: eight 45-degree sectors centred on the quarters. */
export function moonPhaseFrom(sunLon: number, moonLon: number): MoonPhase {
  const angle = norm360(moonLon - sunLon);
  const sector = Math.floor(norm360(angle + 22.5) / 45) % 8;
  return {
    angle,
    name: PHASE_NAMES[sector]!,
    illumination: (1 - Math.cos((angle * Math.PI) / 180)) / 2,
  };
}
