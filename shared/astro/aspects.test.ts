import { describe, expect, it } from 'vitest';
import {
  moonPhaseFrom,
  natalAspects,
  natalOrbLimit,
  nearestAspect,
  separation,
  skyAspects,
  transitAspects,
} from './aspects';
import type { Point } from './aspects';
import type { AspectType, BodyId, ChartPoint } from './types';

const pair = (a: ChartPoint, lonA: number, b: ChartPoint, lonB: number): Point[] => [
  { id: a, lon: lonA },
  { id: b, lon: lonB },
];

/** The aspect found between two points under the natal rules, as "type orb", or null. */
function natal(a: ChartPoint, lonA: number, b: ChartPoint, lonB: number): string | null {
  const found = natalAspects(pair(a, lonA, b, lonB));
  expect(found.length).toBeLessThanOrEqual(1);
  return found[0] ? `${found[0].type} ${found[0].orb.toFixed(1)}` : null;
}

describe('separation and nearestAspect', () => {
  it('measures the short way round the circle', () => {
    expect(separation(10, 350)).toBeCloseTo(20, 12);
    expect(separation(350, 10)).toBeCloseTo(20, 12);
    expect(separation(0, 180)).toBe(180);
    expect(separation(90, 271)).toBeCloseTo(179, 12);
    expect(separation(123.4, 123.4)).toBe(0);
  });

  it('names the nearest major aspect and its orb', () => {
    const cases: Array<[number, number, AspectType, number]> = [
      [0, 3, 'conjunction', 3],
      [358, 1, 'conjunction', 3],
      [0, 62, 'sextile', 2],
      [0, 298, 'sextile', 2],
      [10, 97, 'square', 3],
      [10, 283, 'square', 3],
      [300, 61, 'trine', 1],
      [0, 176, 'opposition', 4],
      [0, 184, 'opposition', 4],
    ];
    for (const [a, b, type, orb] of cases) {
      const found = nearestAspect(a, b);
      expect(found.type).toBe(type);
      expect(found.orb).toBeCloseTo(orb, 10);
      expect(nearestAspect(b, a)).toEqual(found);
    }
  });
});

