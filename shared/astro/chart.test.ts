import { MakeTime } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { bodyLongitude, signOf, wrap180 } from './ephemeris';
import { computeChart, computeDayTone, formatPosition, utcToLocal } from './index';
import type { Aspect, AspectType, BirthInput, BodyId, Chart, ChartPoint, Transit } from './index';

const PLANETS: Exclude<BodyId, 'node'>[] = [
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
];

const lonOf = (chart: Chart, id: BodyId): number => chart.bodies.find((b) => b.id === id)!.lon;
const diff = (a: number, b: number): number => Math.abs(wrap180(a - b));

/**
 * Regression chart: the signal that started the Carnation Revolution. "Grândola, Vila
 * Morena" went on air on Rádio Renascença at about 00:20 on 25 April 1974, in Lisbon
 * (38°43'N, 9°08'W). Portugal kept Central European Time all year from 1966 to 1976, so
 * 00:20 on the clock was 23:20 UT on the 24th: the chart also exercises the time zone history.
 *
 * Reference 1, Swiss Ephemeris 3.02.00 (the engine behind astro.com), run on
 * https://www.astro.com/swisseph/swetest.htm on 2026-12-21:
 *   swetest -b24.4.1974 -ut23:20:00 -p0123456789mt -fPlbS -eswe -house-9.1333,38.7167,P
 * Reference 2, NASA/JPL Horizons (DE441), geocentric apparent ecliptic-of-date longitudes
 * (observer table, CENTER='500@399', QUANTITIES='31') for 1974-04-24 23:20 UT.
 */
const REVOLUTION: BirthInput = {
  year: 1974,
  month: 4,
  day: 25,
  hour: 0,
  minute: 20,
  lat: 38.7167,
  lon: -9.1333,
  tz: 'Europe/Lisbon',
};

const SWISS_EPHEMERIS = {
  bodies: {
    sun: 34.3900763,
    moon: 67.0935267,
    mercury: 23.6888064,
    venus: 349.1862741,
    mars: 92.7584095,
    jupiter: 340.1972191,
    saturn: 90.5268359,
    uranus: 205.3748489,
    neptune: 249.1233477,
    pluto: 184.7016465,
    node: 261.8892464, // "mean Node"
  } satisfies Record<BodyId, number>,
  asc: 263.8239486,
  mc: 194.6292507,
  cusps: [
    263.8239486, 299.8672346, 339.7910947, 14.6292507, 41.6702081, 63.6138097, 83.8239486, 119.8672346, 159.7910947,
    194.6292507, 221.6702081, 243.6138097,
  ],
  // Daily motion is negative for exactly these three: Uranus -2'32", Neptune -1'15", Pluto -1'23".
  retrograde: ['uranus', 'neptune', 'pluto'],
};

const HORIZONS_1974: Record<Exclude<BodyId, 'node'>, number> = {
  sun: 34.3900674,
  moon: 67.0935756,
  mercury: 23.6888015,
  venus: 349.1862655,
  mars: 92.7583991,
  jupiter: 340.1971989,
  saturn: 90.5268338,
  uranus: 205.3748336,
  neptune: 249.1233323,
  pluto: 184.7016094,
};

type AspectRow = [a: ChartPoint, b: ChartPoint, type: AspectType, orb: number];

/**
 * The aspect list implied by the Swiss Ephemeris positions above under this app's orb
 * rules, worked out separately from the engine (a few lines of Python over the reference
 * longitudes). No pair is within 0.3 degrees of its orb limit, so the list is unambiguous.
 */
const EXPECTED_ASPECTS: AspectRow[] = [
  ['mercury', 'asc', 'trine', 0.1351],
  ['jupiter', 'neptune', 'square', 1.0739],
  ['uranus', 'asc', 'sextile', 1.5509],
  ['sun', 'mars', 'sextile', 1.6317],
  ['mercury', 'uranus', 'opposition', 1.686],
  ['node', 'asc', 'conjunction', 1.9347],
  ['mars', 'pluto', 'square', 1.9432],
  ['moon', 'neptune', 'opposition', 2.0298],
  ['mars', 'saturn', 'conjunction', 2.2316],
  ['moon', 'pluto', 'trine', 2.3919],
  ['moon', 'jupiter', 'square', 3.1037],
  ['sun', 'saturn', 'sextile', 3.8632],
  ['saturn', 'pluto', 'square', 4.1748],
  ['neptune', 'pluto', 'sextile', 4.4217],
  ['saturn', 'uranus', 'trine', 5.152],
];

