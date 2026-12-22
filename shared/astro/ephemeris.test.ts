import { Body, GeoVector, MakeTime, RotateVector, Rotation_EQJ_ECL, SphereFromVector } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { BODY_IDS, TRANSIT_IDS, bodyLongitude, isRetrograde, meanNodeOfDate, norm360, signOf, wrap180 } from './ephemeris';
import type { BodyId } from './types';

type Planet = Exclude<BodyId, 'node'>;

/**
 * Reference: NASA/JPL Horizons (https://ssd.jpl.nasa.gov/api/horizons.api), queried 2026-12-21.
 *   EPHEM_TYPE='OBSERVER', CENTER='500@399' (geocentric), QUANTITIES='31', ANG_FORMAT='DEG',
 *   COMMAND = 10 (Sun), 301 (Moon), 199, 299, 499, 599, 699, 799, 899, 999 (planet centres).
 * Quantity 31 is "ObsEcLon": observer-centred ecliptic-of-date longitude of the target's
 * apparent position, with light-time, gravitational deflection of light and stellar
 * aberration. Ephemerides: DE441 (Sun, Moon, Mercury, Venus), mar099, jup365, sat441l,
 * ura184, nep098, plu060.
 *
 * `lon` is the longitude at the instant; `motion` is lon(t + 12 h) - lon(t - 12 h), also
 * from Horizons, i.e. the mean daily motion around the instant (negative = retrograde).
 */
const HORIZONS: Array<{ utc: string; lon: Record<Planet, number>; motion: Record<Planet, number> }> = [
  {
    utc: '1950-06-15T18:30:00Z',
    lon: {
      sun: 84.0685216,
      moon: 85.2937291,
      mercury: 61.4379703,
      venus: 46.3557205,
      mars: 181.4790731,
      jupiter: 337.2499572,
      saturn: 163.4174469,
      uranus: 94.4947446,
      neptune: 194.60595,
      pluto: 136.289834,
    },
    motion: {
      sun: 0.9553392,
      moon: 12.1856019,
      mercury: 1.2665643,
      venus: 1.1626108,
      mars: 0.3892687,
      jupiter: 0.0359011,
      saturn: 0.0521683,
      uranus: 0.0593821,
      neptune: -0.0055904,
      pluto: 0.0205458,
    },
  },
  {
    utc: '1969-07-20T20:17:00Z',
    lon: {
      sun: 117.9107302,
      moon: 187.8737519,
      mercury: 115.8428987,
      venus: 75.0374087,
      mars: 242.7732832,
      jupiter: 180.7462243,
      saturn: 38.0979955,
      uranus: 180.6900011,
      neptune: 236.0229075,
      pluto: 173.0071871,
    },
    motion: {
      sun: 0.9546528,
      moon: 12.730224,
      mercury: 2.134589,
      venus: 1.1009037,
      mars: 0.1673737,
      jupiter: 0.1461041,
      saturn: 0.0528658,
      uranus: 0.0364067,
      neptune: -0.0092658,
      pluto: 0.0238466,
    },
  },
  {
    utc: '1987-03-01T06:00:00Z',
    lon: {
      sun: 340.1146979,
      moon: 356.1584107,
      mercury: 336.9795719,
      venus: 297.5703212,
      mars: 35.9451561,
      jupiter: 359.6392859,
      saturn: 260.4218671,
      uranus: 266.3112458,
      neptune: 277.5691157,
      pluto: 219.8846656,
    },
    motion: {
      sun: 1.0043374,
      moon: 13.9946951,
      mercury: -1.0599021,
      venus: 1.1667276,
      mars: 0.6867782,
      jupiter: 0.2355827,
      saturn: 0.0486686,
      uranus: 0.0265654,
      neptune: 0.0212697,
      pluto: -0.0102181,
    },
  },
  {
    utc: '2000-01-01T12:00:00Z',
    lon: {
      sun: 280.3689092,
      moon: 223.323786,
      mercury: 271.8892699,
      venus: 241.5657794,
      mars: 327.9632921,
      jupiter: 25.2530685,
      saturn: 40.3956366,
      uranus: 314.809168,
      neptune: 303.1930007,
      pluto: 251.4547644,
    },
    motion: {
      sun: 1.019433,
      moon: 12.0238698,
      mercury: 1.5562618,
      venus: 1.2090403,
      mars: 0.775673,
      jupiter: 0.0407636,
      saturn: -0.019944,
      uranus: 0.0503434,
      neptune: 0.0355691,
      pluto: 0.0351668,
    },
  },
  {
    utc: '2012-12-21T11:12:00Z',
    lon: {
      sun: 270.0002634,
      moon: 14.2460457,
      mercury: 254.6992507,
      venus: 246.5870007,
      mars: 296.4282417,
      jupiter: 68.9006934,
      saturn: 218.6610938,
      uranus: 4.6410061,
      neptune: 330.8134636,
      pluto: 278.9494031,
    },
    motion: {
      sun: 1.0183184,
      moon: 12.2710053,
      mercury: 1.4794706,
      venus: 1.2496794,
      mars: 0.7809637,
      jupiter: -0.1184141,
      saturn: 0.0898975,
      uranus: 0.0068414,
      neptune: 0.0220091,
      pluto: 0.0351228,
    },
  },
  {
    utc: '2030-11-05T03:45:00Z',
    lon: {
      sun: 222.7695502,
      moon: 345.6097437,
      mercury: 237.2369817,
      venus: 226.7669175,
      mars: 170.497724,
      jupiter: 242.7933645,
      saturn: 67.2060194,
      uranus: 82.3022995,
      neptune: 11.1506908,
      pluto: 309.7049992,
    },
    motion: {
      sun: 1.0020339,
      moon: 12.9903424,
      mercury: 1.4890133,
      venus: 1.2536978,
      mars: 0.594565,
      jupiter: 0.2163029,
      saturn: -0.0705987,
      uranus: -0.0298753,
      neptune: -0.0227178,
      pluto: 0.0061273,
    },
  },
];