describe('natal aspects: orbs', () => {
  it('allows 7 degrees for conjunction, opposition, square and trine', () => {
    expect(natal('mars', 0, 'jupiter', 6.9)).toBe('conjunction 6.9');
    expect(natal('mars', 0, 'jupiter', 7.1)).toBeNull();
    expect(natal('mars', 0, 'jupiter', 173.1)).toBe('opposition 6.9');
    expect(natal('mars', 0, 'jupiter', 187.1)).toBeNull();
    expect(natal('venus', 20, 'saturn', 116.9)).toBe('square 6.9');
    expect(natal('venus', 20, 'saturn', 117.1)).toBeNull();
    expect(natal('mercury', 350, 'pluto', 103.1)).toBe('trine 6.9');
    expect(natal('mercury', 350, 'pluto', 102.9)).toBeNull();
  });

  it('allows 8 degrees when the Sun or the Moon is involved', () => {
    expect(natal('sun', 0, 'jupiter', 7.9)).toBe('conjunction 7.9');
    expect(natal('sun', 0, 'jupiter', 8.1)).toBeNull();
    expect(natal('mars', 0, 'moon', 127.9)).toBe('trine 7.9');
    expect(natal('mars', 0, 'moon', 128.1)).toBeNull();
    expect(natal('sun', 0, 'moon', 82.1)).toBe('square 7.9');
    expect(natal('sun', 0, 'moon', 188.1)).toBeNull();
  });

  it('allows 5 degrees for a sextile, luminary or not', () => {
    expect(natal('mars', 0, 'jupiter', 64.9)).toBe('sextile 4.9');
    expect(natal('mars', 0, 'jupiter', 65.1)).toBeNull();
    expect(natal('sun', 0, 'moon', 55.1)).toBe('sextile 4.9');
    expect(natal('sun', 0, 'moon', 54.9)).toBeNull();
  });

  it('allows 4 degrees for anything with the ascendant or midheaven', () => {
    expect(natal('sun', 0, 'asc', 3.9)).toBe('conjunction 3.9');
    expect(natal('sun', 0, 'asc', 4.1)).toBeNull();
    expect(natal('saturn', 0, 'mc', 93.9)).toBe('square 3.9');
    expect(natal('saturn', 0, 'mc', 94.1)).toBeNull();
    expect(natal('moon', 0, 'mc', 64.1)).toBeNull();
    expect(natal('moon', 0, 'mc', 63.9)).toBe('sextile 3.9');
  });

  it('gives the node only conjunctions and oppositions, within 4 degrees', () => {
    expect(natal('sun', 0, 'node', 3.9)).toBe('conjunction 3.9');
    expect(natal('sun', 0, 'node', 4.1)).toBeNull();
    expect(natal('moon', 0, 'node', 183.9)).toBe('opposition 3.9');
    expect(natal('moon', 0, 'node', 184.1)).toBeNull();
    expect(natal('venus', 0, 'node', 90.2)).toBeNull();
    expect(natal('venus', 0, 'node', 120.2)).toBeNull();
    expect(natal('venus', 0, 'node', 60.2)).toBeNull();
    expect(natal('node', 100, 'asc', 102)).toBe('conjunction 2.0');
    expect(natal('node', 100, 'mc', 190.5)).toBeNull();
  });

  it('never pairs the ascendant with the midheaven', () => {
    expect(natal('asc', 0, 'mc', 270.5)).toBeNull();
    expect(natal('asc', 0, 'mc', 300)).toBeNull();
    expect(natalOrbLimit('asc', 'mc', 'square')).toBeNull();
    expect(natalOrbLimit('mc', 'asc', 'trine')).toBeNull();
  });

  it('applies the same limit whichever way round the pair is given', () => {
    const ids: ChartPoint[] = ['sun', 'moon', 'mars', 'pluto', 'node', 'asc', 'mc'];
    const types: AspectType[] = ['conjunction', 'sextile', 'square', 'trine', 'opposition'];
    for (const a of ids) {
      for (const b of ids) {
        if (a === b) continue;
        for (const type of types) expect(natalOrbLimit(a, b, type)).toBe(natalOrbLimit(b, a, type));
      }
    }
  });

  it('treats the orb limit as inclusive and returns the list tightest first', () => {
    expect(natal('mars', 0, 'jupiter', 7)).toBe('conjunction 7.0');
    const found = natalAspects([
      { id: 'sun', lon: 10 },
      { id: 'moon', lon: 135 }, // trine Sun 5, trine Mercury 3; its sextile to the ASC (4.5) is too wide
      { id: 'mercury', lon: 12 }, // conjunct Sun 2
      { id: 'mars', lon: 101.2 }, // square Sun 1.2, square Mercury 0.8
      { id: 'asc', lon: 190.5 }, // opposite Sun 0.5, opposite Mercury 1.5, square Mars 0.7
    ]);
    expect(found.map((x) => `${x.a}-${x.b} ${x.type}`)).toEqual([
      'sun-asc opposition',
      'mars-asc square',
      'mercury-mars square',
      'sun-mars square',
      'mercury-asc opposition',
      'sun-mercury conjunction',
      'moon-mercury trine',
      'sun-moon trine',
    ]);
    const orbs = found.map((x) => x.orb);
    expect(orbs).toEqual([...orbs].sort((x, y) => x - y));
  });
});

describe('aspects in the sky of the day', () => {
  const sky = (a: BodyId, lonA: number, b: BodyId, lonB: number) =>
    skyAspects([
      { id: a, lon: lonA },
      { id: b, lon: lonB },
    ]);

  it('allows 2 degrees, 3 when the Moon is one of the two', () => {
    expect(sky('sun', 0, 'saturn', 121.9)).toHaveLength(1);
    expect(sky('sun', 0, 'saturn', 122.1)).toHaveLength(0);
    expect(sky('moon', 0, 'saturn', 92.9)).toHaveLength(1);
    expect(sky('saturn', 0, 'moon', 92.9)).toHaveLength(1);
    expect(sky('moon', 0, 'saturn', 93.1)).toHaveLength(0);
    expect(sky('venus', 0, 'jupiter', 61.9)[0]).toMatchObject({ a: 'venus', b: 'jupiter', type: 'sextile' });
  });
});