function expectAspects(actual: Aspect[], expected: AspectRow[], orbTolerance: number): void {
  expect(actual.map(({ a, b, type }) => [a, b, type])).toEqual(expected.map(([a, b, type]) => [a, b, type]));
  actual.forEach((aspect, i) => {
    expect(Math.abs(aspect.orb - expected[i]![3]), `${aspect.a}-${aspect.b}`).toBeLessThan(orbTolerance);
  });
}

function expectSortedByOrb(list: Array<{ orb: number }>): void {
  for (let i = 1; i < list.length; i += 1) {
    expect(list[i]!.orb).toBeGreaterThanOrEqual(list[i - 1]!.orb);
  }
}

describe('computeChart: full regression chart (Lisbon, 25 April 1974, 00:20)', () => {
  const chart = computeChart(REVOLUTION);

  it('converts the civil time through the zone history', () => {
    expect(chart.utc).toBe('1974-04-24T23:20:00.000Z');
    expect(chart.timeKnown).toBe(true);
    expect(chart.moonSignUncertain).toBe(false);
  });

  it('places every body where Swiss Ephemeris and JPL Horizons do', () => {
    expect(chart.bodies.map((b) => b.id)).toEqual([...PLANETS, 'node']);
    for (const id of PLANETS) {
      const lon = lonOf(chart, id);
      // The brief's tolerance against Horizons...
      expect(diff(lon, HORIZONS_1974[id]), `${id} vs Horizons`).toBeLessThanOrEqual(id === 'moon' ? 0.05 : 0.02);
      // ...and what this chart actually achieves against Swiss Ephemeris (worst: Neptune, 16").
      expect(diff(lon, SWISS_EPHEMERIS.bodies[id]), `${id} vs Swiss Ephemeris`).toBeLessThan(
        id === 'moon' || id === 'sun' ? 0.0005 : 0.005,
      );
    }
    expect(diff(lonOf(chart, 'node'), SWISS_EPHEMERIS.bodies.node)).toBeLessThan(0.0001);
  });

  it('derives sign, degree and retrograde flags from the longitude', () => {
    for (const body of chart.bodies) {
      expect(body.lon).toBeGreaterThanOrEqual(0);
      expect(body.lon).toBeLessThan(360);
      expect(body.sign).toBe(Math.floor(body.lon / 30));
      expect(body.degree).toBeCloseTo(body.lon - body.sign * 30, 12);
      expect(body.degree).toBeGreaterThanOrEqual(0);
      expect(body.degree).toBeLessThan(30);
    }
    expect(chart.bodies.filter((b) => b.retrograde).map((b) => b.id)).toEqual([...SWISS_EPHEMERIS.retrograde, 'node']);
    expect(chart.sunSign).toBe(1); // Touro
    expect(chart.moonSign).toBe(2); // Gémeos
    expect(chart.ascSign).toBe(8); // Sagitário
    expect(formatPosition(lonOf(chart, 'sun'))).toBe('4°23′ Touro');
    expect(formatPosition(lonOf(chart, 'moon'))).toBe('7°05′ Gémeos');
    expect(formatPosition(chart.asc!)).toBe('23°49′ Sagitário');
    expect(formatPosition(chart.mc!)).toBe('14°37′ Balança');
  });

  it('reproduces the angles and the twelve Placidus cusps', () => {
    expect(chart.houseSystem).toBe('placidus');
    expect(diff(chart.asc!, SWISS_EPHEMERIS.asc)).toBeLessThan(0.0001);
    expect(diff(chart.mc!, SWISS_EPHEMERIS.mc)).toBeLessThan(0.0001);
    expect(chart.cusps).toHaveLength(12);
    chart.cusps!.forEach((cusp, i) => {
      expect(diff(cusp, SWISS_EPHEMERIS.cusps[i]!), `house ${i + 1}`).toBeLessThan(0.0001);
    });
  });

  it('assigns the houses that follow from the reference cusps', () => {
    const houses = Object.fromEntries(chart.bodies.map((b) => [b.id, b.house]));
    expect(houses).toEqual({
      sun: 4,
      moon: 6,
      mercury: 4,
      venus: 3,
      mars: 7,
      jupiter: 3,
      saturn: 7,
      uranus: 10,
      neptune: 12,
      pluto: 9,
      node: 12,
    });
  });

  it('finds the same aspects, in the same order, with the same orbs', () => {
    expectAspects(chart.aspects, EXPECTED_ASPECTS, 0.01);
    expectSortedByOrb(chart.aspects);
  });

  it('reads a waxing crescent Moon', () => {
    const elongation = SWISS_EPHEMERIS.bodies.moon - SWISS_EPHEMERIS.bodies.sun; // 32.7034504
    expect(chart.moonPhase.angle).toBeCloseTo(elongation, 2);
    expect(chart.moonPhase.name).toBe('waxing-crescent');
    expect(chart.moonPhase.illumination).toBeCloseTo(0.0793, 3);
  });
});

