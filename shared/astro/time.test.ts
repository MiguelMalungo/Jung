import { describe, expect, it } from 'vitest';
import { isCivilDate, utcToLocal, zonedTimeToUtc } from './time';

const iso = (date: Date): string => date.toISOString().replace('.000Z', 'Z');

type Case = [tz: string, y: number, mo: number, d: number, h: number, mi: number, utc: string, note?: string];

// Expected instants come from the IANA tz database, read independently of Node's ICU copy:
// `zdump -v` and Python's zoneinfo on the system zoneinfo files (tzdb 2026f).
const TZDB_CASES: Case[] = [
  // Portugal
  ['Europe/Lisbon', 1990, 7, 15, 12, 0, '1990-07-15T11:00:00Z', 'WEST, UTC+1'],
  ['Europe/Lisbon', 1994, 7, 15, 12, 0, '1994-07-15T10:00:00Z', 'CEST: Portugal kept Central European Time 1992-1996'],
  ['Europe/Lisbon', 1975, 1, 15, 12, 0, '1975-01-15T11:00:00Z', 'CET all year from 1966-10-02 to 1976-09-26'],
  ['Europe/Lisbon', 1974, 4, 25, 0, 20, '1974-04-24T23:20:00Z', 'CET'],
  ['Europe/Lisbon', 1945, 7, 1, 12, 0, '1945-07-01T10:00:00Z', 'wartime double summer time, UTC+2'],
  ['Europe/Lisbon', 1912, 1, 1, 12, 0, '1912-01-01T12:00:00Z', 'first day of WET'],
  ['Europe/Lisbon', 1911, 12, 31, 23, 0, '1911-12-31T23:36:45Z', 'Lisbon mean time, UTC-0:36:45'],
  ['Europe/Lisbon', 1900, 6, 15, 12, 0, '1900-06-15T12:36:45Z', 'Lisbon mean time, UTC-0:36:45'],
  ['Europe/Lisbon', 1992, 9, 27, 1, 30, '1992-09-27T00:30:00Z', 'WEST -> CET, no jump'],
  ['Europe/Lisbon', 1996, 3, 31, 1, 30, '1996-03-31T00:30:00Z', 'CET -> WEST, no jump'],
  ['Atlantic/Azores', 1980, 7, 1, 12, 0, '1980-07-01T13:00:00Z'],
  ['Atlantic/Azores', 1993, 3, 28, 0, 30, '1993-03-28T00:30:00Z'],
  ['Atlantic/Madeira', 1970, 7, 1, 12, 0, '1970-07-01T12:00:00Z'],
  // Brazil. Daylight time was not observed between 1968 and November 1985, so January 1985
  // is plain UTC-3 (15:00Z, not 14:00Z); January 1986 is the first modern summer at UTC-2.
  ['America/Sao_Paulo', 1985, 1, 10, 12, 0, '1985-01-10T15:00:00Z', 'standard time, UTC-3'],
  ['America/Sao_Paulo', 1986, 1, 10, 12, 0, '1986-01-10T14:00:00Z', 'summer time, UTC-2'],
  // Other Portuguese-speaking places
  ['Africa/Luanda', 1960, 7, 1, 12, 0, '1960-07-01T11:00:00Z'],
  ['Africa/Luanda', 1975, 11, 11, 0, 0, '1975-11-10T23:00:00Z'],
  ['Africa/Maputo', 1960, 7, 1, 12, 0, '1960-07-01T10:00:00Z'],
  ['Africa/Maputo', 1975, 6, 25, 0, 0, '1975-06-24T22:00:00Z'],
  ['Atlantic/Cape_Verde', 1970, 7, 1, 12, 0, '1970-07-01T14:00:00Z'],
  ['Africa/Bissau', 1970, 7, 1, 12, 0, '1970-07-01T13:00:00Z'],
  ['Africa/Sao_Tome', 2018, 6, 1, 12, 0, '2018-06-01T11:00:00Z'],
  ['Asia/Macau', 1970, 7, 1, 12, 0, '1970-07-01T03:00:00Z'],
  ['Asia/Dili', 1970, 7, 1, 12, 0, '1970-07-01T03:00:00Z'],
  // Elsewhere
  ['America/New_York', 1950, 7, 4, 12, 0, '1950-07-04T16:00:00Z'],
  ['Europe/London', 1970, 1, 15, 12, 0, '1970-01-15T11:00:00Z', 'British Standard Time, UTC+1 in winter'],
  ['Asia/Kolkata', 1944, 6, 1, 12, 0, '1944-06-01T05:30:00Z', 'wartime UTC+6:30'],
];