const PLANETS = TRANSIT_IDS as Planet[];
const tolerance = (id: Planet): number => (id === 'moon' ? 0.05 : 0.02);

describe('body longitudes against JPL Horizons', () => {
  it.each(HORIZONS)('apparent geocentric longitudes of date at $utc', ({ utc, lon }) => {
    const time = MakeTime(new Date(utc));
    for (const id of PLANETS) {
      const error = Math.abs(wrap180(bodyLongitude(id, time) - lon[id]));
      expect(error, `${id} at ${utc}`).toBeLessThanOrEqual(tolerance(id));
    }
  });

  it('stays far inside the tolerance overall (max error over all 60 reference values)', () => {
    let worstPlanet = 0;
    let worstMoon = 0;
    for (const { utc, lon } of HORIZONS) {
      const time = MakeTime(new Date(utc));
      for (const id of PLANETS) {
        const error = Math.abs(wrap180(bodyLongitude(id, time) - lon[id]));
        if (id === 'moon') worstMoon = Math.max(worstMoon, error);
        else worstPlanet = Math.max(worstPlanet, error);
      }
    }
    // Measured: 0.0048 deg (Neptune, 1969) and 0.0012 deg (Moon, 2030).
    expect(worstPlanet).toBeLessThan(0.008);
    expect(worstMoon).toBeLessThan(0.003);
  });

  it('is referred to the equinox of date, not J2000', () => {
    // Control experiment: the same apparent vectors expressed on the J2000 ecliptic disagree
    // with Horizons' of-date longitudes by the precession accumulated since/until 2000
    // (about 0.014 deg per year), far outside the tolerance, while ours agree.
    const engineBody: Record<string, Body> = { sun: Body.Sun, mars: Body.Mars, jupiter: Body.Jupiter };
    const expectedShift: Record<string, number> = {
      '1950-06-15T18:30:00Z': 0.69,
      '1969-07-20T20:17:00Z': 0.42,
      '2030-11-05T03:45:00Z': -0.43,
    };
    for (const { utc, lon } of HORIZONS) {
      const shift = expectedShift[utc];
      if (shift === undefined) continue;
      const time = MakeTime(new Date(utc));
      for (const id of ['sun', 'mars', 'jupiter'] as const) {
        const j2000 = SphereFromVector(RotateVector(Rotation_EQJ_ECL(), GeoVector(engineBody[id]!, time, true))).lon;
        expect(wrap180(j2000 - lon[id]), `${id} J2000 at ${utc}`).toBeCloseTo(shift, 1);
        expect(Math.abs(wrap180(bodyLongitude(id, time) - lon[id]))).toBeLessThan(0.02);
      }
    }
  });

  it('reads the direction of motion like Horizons does', () => {
    let retrogradeSeen = 0;
    for (const { utc, motion } of HORIZONS) {
      const time = MakeTime(new Date(utc));
      for (const id of PLANETS) {
        if (id === 'sun' || id === 'moon') continue;
        // Every reference planet is moving at least 0.005 deg/day, i.e. is clear of its station.
        expect(Math.abs(motion[id])).toBeGreaterThan(0.005);
        expect(isRetrograde(id, time), `${id} at ${utc}`).toBe(motion[id] < 0);
        if (motion[id] < 0) retrogradeSeen += 1;
      }
    }
    // Neptune 1950 and 1969, Mercury and Pluto 1987, Saturn 2000, Jupiter 2012, Saturn/Uranus/Neptune 2030.
    expect(retrogradeSeen).toBe(9);
  });

  it('never reports the Sun or Moon retrograde, and always the node', () => {
    for (const { utc } of HORIZONS) {
      const time = MakeTime(new Date(utc));
      expect(isRetrograde('sun', time)).toBe(false);
      expect(isRetrograde('moon', time)).toBe(false);
      expect(isRetrograde('node', time)).toBe(true);
    }
  });
});