describe('computeChart: unknown birth time', () => {
  const unknown = computeChart({ ...REVOLUTION, hour: null, minute: null });

  it('is cast for local noon', () => {
    expect(unknown.timeKnown).toBe(false);
    expect(unknown.utc).toBe('1974-04-25T11:00:00.000Z'); // noon CET
    const atNoon = computeChart({ ...REVOLUTION, hour: 12, minute: 0 });
    expect(unknown.bodies.map((b) => b.lon)).toEqual(atNoon.bodies.map((b) => b.lon));
    expect(unknown.bodies.map((b) => b.retrograde)).toEqual(atNoon.bodies.map((b) => b.retrograde));
    expect(unknown.moonPhase).toEqual(atNoon.moonPhase);
  });

  it('has no angles, houses or aspects to the angles', () => {
    expect(unknown.asc).toBeNull();
    expect(unknown.mc).toBeNull();
    expect(unknown.cusps).toBeNull();
    expect(unknown.houseSystem).toBeNull();
    expect(unknown.ascSign).toBeNull();
    for (const body of unknown.bodies) expect(body.house).toBeNull();
    const points = new Set(unknown.aspects.flatMap((a) => [a.a, a.b]));
    expect(points.has('asc')).toBe(false);
    expect(points.has('mc')).toBe(false);
    expect(unknown.aspects.length).toBeGreaterThan(5);
    expectSortedByOrb(unknown.aspects);
    // The same day with a known time does carry them.
    const known = computeChart(REVOLUTION);
    expect(known.aspects.some((a) => a.b === 'asc')).toBe(true);
  });

  it('flags the Moon sign only when the Moon changes sign during that civil day', () => {
    // Moon longitudes from JPL Horizons at the two local midnights that bound each day.
    const cases: Array<[tz: string, day: number, from: number, to: number, uncertain: boolean]> = [
      ['Europe/Lisbon', 19, 18.3104, 32.0362, true], // Aries -> Taurus
      ['Europe/Lisbon', 20, 32.0362, 46.266, false], // Taurus all day
      ['Europe/Lisbon', 21, 46.266, 60.9604, true], // Taurus -> Gemini at 22:27 UT
      ['Asia/Tokyo', 21, 40.872, 55.4005, false], // the same ingress falls on the 22nd in Japan
      ['Asia/Tokyo', 22, 55.4005, 70.3387, true],
    ];
    for (const [tz, day, from, to, uncertain] of cases) {
      expect(Math.floor(from / 30) !== Math.floor(to / 30)).toBe(uncertain);
      const input = { year: 2026, month: 12, day, lat: 0, lon: 0, tz };
      expect(computeChart({ ...input, hour: null, minute: null }).moonSignUncertain, `${tz} ${day}`).toBe(uncertain);
      // With a known time there is nothing uncertain about it.
      expect(computeChart({ ...input, hour: 9, minute: 30 }).moonSignUncertain).toBe(false);
    }
    expect(unknown.moonSignUncertain).toBe(false); // 66.9 -> 80.9, Gemini throughout
  });
});