// A wall time that never happens is shifted forward by the length of the gap.
const GAP_CASES: Case[] = [
  ['Europe/Lisbon', 2021, 3, 28, 1, 30, '2021-03-28T01:30:00Z', 'read as 02:30 WEST'],
  ['Europe/Lisbon', 2021, 3, 28, 1, 0, '2021-03-28T01:00:00Z', 'read as 02:00 WEST'],
  ['Europe/Lisbon', 1966, 4, 3, 2, 30, '1966-04-03T02:30:00Z', 'read as 03:30 WEST'],
  ['America/New_York', 2021, 3, 14, 2, 30, '2021-03-14T07:30:00Z', 'read as 03:30 EDT'],
  ['America/Sao_Paulo', 2018, 11, 4, 0, 0, '2018-11-04T03:00:00Z', 'midnight does not exist: read as 01:00'],
  ['America/Sao_Paulo', 2018, 11, 4, 0, 30, '2018-11-04T03:30:00Z', 'read as 01:30'],
  ['Australia/Lord_Howe', 2021, 10, 3, 2, 15, '2021-10-02T15:45:00Z', 'half-hour gap: read as 02:45'],
  ['Pacific/Apia', 2011, 12, 30, 12, 0, '2011-12-30T22:00:00Z', 'the skipped day: read as noon on the 31st'],
];

// A wall time that happens twice resolves to the earlier instant.
const OVERLAP_CASES: Case[] = [
  ['Europe/Lisbon', 2021, 10, 31, 1, 30, '2021-10-31T00:30:00Z', 'first pass, WEST'],
  ['Europe/Lisbon', 2021, 10, 31, 1, 0, '2021-10-31T00:00:00Z', 'first pass, WEST'],
  ['Europe/Lisbon', 1976, 9, 26, 0, 30, '1976-09-25T23:30:00Z', 'CET -> WET'],
  ['America/New_York', 2021, 11, 7, 1, 30, '2021-11-07T05:30:00Z', 'first pass, EDT'],
  ['America/Sao_Paulo', 2018, 2, 17, 23, 30, '2018-02-18T01:30:00Z', 'first pass, UTC-2'],
  ['Australia/Lord_Howe', 2021, 4, 4, 1, 45, '2021-04-03T14:45:00Z', 'half-hour overlap'],
];

describe('zonedTimeToUtc', () => {
  it.each(TZDB_CASES)('%s %i-%i-%i %i:%i -> %s', (tz, y, mo, d, h, mi, utc) => {
    expect(iso(zonedTimeToUtc(y, mo, d, h, mi, tz))).toBe(utc);
  });

  it.each(GAP_CASES)('gap: %s %i-%i-%i %i:%i shifts forward to %s', (tz, y, mo, d, h, mi, utc) => {
    const instant = zonedTimeToUtc(y, mo, d, h, mi, tz);
    expect(iso(instant)).toBe(utc);
    // The requested wall time does not exist, so the clock shows something later.
    const shown = utcToLocal(instant, tz);
    expect([shown.year, shown.month, shown.day, shown.hour, shown.minute]).not.toEqual([y, mo, d, h, mi]);
  });

  it.each(OVERLAP_CASES)('overlap: %s %i-%i-%i %i:%i takes the earlier instant %s', (tz, y, mo, d, h, mi, utc) => {
    const instant = zonedTimeToUtc(y, mo, d, h, mi, tz);
    expect(iso(instant)).toBe(utc);
    expect(utcToLocal(instant, tz)).toEqual({ year: y, month: mo, day: d, hour: h, minute: mi });
    // The same wall time comes round again later: that later instant must not be the answer.
    const laterTwin = [30, 60].map((minutes) => new Date(instant.getTime() + minutes * 60_000)).find((later) => {
      const l = utcToLocal(later, tz);
      return l.day === d && l.hour === h && l.minute === mi;
    });
    expect(laterTwin).toBeDefined();
  });

  it('just outside a transition is unaffected', () => {
    expect(iso(zonedTimeToUtc(2021, 3, 28, 0, 59, 'Europe/Lisbon'))).toBe('2021-03-28T00:59:00Z');
    expect(iso(zonedTimeToUtc(2021, 3, 28, 2, 0, 'Europe/Lisbon'))).toBe('2021-03-28T01:00:00Z');
    expect(iso(zonedTimeToUtc(2021, 10, 31, 0, 59, 'Europe/Lisbon'))).toBe('2021-10-30T23:59:00Z');
    expect(iso(zonedTimeToUtc(2021, 10, 31, 2, 0, 'Europe/Lisbon'))).toBe('2021-10-31T02:00:00Z');
  });

  it('rolls over out-of-range fields, so day + 1 at 00:00 is the end of the civil day', () => {
    expect(iso(zonedTimeToUtc(2024, 2, 30, 0, 0, 'UTC'))).toBe('2024-03-01T00:00:00Z');
    expect(iso(zonedTimeToUtc(2023, 12, 32, 0, 0, 'UTC'))).toBe('2024-01-01T00:00:00Z');
    expect(iso(zonedTimeToUtc(2024, 6, 15, 24, 0, 'Europe/Lisbon'))).toBe('2024-06-15T23:00:00Z');
    // A 23-hour day and a 25-hour day in Lisbon.
    const length = (y: number, mo: number, d: number) =>
      (zonedTimeToUtc(y, mo, d + 1, 0, 0, 'Europe/Lisbon').getTime() -
        zonedTimeToUtc(y, mo, d, 0, 0, 'Europe/Lisbon').getTime()) /
      3_600_000;
    expect(length(2021, 3, 28)).toBe(23);
    expect(length(2021, 10, 31)).toBe(25);
    expect(length(2021, 6, 1)).toBe(24);
  });

  it('rejects unknown zones and non-finite input', () => {
    expect(() => zonedTimeToUtc(2000, 1, 1, 0, 0, 'Europe/Atlantis')).toThrow(RangeError);
    expect(() => zonedTimeToUtc(Number.NaN, 1, 1, 0, 0, 'UTC')).toThrow(RangeError);
  });
});

