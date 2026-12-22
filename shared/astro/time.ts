// Civil (wall-clock) time in an IANA zone <-> UTC instants.
// Built on Intl.DateTimeFormat only, so it runs unchanged in the browser and in Node
// and follows whatever tz database the runtime ships (including pre-1970 history).

export interface LocalDateTime {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
}

const DAY_MS = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(tz: string): Intl.DateTimeFormat {
  let formatter = formatters.get(tz);
  if (!formatter) {
    // Throws RangeError for an unknown zone, which is what callers should see.
    formatter = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(tz, formatter);
  }
  return formatter;
}

/** Epoch milliseconds of civil fields read as if they were UTC. Out-of-range fields roll over. */
function civilMs(year: number, month: number, day: number, hour: number, minute: number, second = 0): number {
  // Not Date.UTC: that maps years 0-99 to 1900-1999.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  return date.getTime();
}

interface WallClock extends LocalDateTime {
  second: number;
}

/** The wall-clock reading in `tz` at the UTC instant `ms`. */
function wallClock(ms: number, tz: string): WallClock {
  const fields: WallClock = { year: 0, month: 1, day: 1, hour: 0, minute: 0, second: 0 };
  for (const part of formatterFor(tz).formatToParts(ms)) {
    switch (part.type) {
      case 'year':
      case 'month':
      case 'day':
      case 'hour':
      case 'minute':
      case 'second':
        fields[part.type] = Number(part.value);
        break;
      default:
        break;
    }
  }
  // Some engines have printed midnight as 24 even when asked for the h23 cycle.
  if (fields.hour === 24) fields.hour = 0;
  return fields;
}

/**
 * UTC offset of `tz` at the instant `ms`, in milliseconds east of Greenwich.
 * Whole seconds: local mean time offsets such as Lisbon's -0:36:45 before 1912 are kept exactly.
 */
function offsetMs(ms: number, tz: string): number {
  const whole = Math.floor(ms / 1000) * 1000;
  const w = wallClock(whole, tz);
  return civilMs(w.year, w.month, w.day, w.hour, w.minute, w.second) - whole;
}

/**
 * Converts a civil time in an IANA zone to the UTC instant.
 *
 * - A time that occurs twice (clocks set back) resolves to the earlier instant.
 * - A time that never occurs (clocks set forward) is shifted forward by the length of the gap,
 *   e.g. 01:30 on the night Lisbon jumps from 01:00 to 02:00 is read as 02:30.
 *
 * Fields outside their usual range roll over (day 32, hour 24, ...), which makes
 * "midnight at the end of this day" simply `day + 1, 0, 0`.
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  tz: string,
): Date {
  const wall = civilMs(year, month, day, hour, minute);
  if (!Number.isFinite(wall)) {
    throw new RangeError(`Invalid civil date/time: ${year}-${month}-${day} ${hour}:${minute}`);
  }

  // No zone is more than 14 h from UTC, so the true instant lies within a day of `wall`.
  // Sampling the offset a day either side brackets any transition that could matter.
  const before = offsetMs(wall - DAY_MS, tz);
  const after = offsetMs(wall + DAY_MS, tz);
  if (before === after) return new Date(wall - before);

  // The larger offset gives the earlier instant. Try it first so an overlap resolves early.
  const early = wall - Math.max(before, after);
  if (offsetMs(early, tz) === wall - early) return new Date(early);

  // Otherwise the smaller offset is either the valid reading, or, when neither candidate
  // round-trips, the wall time fell into a gap and this is the same time shifted forward.
  return new Date(wall - Math.min(before, after));
}

/** The civil date and time shown by clocks in `tz` at the given instant (seconds dropped). */
export function utcToLocal(instant: Date, tz: string): LocalDateTime {
  const ms = instant.getTime();
  if (!Number.isFinite(ms)) throw new RangeError('Invalid Date');
  const { year, month, day, hour, minute } = wallClock(Math.floor(ms / 1000) * 1000, tz);
  return { year, month, day, hour, minute };
}

/** True when year-month-day names a real day of the Gregorian calendar. */
export function isCivilDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(civilMs(year, month, day, 0, 0));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