describe('mean lunar node', () => {
  it('reproduces Meeus, Astronomical Algorithms, example 22.a', () => {
    // 1987 April 10, 0h TD: JDE 2446895.5, mean longitude of the ascending node 11.2531 deg.
    expect(meanNodeOfDate(2446895.5 - 2451545.0)).toBeCloseTo(11.2531, 4);
  });

  it('is 125.0445 deg at J2000.0 and regresses about 19.34 deg per year', () => {
    expect(meanNodeOfDate(0)).toBeCloseTo(125.0445479, 7);
    expect(wrap180(meanNodeOfDate(365.25) - meanNodeOfDate(0))).toBeCloseTo(-19.3414, 3);
  });

  it('matches Swiss Ephemeris once nutation is added', () => {
    // "mean Node" printed by Swiss Ephemeris 3.02.00 (swetest on astro.com, queried 2026-12-21),
    // which refers it to the true equinox of date.
    const reference: Array<[string, number]> = [
      ['1950-06-15T18:30:00Z', 3.3346617],
      ['1974-04-24T23:20:00Z', 261.8892464],
      ['1985-01-10T15:00:00Z', 54.6385557],
      ['1990-03-15T08:30:00Z', 314.5771865],
      ['2000-01-01T12:00:00Z', 125.0406461],
      ['2030-11-05T03:45:00Z', 248.4898991],
    ];
    for (const [utc, lon] of reference) {
      const mine = bodyLongitude('node', MakeTime(new Date(utc)));
      expect(Math.abs(wrap180(mine - lon)), utc).toBeLessThan(0.0005);
    }
  });
});

describe('angle helpers', () => {
  it('norm360 always lands in [0, 360)', () => {
    expect(norm360(0)).toBe(0);
    expect(norm360(360)).toBe(0);
    expect(norm360(725)).toBe(5);
    expect(norm360(-90)).toBe(270);
    expect(norm360(-1e-20)).toBe(0);
    expect(Object.is(norm360(-0), 0)).toBe(true);
    expect(Object.is(norm360(-360), 0)).toBe(true);
    for (const x of [-1e-13, 359.99999999999994, 1e6 + 0.1, -1e6 - 0.1]) {
      const r = norm360(x);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(360);
    }
  });

  it('wrap180 lands in (-180, 180]', () => {
    expect(wrap180(190)).toBe(-170);
    expect(wrap180(-190)).toBe(170);
    expect(wrap180(180)).toBe(180);
    expect(wrap180(-180)).toBe(180);
    expect(wrap180(359.5 - 0.5)).toBe(-1);
  });

  it('signOf maps a longitude to 0-11', () => {
    expect(signOf(0)).toBe(0);
    expect(signOf(29.999999)).toBe(0);
    expect(signOf(30)).toBe(1);
    expect(signOf(132.5)).toBe(4);
    expect(signOf(359.999999)).toBe(11);
  });

  it('lists the bodies in display order', () => {
    expect(BODY_IDS).toEqual([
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
    ]);
    expect(TRANSIT_IDS).toEqual(BODY_IDS.slice(0, 10));
  });
});