describe('transits', () => {
  const transit = (t: BodyId, lonT: number, n: ChartPoint, lonN: number) =>
    transitAspects([{ id: t, lon: lonT }], [{ id: n, lon: lonN }]);

  it('allows 1.5 degrees, 2.5 for the transiting Moon only', () => {
    expect(transit('saturn', 0, 'sun', 91.4)).toEqual([
      { transit: 'saturn', natal: 'sun', type: 'square', orb: expect.closeTo(1.4, 10) },
    ]);
    expect(transit('saturn', 0, 'sun', 91.6)).toEqual([]);
    expect(transit('moon', 0, 'venus', 122.4)).toHaveLength(1);
    expect(transit('moon', 0, 'venus', 122.6)).toHaveLength(0);
    // A natal Moon does not widen the orb: only the transiting one does.
    expect(transit('sun', 0, 'moon', 2.4)).toHaveLength(0);
    expect(transit('sun', 0, 'moon', 1.4)).toHaveLength(1);
  });

  it('reaches the natal angles and the natal node', () => {
    expect(transit('jupiter', 100, 'asc', 100.5)[0]).toMatchObject({ natal: 'asc', type: 'conjunction' });
    expect(transit('jupiter', 100, 'mc', 280.5)[0]).toMatchObject({ natal: 'mc', type: 'opposition' });
    expect(transit('jupiter', 100, 'node', 101)[0]).toMatchObject({ natal: 'node', type: 'conjunction' });
  });

  it('skips a body against its own natal position unless conjunct or opposite', () => {
    expect(transit('mars', 0, 'mars', 1)).toHaveLength(1);
    expect(transit('mars', 0, 'mars', 181)).toHaveLength(1);
    expect(transit('mars', 0, 'mars', 60.2)).toHaveLength(0);
    expect(transit('mars', 0, 'mars', 90.2)).toHaveLength(0);
    expect(transit('mars', 0, 'mars', 120.2)).toHaveLength(0);
    // The same geometry against another body counts.
    expect(transit('mars', 0, 'venus', 90.2)).toHaveLength(1);
  });

  it('sorts by orb across all transiting bodies', () => {
    const found = transitAspects(
      [
        { id: 'sun', lon: 0 },
        { id: 'moon', lon: 200 },
        { id: 'saturn', lon: 90.2 },
      ],
      [
        { id: 'venus', lon: 1.2 }, // Sun conjunct 1.2, Saturn square 1.0
        { id: 'mars', lon: 202.4 }, // Moon conjunct 2.4
        { id: 'mc', lon: 270.3 }, // Saturn opposite 0.1, Sun square 0.3
      ],
    );
    expect(found.map((t) => `${t.transit}>${t.natal} ${t.type}`)).toEqual([
      'saturn>mc opposition',
      'sun>mc square',
      'saturn>venus square',
      'sun>venus conjunction',
      'moon>mars conjunction',
    ]);
  });
});

describe('moon phase', () => {
  it('splits the cycle into eight 45-degree sectors centred on the quarters', () => {
    const cases: Array<[elongation: number, name: string]> = [
      [0, 'new'],
      [22.4, 'new'],
      [22.5, 'waxing-crescent'],
      [45, 'waxing-crescent'],
      [67.4, 'waxing-crescent'],
      [67.5, 'first-quarter'],
      [90, 'first-quarter'],
      [112.4, 'first-quarter'],
      [112.5, 'waxing-gibbous'],
      [157.4, 'waxing-gibbous'],
      [157.5, 'full'],
      [180, 'full'],
      [202.4, 'full'],
      [202.5, 'waning-gibbous'],
      [247.4, 'waning-gibbous'],
      [247.5, 'last-quarter'],
      [270, 'last-quarter'],
      [292.4, 'last-quarter'],
      [292.5, 'waning-crescent'],
      [337.4, 'waning-crescent'],
      [337.5, 'new'],
      [359.9, 'new'],
    ];
    for (const [elongation, name] of cases) {
      // Sun at 200 so that the Moon's longitude wraps through 360 on the way.
      const phase = moonPhaseFrom(200, (200 + elongation) % 360);
      expect(phase.name, `elongation ${elongation}`).toBe(name);
      expect(phase.angle).toBeCloseTo(elongation, 9);
    }
  });

  it('computes the illuminated fraction as (1 - cos angle) / 2', () => {
    expect(moonPhaseFrom(0, 0).illumination).toBe(0);
    expect(moonPhaseFrom(0, 60).illumination).toBeCloseTo(0.25, 12);
    expect(moonPhaseFrom(0, 90).illumination).toBeCloseTo(0.5, 12);
    expect(moonPhaseFrom(0, 120).illumination).toBeCloseTo(0.75, 12);
    expect(moonPhaseFrom(0, 180).illumination).toBe(1);
    expect(moonPhaseFrom(0, 270).illumination).toBeCloseTo(0.5, 12);
    expect(moonPhaseFrom(350, 20).angle).toBeCloseTo(30, 12);
    expect(moonPhaseFrom(20, 350).angle).toBeCloseTo(330, 12);
  });
});