describe('computeChart: general behaviour', () => {
  it('takes summer time and historical offsets into account', () => {
    const at = (tz: string, year: number, month: number, day: number, hour: number) =>
      computeChart({ year, month, day, hour, minute: 0, lat: 38.72, lon: -9.14, tz }).utc;
    expect(at('Europe/Lisbon', 1990, 7, 15, 12)).toBe('1990-07-15T11:00:00.000Z');
    expect(at('Europe/Lisbon', 1994, 7, 15, 12)).toBe('1994-07-15T10:00:00.000Z');
    expect(at('Europe/Lisbon', 1975, 1, 15, 12)).toBe('1975-01-15T11:00:00.000Z');
    expect(at('America/Sao_Paulo', 1986, 1, 10, 12)).toBe('1986-01-10T14:00:00.000Z');
    expect(at('America/Sao_Paulo', 1985, 1, 10, 12)).toBe('1985-01-10T15:00:00.000Z');
  });

  it('keeps every number in range for random births all over the world', () => {
    const zones = ['Europe/Lisbon', 'America/Sao_Paulo', 'Africa/Luanda', 'Asia/Tokyo', 'Pacific/Auckland', 'UTC'];
    let seed = 20261221;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return (seed >>> 0) / 0x1_0000_0000;
    };
    const whole = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
    for (let i = 0; i < 300; i += 1) {
      const chart = computeChart({
        year: whole(1900, 2040),
        month: whole(1, 12),
        day: whole(1, 28),
        hour: whole(0, 23),
        minute: whole(0, 59),
        lat: -89 + random() * 178,
        lon: -180 + random() * 360,
        tz: zones[i % zones.length]!,
      });
      const longitudes = [...chart.bodies.map((b) => b.lon), chart.asc!, chart.mc!, ...chart.cusps!];
      for (const lon of longitudes) {
        expect(Number.isFinite(lon)).toBe(true);
        expect(lon).toBeGreaterThanOrEqual(0);
        expect(lon).toBeLessThan(360);
      }
      for (const body of chart.bodies) {
        expect(body.house).toBeGreaterThanOrEqual(1);
        expect(body.house).toBeLessThanOrEqual(12);
        if (body.id === 'sun' || body.id === 'moon') expect(body.retrograde).toBe(false);
        if (body.id === 'node') expect(body.retrograde).toBe(true);
      }
      expect(chart.sunSign).toBe(chart.bodies[0]!.sign);
      expect(chart.moonSign).toBe(chart.bodies[1]!.sign);
      expect(chart.ascSign).toBe(Math.floor(chart.asc! / 30));
      expect(chart.moonPhase.angle).toBeGreaterThanOrEqual(0);
      expect(chart.moonPhase.angle).toBeLessThan(360);
      expect(chart.moonPhase.illumination).toBeGreaterThanOrEqual(0);
      expect(chart.moonPhase.illumination).toBeLessThanOrEqual(1);
      expectSortedByOrb(chart.aspects);
      for (const aspect of chart.aspects) {
        const pair = [aspect.a, aspect.b];
        expect(pair.includes('asc') && pair.includes('mc')).toBe(false);
        if (pair.includes('node')) expect(['conjunction', 'opposition']).toContain(aspect.type);
        expect(aspect.orb).toBeLessThanOrEqual(8);
      }
      // Mercury and Venus never stray far from the Sun: a cheap sanity check on the geometry.
      expect(diff(lonOf(chart, 'mercury'), lonOf(chart, 'sun'))).toBeLessThan(28.5);
      expect(diff(lonOf(chart, 'venus'), lonOf(chart, 'sun'))).toBeLessThan(48);
    }
  });

  it('never pairs the ascendant with the midheaven, even when they are square', () => {
    // Quito, 2000-01-01 12:00 UT: Swiss Ephemeris gives ASC 290.40, MC 203.76, 86.6 degrees apart.
    const chart = computeChart({
      year: 2000,
      month: 1,
      day: 1,
      hour: 12,
      minute: 0,
      lat: -0.1807,
      lon: -78.4678,
      tz: 'UTC',
    });
    expect(Math.abs(diff(chart.asc!, chart.mc!) - 90)).toBeLessThan(4);
    expect(chart.aspects.some((a) => a.a === 'asc' && a.b === 'mc')).toBe(false);
  });

  it('rejects input that cannot be a birth', () => {
    const base = { ...REVOLUTION };
    expect(() => computeChart({ ...base, month: 2, day: 30 })).toThrow(RangeError);
    expect(() => computeChart({ ...base, month: 13 })).toThrow(RangeError);
    expect(() => computeChart({ ...base, year: 1975, month: 2, day: 29 })).toThrow(RangeError);
    expect(() => computeChart({ ...base, hour: 24 })).toThrow(RangeError);
    expect(() => computeChart({ ...base, minute: 60 })).toThrow(RangeError);
    expect(() => computeChart({ ...base, hour: 10.5 })).toThrow(RangeError);
    expect(() => computeChart({ ...base, lat: 91 })).toThrow(RangeError);
    expect(() => computeChart({ ...base, lon: 181 })).toThrow(RangeError);
    expect(() => computeChart({ ...base, lat: Number.NaN })).toThrow(RangeError);
    expect(() => computeChart({ ...base, tz: 'Europe/Atlantis' })).toThrow(RangeError);
    expect(() => computeChart({ ...base, year: 1976, month: 2, day: 29 })).not.toThrow();
  });
});

