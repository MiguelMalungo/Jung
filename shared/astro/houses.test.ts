import {
  EquatorFromVector,
  Horizon,
  MakeTime,
  Observer,
  RotateVector,
  Rotation_ECT_EQD,
  SiderealTime,
  Vector,
} from 'astronomy-engine';
import type { AstroTime } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { norm360, signOf, wrap180 } from './ephemeris';
import { anglesFromRamc, houseOf, housesFromRamc, placidusCusps, wholeSignCusps } from './houses';
import { computeChart } from './index';
import type { Chart } from './types';

const RAD = Math.PI / 180;
const OBLIQUITY = 23.4393; // mean obliquity at J2000, for the pure-geometry cases

/** Small deterministic generator so a failing random case can be reproduced. */
function generator(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

interface RandomChart {
  chart: Chart;
  time: AstroTime;
  observer: Observer;
  lat: number;
  lon: number;
  label: string;
}

function randomCharts(count: number, maxLatitude: number, seed: number): RandomChart[] {
  const random = generator(seed);
  const between = (lo: number, hi: number) => lo + random() * (hi - lo);
  const whole = (lo: number, hi: number) => Math.floor(between(lo, hi + 1));
  return Array.from({ length: count }, () => {
    const input = {
      year: whole(1900, 2100),
      month: whole(1, 12),
      day: whole(1, 28),
      hour: whole(0, 23),
      minute: whole(0, 59),
      lat: between(-maxLatitude, maxLatitude),
      lon: between(-180, 180),
      tz: 'UTC',
    };
    const chart = computeChart(input);
    return {
      chart,
      time: MakeTime(new Date(chart.utc)),
      observer: new Observer(input.lat, input.lon, 0),
      lat: input.lat,
      lon: input.lon,
      label: `${chart.utc} lat ${input.lat.toFixed(3)} lon ${input.lon.toFixed(3)}`,
    };
  });
}

/** Equatorial coordinates of date (hours, degrees) of the ecliptic point at `eclipticLon`. */
function equatorialOf(time: AstroTime, eclipticLon: number): { ra: number; dec: number } {
  const l = eclipticLon * RAD;
  const eqd = RotateVector(Rotation_ECT_EQD(time), new Vector(Math.cos(l), Math.sin(l), 0, time));
  const { ra, dec } = EquatorFromVector(eqd);
  return { ra, dec };
}

/** Where astronomy-engine itself puts an ecliptic point in the observer's sky (no refraction). */
function skyPosition(time: AstroTime, observer: Observer, eclipticLon: number): { altitude: number; azimuth: number } {
  const { ra, dec } = equatorialOf(time, eclipticLon);
  const { altitude, azimuth } = Horizon(time, observer, ra, dec);
  return { altitude, azimuth };
}

function bisect(f: (x: number) => number, a: number, b: number, iterations = 60): number {
  let lo = a;
  let hi = b;
  const loNegative = f(lo) < 0;
  for (let i = 0; i < iterations; i += 1) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0 === loNegative) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** All zeros of `f` on the ecliptic, found by scanning whole degrees and refining. */
function rootsAroundEcliptic(f: (lon: number) => number): number[] {
  const roots: number[] = [];
  let previous = f(0);
  for (let degree = 1; degree <= 360; degree += 1) {
    const current = f(degree);
    if (previous < 0 !== current < 0) roots.push(norm360(bisect(f, degree - 1, degree)));
    previous = current;
  }
  return roots;
}

/** Brute force: the ecliptic longitude that is on the horizon in the eastern half of the sky. */
function risingLongitude(time: AstroTime, observer: Observer): number {
  const onHorizon = rootsAroundEcliptic((lon) => skyPosition(time, observer, lon).altitude);
  expect(onHorizon).toHaveLength(2);
  const eastern = onHorizon.filter((lon) => {
    const { azimuth } = skyPosition(time, observer, lon);
    return azimuth > 0 && azimuth < 180;
  });
  expect(eastern).toHaveLength(1);
  return eastern[0]!;
}

/** Brute force: the ecliptic longitude that is on the meridian, above the horizon. */
function culminatingLongitude(time: AstroTime, observer: Observer): number {
  const onMeridian = rootsAroundEcliptic((lon) => {
    const { altitude, azimuth } = skyPosition(time, observer, lon);
    return Math.cos(altitude * RAD) * Math.sin(azimuth * RAD); // eastward offset from the meridian
  });
  expect(onMeridian).toHaveLength(2);
  const upper = onMeridian.filter((lon) => skyPosition(time, observer, lon).altitude > 0);
  expect(upper).toHaveLength(1);
  return upper[0]!;
}

describe('ascendant and midheaven: fixed cases', () => {
  it('local sidereal time 0h puts 0 Aries on the midheaven at any latitude', () => {
    for (const lat of [-60, -30, 0, 38.7, 60]) {
      expect(anglesFromRamc(0, OBLIQUITY, lat).mc).toBeCloseTo(0, 10);
    }
  });

  it('on the equator the ascendant is the point 6h of right ascension east of the meridian', () => {
    const at = (ramc: number) => anglesFromRamc(ramc, OBLIQUITY, 0);
    expect(at(0).asc).toBeCloseTo(90, 10);
    expect(at(90).mc).toBeCloseTo(90, 10);
    expect(at(90).asc).toBeCloseTo(180, 10);
    expect(at(180).mc).toBeCloseTo(180, 10);
    expect(at(180).asc).toBeCloseTo(270, 10);
    expect(at(270).mc).toBeCloseTo(270, 10);
    expect(wrap180(at(270).asc)).toBeCloseTo(0, 10);
  });

  it('the equinoxes rise due east at LST 18h and 6h at every latitude inside the polar circles', () => {
    for (const lat of [-66, -45, -10, 0, 10, 38.7, 55, 66]) {
      expect(wrap180(anglesFromRamc(270, OBLIQUITY, lat).asc)).toBeCloseTo(0, 9);
      expect(anglesFromRamc(90, OBLIQUITY, lat).asc).toBeCloseTo(180, 9);
    }
  });

  it('the ascendant leads the midheaven by 0-180 degrees in both hemispheres', () => {
    for (const lat of [-66, -40, -5, 5, 40, 66]) {
      for (let ramc = 0; ramc < 360; ramc += 7.5) {
        const { asc, mc } = anglesFromRamc(ramc, OBLIQUITY, lat);
        const lead = norm360(asc - mc);
        expect(lead).toBeGreaterThan(0);
        expect(lead).toBeLessThan(180);
      }
    }
  });
});

describe('ascendant and midheaven: closed form against brute force', () => {
  it('agrees with the rising and culminating ecliptic points found numerically (300 random charts, |lat| <= 65)', () => {
    let worstAsc = 0;
    let worstMc = 0;
    let southern = 0;
    for (const { chart, time, observer, lat, label } of randomCharts(300, 65, 0x5eed1234)) {
      if (lat < 0) southern += 1;
      const ascError = Math.abs(wrap180(chart.asc! - risingLongitude(time, observer)));
      const mcError = Math.abs(wrap180(chart.mc! - culminatingLongitude(time, observer)));
      expect(ascError, `ASC ${label}`).toBeLessThanOrEqual(0.01);
      expect(mcError, `MC ${label}`).toBeLessThanOrEqual(0.01);
      worstAsc = Math.max(worstAsc, ascError);
      worstMc = Math.max(worstMc, mcError);
    }
    expect(southern).toBeGreaterThan(100);
    // Both are exact geometry on the same sidereal time, so they really agree to rounding.
    expect(worstAsc).toBeLessThan(1e-6);
    expect(worstMc).toBeLessThan(1e-6);
  });
});

/**
 * Reference: Swiss Ephemeris 3.02.00, via the public test page https://www.astro.com/swisseph/swetest.htm
 * (queried 2026-12-21), e.g. `swetest -b24.4.1974 -ut23:20:00 -house-9.1333,38.7167,P -eswe`.
 * `armc` is its sidereal time of the meridian in degrees.
 */
const SWISS_EPHEMERIS_PLACIDUS = [
  {
    place: 'Lisbon',
    utc: '1974-04-24T23:20:00Z',
    lat: 38.7167,
    lon: -9.1333,
    armc: 193.467609,
    cusps: [
      263.8239486, 299.8672346, 339.7910947, 14.6292507, 41.6702081, 63.6138097, 83.8239486, 119.8672346,
      159.7910947, 194.6292507, 221.6702081, 243.6138097,
    ],
  },
  {
    place: 'São Paulo',
    utc: '1985-01-10T15:00:00Z',
    lat: -23.55,
    lon: -46.6333,
    armc: 288.4418538,
    cusps: [
      16.8613137, 45.9290075, 76.130025, 107.0110994, 138.2953829, 168.827547, 196.8613137, 225.9290075, 256.130025,
      287.0110994, 318.2953829, 348.827547,
    ],
  },
  {
    place: 'Reykjavík',
    utc: '1990-03-15T08:30:00Z',
    lat: 64.1466,
    lon: -21.9426,
    armc: 278.245483,
    cusps: [
      58.7631575, 80.1458919, 89.4557197, 97.5731458, 107.5111849, 126.3461943, 238.7631575, 260.1458919,
      269.4557197, 277.5731458, 287.5111849, 306.3461943,
    ],
  },
  {
    place: 'Sydney',
    utc: '2000-06-21T02:15:00Z',
    lat: -33.8688,
    lon: 151.2093,
    armc: 94.5469182,
    cusps: [
      186.9786946, 224.4988332, 251.3752963, 274.1731428, 297.5909964, 326.5310977, 6.9786946, 44.4988332,
      71.3752963, 94.1731428, 117.5909964, 146.5310977,
    ],
  },
  {
    place: 'Maputo',
    utc: '1968-11-03T21:45:00Z',
    lat: -25.9653,
    lon: 32.5892,
    armc: 42.0466497,
    cusps: [
      119.5312428, 157.4825275, 194.0719953, 224.5100781, 249.9198758, 273.6134821, 299.5312428, 337.4825275,
      14.0719953, 44.5100781, 69.9198758, 93.6134821,
    ],
  },
  {
    place: 'New York',
    utc: '2012-12-21T11:12:00Z',
    lat: 40.7128,
    lon: -74.006,
    armc: 184.4225661,
    cusps: [
      254.7670593, 289.2322834, 328.8026218, 4.8184127, 32.9676369, 55.2292126, 74.7670593, 109.2322834,
      148.8026218, 184.8184127, 212.9676369, 235.2292126,
    ],
  },
  {
    place: 'Tokyo',
    utc: '1950-06-15T18:30:00Z',
    lat: 35.6895,
    lon: 139.6917,
    armc: 320.6586913,
    cusps: [
      69.0715597, 92.519616, 114.1779174, 138.219926, 168.6677557, 207.8563593, 249.0715597, 272.519616, 294.1779174,
      318.219926, 348.6677557, 27.8563593,
    ],
  },
  {
    place: '65.9N 25E, just inside the polar circle',
    utc: '1987-03-01T06:00:00Z',
    lat: 65.9,
    lon: 25.0,
    armc: 273.5130196,
    cusps: [
      66.7443911, 83.5418739, 88.8622953, 93.223667, 98.382023, 107.9739465, 246.7443911, 263.5418739, 268.8622953,
      273.223667, 278.382023, 287.9739465,
    ],
  },
  {
    place: 'Ushuaia',
    utc: '2030-11-05T03:45:00Z',
    lat: -54.8019,
    lon: -68.303,
    armc: 32.3758261,
    cusps: [
      85.0928143, 132.8400391, 183.2556466, 214.6454863, 234.9810617, 250.6273971, 265.0928143, 312.8400391,
      3.2556466, 34.6454863, 54.9810617, 70.6273971,
    ],
  },
  {
    place: 'Quito',
    utc: '2000-01-01T12:00:00Z',
    lat: -0.1807,
    lon: -78.4678,
    armc: 201.9892724,
    cusps: [
      290.3973684, 319.6059378, 351.2834749, 23.7553231, 54.3757417, 82.6902501, 110.3973684, 139.6059378,
      171.2834749, 203.7553231, 234.3757417, 262.6902501,
    ],
  },
];

/** Tromsø, beyond the polar circle: Swiss Ephemeris' Placidus fails here too (it reports Porphyry instead). */
const SWISS_EPHEMERIS_POLAR = [
  { utc: '1995-06-21T00:00:00Z', lat: 69.6492, lon: 18.9553, asc: 303.1265619, mc: 286.301099, armc: 287.6791176 },
  { utc: '1995-06-21T06:00:00Z', lat: 69.6492, lon: 18.9553, asc: 144.9185804, mc: 19.4212542, armc: 17.9255263 },
  { utc: '1995-06-21T12:00:00Z', lat: 69.6492, lon: 18.9553, asc: 189.1138032, mc: 106.7601367, armc: 108.1719354 },
  { utc: '1995-06-21T18:00:00Z', lat: 69.6492, lon: 18.9553, asc: 230.4878117, mc: 199.9487464, armc: 198.4183448 },
  { utc: '1995-12-21T03:00:00Z', lat: 69.6492, lon: 18.9553, asc: 210.9801052, mc: 151.1384391, armc: 153.1750828 },
  { utc: '1995-12-21T15:00:00Z', lat: 69.6492, lon: 18.9553, asc: 126.5892076, mc: 331.6561252, armc: 333.6679269 },
];

function chartAt(utc: string, lat: number, lon: number): Chart {
  const d = new Date(utc);
  return computeChart({
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    lat,
    lon,
    tz: 'UTC',
  });
}

describe('against Swiss Ephemeris', () => {
  it('local sidereal time = Greenwich apparent sidereal time + east longitude', () => {
    for (const { utc, lon, armc } of [...SWISS_EPHEMERIS_PLACIDUS, ...SWISS_EPHEMERIS_POLAR]) {
      const ramc = norm360(SiderealTime(new Date(utc)) * 15 + lon);
      expect(Math.abs(wrap180(ramc - armc)), utc).toBeLessThan(0.0001);
    }
  });

  it.each(SWISS_EPHEMERIS_PLACIDUS)('Placidus cusps for $place ($utc)', ({ utc, lat, lon, cusps }) => {
    const chart = chartAt(utc, lat, lon);
    expect(chart.houseSystem).toBe('placidus');
    // The ascendant becomes very sensitive to sidereal time near the polar circle.
    const tolerance = Math.abs(lat) > 60 ? 0.002 : 0.0002;
    chart.cusps!.forEach((cusp, i) => {
      expect(Math.abs(wrap180(cusp - cusps[i]!)), `house ${i + 1}`).toBeLessThan(tolerance);
    });
    expect(Math.abs(wrap180(chart.asc! - cusps[0]!))).toBeLessThan(tolerance);
    expect(Math.abs(wrap180(chart.mc! - cusps[9]!))).toBeLessThan(tolerance);
  });

  it.each(SWISS_EPHEMERIS_POLAR)('angles beyond the polar circle at $utc', ({ utc, lat, lon, asc, mc }) => {
    const chart = chartAt(utc, lat, lon);
    expect(Math.abs(wrap180(chart.asc! - asc))).toBeLessThan(0.001);
    expect(Math.abs(wrap180(chart.mc! - mc))).toBeLessThan(0.001);
    expect(chart.houseSystem).toBe('whole-sign');
  });

  it('keeps the ascendant on the eastern horizon where the textbook formula flips to the descendant', () => {
    // First polar case: sin(RAMC) < -1 / (tan lat * tan obliquity), so the plain atan2 form
    // returns the setting point. Swiss Ephemeris and this engine both give the rising one.
    const { lat, asc, armc } = SWISS_EPHEMERIS_POLAR[0]!;
    const trueObliquity = 23.437566; // 23°26'15.2383", as printed by swetest for that instant
    const eps = trueObliquity * RAD;
    const plain = norm360(
      Math.atan2(
        Math.cos(armc * RAD),
        -(Math.sin(armc * RAD) * Math.cos(eps) + Math.tan(lat * RAD) * Math.sin(eps)),
      ) / RAD,
    );
    expect(Math.abs(wrap180(plain - (asc + 180)))).toBeLessThan(0.0001);
    expect(Math.abs(wrap180(anglesFromRamc(armc, trueObliquity, lat).asc - asc))).toBeLessThan(0.0001);
  });
});

const SIDEREAL_DAY = 0.9972695663; // mean solar days
const SIDEREAL_DEGREES_PER_DAY = 360 / SIDEREAL_DAY;

/** Times (days from `time`, within one sidereal day either side) at which a fixed star rises and sets. */
function riseAndSetTimes(
  time: AstroTime,
  observer: Observer,
  ra: number,
  dec: number,
): { rises: number[]; sets: number[] } {
  const altitude = (dt: number) => Horizon(time.AddDays(dt), observer, ra, dec).altitude;
  const rises: number[] = [];
  const sets: number[] = [];
  const steps = 288; // 10 sidereal minutes
  let previousT = -SIDEREAL_DAY;
  let previous = altitude(previousT);
  for (let i = 1; i <= steps; i += 1) {
    const t = -SIDEREAL_DAY + (2 * SIDEREAL_DAY * i) / steps;
    const current = altitude(t);
    if (previous < 0 !== current < 0) {
      const crossing = bisect(altitude, previousT, t, 45);
      if (current > previous) rises.push(crossing);
      else sets.push(crossing);
    }
    previousT = t;
    previous = current;
  }
  return { rises, sets };
}

/**
 * The Placidus definition, checked with a clock instead of a formula: follow the cusp's
 * degree as a fixed star through astronomy-engine's own horizon model, time its rising and
 * setting, and see what fraction of its semi-arc separates it from the meridian right now.
 * Returns the error in degrees of sidereal rotation.
 */
function semiArcError(c: RandomChart, cuspLon: number, house: 11 | 12 | 2 | 3): number {
  const { ra, dec } = equatorialOf(c.time, cuspLon);
  const { rises, sets } = riseAndSetTimes(c.time, c.observer, ra, dec);
  if (house === 11 || house === 12) {
    // Above the horizon, between rising and upper culmination.
    const rise = Math.max(...rises.filter((t) => t <= 0));
    const set = Math.min(...sets.filter((t) => t >= 0));
    const semiArc = (set - rise) / 2;
    const sinceRising = -rise / semiArc; // 0 at the ascendant, 1 at the midheaven
    const expected = house === 12 ? 1 / 3 : 2 / 3;
    return Math.abs(sinceRising - expected) * semiArc * SIDEREAL_DEGREES_PER_DAY;
  }
  // Below the horizon, between lower culmination and rising.
  const set = Math.max(...sets.filter((t) => t <= 0));
  const rise = Math.min(...rises.filter((t) => t >= 0));
  const semiArc = (rise - set) / 2;
  const sinceLowerCulmination = -(set + rise) / 2 / semiArc; // 0 at the IC, 1 at the ascendant
  const expected = house === 3 ? 1 / 3 : 2 / 3;
  return Math.abs(sinceLowerCulmination - expected) * semiArc * SIDEREAL_DEGREES_PER_DAY;
}

describe('Placidus houses', () => {
  const charts = randomCharts(160, 66, 0x0badcafe);

  it('uses Placidus for every latitude up to 66 degrees', () => {
    for (const { chart, label } of charts) expect(chart.houseSystem, label).toBe('placidus');
    expect(charts.filter((c) => Math.abs(c.lat) > 60).length).toBeGreaterThan(5);
  });

  it('pins the four angles: cusp 1 = ASC, 10 = MC, 7 = ASC + 180, 4 = MC + 180', () => {
    for (const { chart } of charts) {
      const cusps = chart.cusps!;
      expect(cusps).toHaveLength(12);
      expect(cusps[0]).toBe(chart.asc);
      expect(cusps[9]).toBe(chart.mc);
      expect(wrap180(cusps[6]! - chart.asc! - 180)).toBeCloseTo(0, 10);
      expect(wrap180(cusps[3]! - chart.mc! - 180)).toBeCloseTo(0, 10);
    }
  });

  it('keeps the cusps in zodiacal order, opposite cusps 180 degrees apart', () => {
    for (const { chart, label } of charts) {
      const cusps = chart.cusps!;
      let total = 0;
      for (let i = 0; i < 12; i += 1) {
        const width = norm360(cusps[(i + 1) % 12]! - cusps[i]!);
        expect(width, `house ${i + 1} ${label}`).toBeGreaterThan(0);
        expect(width, `house ${i + 1} ${label}`).toBeLessThan(180);
        total += width;
        expect(cusps[i]!).toBeGreaterThanOrEqual(0);
        expect(cusps[i]!).toBeLessThan(360);
      }
      // Exactly once around the zodiac.
      expect(total).toBeCloseTo(360, 8);
      for (let i = 0; i < 6; i += 1) {
        expect(wrap180(cusps[i + 6]! - cusps[i]! - 180)).toBeCloseTo(0, 10);
      }
    }
  });

  it('cusps 11, 12, 2 and 3 divide their semi-arcs in thirds (timed with a clock, 160 random charts)', () => {
    let worst = 0;
    for (const c of charts) {
      const cusps = c.chart.cusps!;
      for (const [house, index] of [
        [11, 10],
        [12, 11],
        [2, 1],
        [3, 2],
      ] as const) {
        const error = semiArcError(c, cusps[index]!, house);
        expect(error, `cusp ${house} ${c.label}`).toBeLessThan(0.001);
        worst = Math.max(worst, error);
      }
    }
    expect(worst).toBeLessThan(0.0002);
  });

  it('puts every body in the house whose cusps enclose it', () => {
    for (const { chart } of charts.slice(0, 40)) {
      const cusps = chart.cusps!;
      for (const body of chart.bodies) {
        expect(body.house).toBeGreaterThanOrEqual(1);
        expect(body.house).toBeLessThanOrEqual(12);
        const start = cusps[body.house! - 1]!;
        const end = cusps[body.house! % 12]!;
        expect(norm360(body.lon - start)).toBeLessThan(norm360(end - start));
      }
    }
  });
});

describe('whole-sign fallback', () => {
  it('applies above 66 degrees of latitude, in both hemispheres', () => {
    const base = { year: 1992, month: 5, day: 17, hour: 9, minute: 41, lon: 18.9553, tz: 'UTC' };
    expect(computeChart({ ...base, lat: 66 }).houseSystem).toBe('placidus');
    expect(computeChart({ ...base, lat: -66 }).houseSystem).toBe('placidus');
    expect(computeChart({ ...base, lat: 66.01 }).houseSystem).toBe('whole-sign');
    expect(computeChart({ ...base, lat: -66.01 }).houseSystem).toBe('whole-sign');
    expect(computeChart({ ...base, lat: 90 }).houseSystem).toBe('whole-sign');
  });

  it('at latitude 70: cusp 1 is 0 degrees of the rising sign and houses follow the signs', () => {
    for (const { chart, time, observer, label } of randomCharts(60, 0, 0x70707070).map((c) => {
      // Re-cast each random instant at latitude +70 or -70.
      const lat = c.lon > 0 ? 70 : -70;
      const chart = chartAt(c.chart.utc, lat, c.lon);
      return { chart, time: c.time, observer: new Observer(lat, c.lon, 0), label: `${c.chart.utc} lat ${lat}` };
    })) {
      expect(chart.houseSystem, label).toBe('whole-sign');
      const cusps = chart.cusps!;
      const risingSign = signOf(chart.asc!);
      expect(chart.ascSign).toBe(risingSign);
      cusps.forEach((cusp, i) => expect(cusp).toBe(((risingSign + i) % 12) * 30));
      for (const body of chart.bodies) {
        expect(body.house).toBe(((body.sign - risingSign + 12) % 12) + 1);
      }
      // Even here the ascendant is the point that is rising in the east, when one is.
      const altitude = (lon: number) => skyPosition(time, observer, lon).altitude;
      const { azimuth } = skyPosition(time, observer, chart.asc!);
      expect(Math.abs(altitude(chart.asc!)), label).toBeLessThan(1e-6);
      expect(azimuth, label).toBeGreaterThan(0);
      expect(azimuth, label).toBeLessThan(180);
    }
  });

  it('returns null from the Placidus solver where the ecliptic has circumpolar degrees', () => {
    const angles = anglesFromRamc(100, OBLIQUITY, 75);
    expect(placidusCusps(100, OBLIQUITY, 75, angles)).toBeNull();
    expect(housesFromRamc(100, OBLIQUITY, 75).houseSystem).toBe('whole-sign');
  });
});

describe('house helpers', () => {
  it('wholeSignCusps starts at the beginning of the rising sign', () => {
    expect(wholeSignCusps(263.82)).toEqual([240, 270, 300, 330, 0, 30, 60, 90, 120, 150, 180, 210]);
    expect(wholeSignCusps(0)[0]).toBe(0);
    expect(wholeSignCusps(359.999)[0]).toBe(330);
  });

  it('houseOf handles the wrap through 0 Aries and cusp boundaries', () => {
    const cusps = wholeSignCusps(263.82); // house 1 = Sagittarius
    expect(houseOf(240, cusps)).toBe(1);
    expect(houseOf(269.999, cusps)).toBe(1);
    expect(houseOf(270, cusps)).toBe(2);
    expect(houseOf(359.9, cusps)).toBe(4);
    expect(houseOf(0, cusps)).toBe(5);
    expect(houseOf(239.999, cusps)).toBe(12);
    const uneven = [350, 20, 45, 80, 110, 140, 170, 200, 225, 260, 290, 320];
    expect(houseOf(355, uneven)).toBe(1);
    expect(houseOf(5, uneven)).toBe(1);
    expect(houseOf(20, uneven)).toBe(2);
    expect(houseOf(349.9, uneven)).toBe(12);
  });
});