describe('utcToLocal', () => {
  it('reads the wall clock of a zone', () => {
    expect(utcToLocal(new Date('1994-07-15T10:00:00Z'), 'Europe/Lisbon')).toEqual({
      year: 1994,
      month: 7,
      day: 15,
      hour: 12,
      minute: 0,
    });
    expect(utcToLocal(new Date('1986-01-10T01:30:00Z'), 'America/Sao_Paulo')).toEqual({
      year: 1986,
      month: 1,
      day: 9,
      hour: 23,
      minute: 30,
    });
    // Midnight is hour 0 of the new day, never hour 24 of the old one.
    expect(utcToLocal(new Date('2024-01-01T00:00:00Z'), 'Europe/Lisbon')).toEqual({
      year: 2024,
      month: 1,
      day: 1,
      hour: 0,
      minute: 0,
    });
    // Local mean time carries seconds; they are dropped, not rounded.
    expect(utcToLocal(new Date('1900-06-15T12:36:45Z'), 'Europe/Lisbon')).toEqual({
      year: 1900,
      month: 6,
      day: 15,
      hour: 12,
      minute: 0,
    });
  });

  it('round-trips with zonedTimeToUtc for random instants from 1940 to 2100', () => {
    const zones = [
      'Europe/Lisbon',
      'Atlantic/Azores',
      'America/Sao_Paulo',
      'America/New_York',
      'America/St_Johns',
      'Africa/Maputo',
      'Asia/Kolkata',
      'Asia/Kathmandu',
      'Australia/Lord_Howe',
      'Pacific/Apia',
      'UTC',
    ];
    // Small deterministic generator so a failure can be reproduced.
    let seed = 0x1f2e3d4c;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return (seed >>> 0) / 0x1_0000_0000;
    };
    const from = Date.UTC(1940, 0, 1);
    const to = Date.UTC(2100, 0, 1);
    let checked = 0;
    let secondPasses = 0;
    for (let i = 0; i < 4000; i += 1) {
      const tz = zones[i % zones.length]!;
      const instant = new Date(Math.floor((from + random() * (to - from)) / 60_000) * 60_000);
      const local = utcToLocal(instant, tz);
      const back = zonedTimeToUtc(local.year, local.month, local.day, local.hour, local.minute, tz);
      // Whatever instant comes back must show the same wall time...
      expect(utcToLocal(back, tz)).toEqual(local);
      // ...and be the same instant, unless this was the second pass through a repeated hour.
      if (back.getTime() !== instant.getTime()) {
        secondPasses += 1;
        expect(back.getTime()).toBeLessThan(instant.getTime());
        expect(instant.getTime() - back.getTime()).toBeLessThanOrEqual(3 * 3_600_000);
      }
      checked += 1;
    }
    expect(checked).toBe(4000);
    expect(secondPasses).toBeLessThan(10);
  });

  it('round-trips every minute across a spring-forward and a fall-back night', () => {
    for (const [start, tz] of [
      ['2021-03-27T22:00:00Z', 'Europe/Lisbon'],
      ['2021-10-30T22:00:00Z', 'Europe/Lisbon'],
      ['2018-11-04T00:00:00Z', 'America/Sao_Paulo'],
      ['2018-02-17T23:00:00Z', 'America/Sao_Paulo'],
    ] as const) {
      const begin = new Date(start).getTime();
      for (let minute = 0; minute < 6 * 60; minute += 1) {
        const instant = new Date(begin + minute * 60_000);
        const local = utcToLocal(instant, tz);
        const back = zonedTimeToUtc(local.year, local.month, local.day, local.hour, local.minute, tz);
        expect(utcToLocal(back, tz)).toEqual(local);
        expect(back.getTime()).toBeLessThanOrEqual(instant.getTime());
      }
    }
  });
});

describe('isCivilDate', () => {
  it('accepts real days and rejects impossible ones', () => {
    expect(isCivilDate(2024, 2, 29)).toBe(true);
    expect(isCivilDate(2023, 2, 29)).toBe(false);
    expect(isCivilDate(1900, 2, 29)).toBe(false);
    expect(isCivilDate(2000, 2, 29)).toBe(true);
    expect(isCivilDate(2024, 4, 31)).toBe(false);
    expect(isCivilDate(2024, 13, 1)).toBe(false);
    expect(isCivilDate(2024, 0, 10)).toBe(false);
    expect(isCivilDate(2024, 6, 15.5)).toBe(false);
  });
});