/**
 * JPL Horizons (same query as above) for local noon of three days:
 *   2026-12-21 12:00 UT = noon in Lisbon; 2000-01-01 12:00 UT = noon UTC;
 *   1987-03-01 06:00 UT = noon at UTC+6.
 */
const HORIZONS_NOON = {
  '2026-12-21': {
    sun: 269.6251446,
    moon: 53.5598847,
    mercury: 263.3154227,
    venus: 223.4645214,
    mars: 158.0976743,
    jupiter: 146.9073209,
    saturn: 8.0321388,
    uranus: 62.6525187,
    neptune: 1.6341055,
    pluto: 304.052944,
  },
  '2000-01-01': {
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
  '1987-03-01': {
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
} satisfies Record<string, Record<Exclude<BodyId, 'node'>, number>>;

describe('computeDayTone: the sky of the day', () => {
  const lisbon = computeDayTone({ year: 2026, month: 12, day: 21 }, 'Europe/Lisbon');

  it('reads the sky at local noon', () => {
    expect(lisbon.date).toBe('2026-12-21');
    // The winter solstice falls at 20:50 UT that evening: at noon the Sun is still in Sagittarius.
    expect(lisbon.sunSign).toBe(8);
    expect(lisbon.moonSign).toBe(1);
    const reference = HORIZONS_NOON['2026-12-21'];
    expect(lisbon.moonPhase.angle).toBeCloseTo(reference.moon - reference.sun + 360, 2); // 143.93
    expect(lisbon.moonPhase.name).toBe('waxing-gibbous');
    expect(lisbon.moonPhase.illumination).toBeCloseTo(0.904, 3);
    expect(lisbon.transits).toEqual([]);
    expect(computeDayTone({ year: 2026, month: 1, day: 5 }, 'Europe/Lisbon').date).toBe('2026-01-05');
  });

  it('lists the tight aspects among the transiting bodies', () => {
    // Derived separately from the Horizons longitudes: orb 2 degrees, 3 with the Moon.
    // The Sun-Neptune square is 2.009 degrees wide there, just outside, and stays outside here.
    expectAspects(
      lisbon.aspects,
      [
        ['uranus', 'neptune', 'sextile', 1.0184],
        ['uranus', 'pluto', 'trine', 1.4004],
      ],
      0.01,
    );
    expectAspects(
      computeDayTone({ year: 2000, month: 1, day: 1 }, 'UTC').aspects,
      [
        ['sun', 'saturn', 'trine', 0.0267],
        ['moon', 'uranus', 'square', 1.4854],
        ['venus', 'neptune', 'sextile', 1.6272],
        ['moon', 'saturn', 'opposition', 2.9281], // between 2 and 3: allowed because of the Moon
        ['sun', 'moon', 'sextile', 2.9549],
      ],
      0.01,
    );
    expectAspects(
      computeDayTone({ year: 1987, month: 3, day: 1 }, 'Etc/GMT-6').aspects, // POSIX sign: this is UTC+6
      [
        ['moon', 'uranus', 'square', 0.1528],
        ['sun', 'pluto', 'trine', 0.23],
        ['mercury', 'neptune', 'sextile', 0.5895],
        ['mercury', 'mars', 'sextile', 1.0344],
        ['moon', 'venus', 'sextile', 1.4119],
        ['mars', 'neptune', 'trine', 1.624],
      ],
      0.01,
    );
  });

  it('never involves the node, and keeps to the orbs', () => {
    for (let day = 1; day <= 28; day += 1) {
      const tone = computeDayTone({ year: 2027, month: 2, day }, 'Europe/Lisbon');
      expectSortedByOrb(tone.aspects);
      for (const aspect of tone.aspects) {
        expect([aspect.a, aspect.b]).not.toContain('node');
        expect([aspect.a, aspect.b]).not.toContain('asc');
        expect(aspect.orb).toBeLessThanOrEqual(aspect.a === 'moon' || aspect.b === 'moon' ? 3 : 2);
      }
    }
  });

  it('lists the planets that are retrograde at noon', () => {
    // Signs of the daily motion in Horizons: Jupiter -0.028 and Uranus -0.036 deg/day;
    // Mercury +1.56, Venus +0.90, Mars +0.22, Saturn +0.019, Neptune +0.005, Pluto +0.027.
    expect(lisbon.retrogrades).toEqual(['jupiter', 'uranus']);
    // Mercury -1.06 and Pluto -0.010 deg/day.
    expect(computeDayTone({ year: 1987, month: 3, day: 1 }, 'Etc/GMT-6').retrogrades).toEqual(['mercury', 'pluto']);
    // Saturn -0.020 deg/day.
    expect(computeDayTone({ year: 2000, month: 1, day: 1 }, 'UTC').retrogrades).toEqual(['saturn']);
  });

  it('times the Moon entering a new sign during the local day', () => {
    // Horizons: Moon at 59.9989477 at 22:27:00 UT and 60.0092773 at 22:28:00 UT on 2026-12-21,
    // i.e. it enters Gemini at 22:27:06 UT. The few seconds of difference come from the
    // extrapolated Delta T that astronomy-engine uses for dates after 2020.
    const horizonsIngress = Date.parse('2026-12-21T22:27:06Z');
    expect(lisbon.moonNextSign).toBe(2);
    expect(Math.abs(Date.parse(lisbon.moonSignChangeAt!) - horizonsIngress)).toBeLessThan(15_000);
    expect(lisbon.moonSignChangeAt).toMatch(/^2026-12-21T22:2\d:\d\d\.\d{3}Z$/);

    // The same instant belongs to the 21st in São Paulo and to the 22nd in Tokyo and Auckland.
    const saoPaulo = computeDayTone({ year: 2026, month: 12, day: 21 }, 'America/Sao_Paulo');
    expect(saoPaulo.moonSignChangeAt).toBe(lisbon.moonSignChangeAt);
    const tokyo21 = computeDayTone({ year: 2026, month: 12, day: 21 }, 'Asia/Tokyo');
    expect(tokyo21.moonSignChangeAt).toBeNull();
    expect(tokyo21.moonNextSign).toBeNull();
    const tokyo22 = computeDayTone({ year: 2026, month: 12, day: 22 }, 'Asia/Tokyo');
    expect(tokyo22.moonSignChangeAt).toBe(lisbon.moonSignChangeAt);
    expect(tokyo22.moonNextSign).toBe(2);
    // There the change (07:27 in the morning) comes before noon, so the noon sign is already the new one.
    expect(tokyo22.moonSign).toBe(2);
    expect(utcToLocal(new Date(tokyo22.moonSignChangeAt!), 'Asia/Tokyo')).toMatchObject({ day: 22, hour: 7 });
    expect(tokyo22.sunSign).toBe(9); // and the solstice has passed

    // A day without a change: Horizons has the Moon at 32.04 and 46.27 at the two midnights.
    const quiet = computeDayTone({ year: 2026, month: 12, day: 20 }, 'Europe/Lisbon');
    expect(quiet.moonSign).toBe(1);
    expect(quiet.moonSignChangeAt).toBeNull();
    expect(quiet.moonNextSign).toBeNull();

    // 1 March 1987 at UTC+6: Horizons has 349.11 at local midnight, 356.16 at noon, 3.11 at
    // the next midnight; interpolating puts 0 Aries at about 12:37 UT.
    const pisces = computeDayTone({ year: 1987, month: 3, day: 1 }, 'Etc/GMT-6');
    expect(pisces.moonSign).toBe(11);
    expect(pisces.moonNextSign).toBe(0);
    const at = Date.parse(pisces.moonSignChangeAt!);
    expect(at).toBeGreaterThan(Date.parse('1987-03-01T12:30:00Z'));
    expect(at).toBeLessThan(Date.parse('1987-03-01T12:45:00Z'));
  });

  it('returns the first instant at which the Moon is in the new sign', () => {
    const at = Date.parse(lisbon.moonSignChangeAt!);
    const moonSign = (ms: number) => signOf(bodyLongitude('moon', MakeTime(new Date(ms))));
    expect(moonSign(at - 1)).toBe(1);
    expect(moonSign(at)).toBe(2);
    expect(bodyLongitude('moon', MakeTime(new Date(at))) - 60).toBeLessThan(1e-6);
  });

  it('rejects impossible dates and zones', () => {
    expect(() => computeDayTone({ year: 2026, month: 2, day: 29 }, 'Europe/Lisbon')).toThrow(RangeError);
    expect(() => computeDayTone({ year: 2026, month: 12, day: 21 }, 'Mars/Olympus')).toThrow(RangeError);
  });
});

type TransitRow = [transit: BodyId, natal: ChartPoint, type: AspectType, orb: number];

function expectTransits(actual: Transit[], expected: TransitRow[], orbTolerance: number): void {
  expect(actual.map((t) => [t.transit, t.natal, t.type])).toEqual(expected.map(([t, n, type]) => [t, n, type]));
  actual.forEach((transit, i) => {
    expect(Math.abs(transit.orb - expected[i]![3]), `${transit.transit}-${transit.natal}`).toBeLessThan(orbTolerance);
  });
}

describe('computeDayTone: transits to a natal chart', () => {
  const natal = computeChart(REVOLUTION);
  const tone = computeDayTone({ year: 2026, month: 12, day: 21 }, 'Europe/Lisbon', natal);

  it('finds the transits implied by the reference positions', () => {
    // Worked out separately from the Horizons sky of 2026-12-21 12:00 UT against the Swiss
    // Ephemeris natal positions: orb 1.5 degrees, 2.5 for the transiting Moon.
    // Two near-exact contacts are left out on purpose, both a planet against its own natal
    // place by trine: Mercury (0.37) and Pluto (0.65). Jupiter sextile natal Uranus, at
    // 1.53, is just too wide.
    expectTransits(
      tone.transits,
      [
        ['pluto', 'sun', 'square', 0.3371],
        ['mercury', 'asc', 'conjunction', 0.5085],
        ['sun', 'saturn', 'opposition', 0.9017],
        ['saturn', 'moon', 'sextile', 0.9386],
        ['mars', 'moon', 'square', 1.0041],
        ['mars', 'neptune', 'square', 1.0257],
        ['saturn', 'neptune', 'trine', 1.0912],
        ['neptune', 'saturn', 'square', 1.1073],
        ['neptune', 'mars', 'square', 1.1243],
        ['mercury', 'node', 'conjunction', 1.4262],
      ],
      0.01,
    );
    expectSortedByOrb(tone.transits);
    expect(tone.transits.some((t) => t.transit === t.natal)).toBe(false);
  });

  it('does not change the rest of the day tone', () => {
    const { transits: _withNatal, ...rest } = tone;
    const { transits: withoutNatal, ...plain } = computeDayTone({ year: 2026, month: 12, day: 21 }, 'Europe/Lisbon');
    expect(rest).toEqual(plain);
    expect(withoutNatal).toEqual([]);
    expect(computeDayTone({ year: 2026, month: 12, day: 21 }, 'Europe/Lisbon', null).transits).toEqual([]);
  });

  it('leaves the angles out when the natal time is unknown', () => {
    const unknown = computeChart({ ...REVOLUTION, hour: null, minute: null });
    const transits = computeDayTone({ year: 2026, month: 12, day: 21 }, 'Europe/Lisbon', unknown).transits;
    expect(transits.length).toBeGreaterThan(0);
    expect(transits.some((t) => t.natal === 'asc' || t.natal === 'mc')).toBe(false);
    expect(tone.transits.some((t) => t.natal === 'asc')).toBe(true);
  });

  it('leaves the natal Moon out too when the natal time is unknown: it may be degrees away', () => {
    const unknown = computeChart({ ...REVOLUTION, hour: null, minute: null });
    const transits = computeDayTone({ year: 2026, month: 12, day: 21 }, 'Europe/Lisbon', unknown).transits;
    expect(transits.some((t) => t.natal === 'moon')).toBe(false);
    // With the time known, the same day does touch the natal Moon (see the reference list above).
    expect(tone.transits.some((t) => t.natal === 'moon')).toBe(true);
    // The other natal bodies barely move in a day, so they stay.
    expect(transits.some((t) => t.natal === 'sun')).toBe(true);
  });

  it('counts a body on its own natal place only as a return or half-return', () => {
    // The chart of the same noon: every transiting body sits exactly on its natal position.
    const sameNoon = computeChart({ year: 2026, month: 12, day: 21, hour: 12, minute: 0, lat: 38.72, lon: -9.14, tz: 'Europe/Lisbon' });
    const returns = computeDayTone({ year: 2026, month: 12, day: 21 }, 'Europe/Lisbon', sameNoon).transits;
    for (const id of PLANETS) {
      expect(returns).toContainEqual({ transit: id, natal: id, type: 'conjunction', orb: 0 });
    }
    // Shift the natal chart a quarter turn: all the squares to self vanish; half a turn: oppositions stay.
    const shifted = (by: number): Chart => ({
      ...sameNoon,
      bodies: sameNoon.bodies.map((b) => ({ ...b, lon: (b.lon + by) % 360 })),
      asc: null,
      mc: null,
    });
    for (const [by, kept] of [
      [60, false],
      [90, false],
      [120, false],
      [180, true],
    ] as const) {
      const own = computeDayTone({ year: 2026, month: 12, day: 21 }, 'Europe/Lisbon', shifted(by)).transits.filter(
        (t) => t.transit === t.natal,
      );
      expect(own.length, `shift ${by}`).toBe(kept ? 10 : 0);
      if (kept) for (const t of own) expect(t.type).toBe('opposition');
    }
  });

  it('respects the transit orbs: 1.5 degrees, 2.5 for the transiting Moon', () => {
    for (let day = 1; day <= 28; day += 1) {
      const transits = computeDayTone({ year: 2027, month: 2, day }, 'Europe/Lisbon', natal).transits;
      expectSortedByOrb(transits);
      for (const t of transits) {
        expect(t.transit).not.toBe('node');
        expect(t.orb).toBeLessThanOrEqual(t.transit === 'moon' ? 2.5 : 1.5);
        if (t.transit === t.natal) expect(['conjunction', 'opposition']).toContain(t.type);
      }
    }
  });
});
