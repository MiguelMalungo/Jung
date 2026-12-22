// Contract for the astrology engine. Pure data types: no DOM, no Node APIs.
// Longitudes are tropical ecliptic longitudes of date, in degrees, 0 <= lon < 360.
// Signs are indexed 0 (Aries) to 11 (Pisces).

export type BodyId =
  | 'sun'
  | 'moon'
  | 'mercury'
  | 'venus'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto'
  | 'node'; // mean lunar north node

export type ChartPoint = BodyId | 'asc' | 'mc';

export type AspectType = 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition';

export type MoonPhaseName =
  | 'new'
  | 'waxing-crescent'
  | 'first-quarter'
  | 'waxing-gibbous'
  | 'full'
  | 'waning-gibbous'
  | 'last-quarter'
  | 'waning-crescent';

export interface BirthInput {
  /** Civil calendar date at the birthplace. */
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  /** Civil clock time at the birthplace. Both null when the birth time is unknown. */
  hour: number | null; // 0-23
  minute: number | null; // 0-59
  /** Degrees. North and east are positive. */
  lat: number;
  lon: number;
  /** IANA time zone of the birthplace, e.g. "Europe/Lisbon". */
  tz: string;
}

export interface BodyPosition {
  id: BodyId;
  lon: number;
  sign: number; // 0-11
  degree: number; // 0 <= degree < 30, position inside the sign
  retrograde: boolean;
  /** 1-12, or null when the birth time is unknown. */
  house: number | null;
}

export interface Aspect {
  a: ChartPoint;
  b: ChartPoint;
  type: AspectType;
  /** Absolute distance from the exact aspect angle, in degrees. */
  orb: number;
}

export interface MoonPhase {
  /** Elongation of the Moon from the Sun, 0-360 (0 = new, 180 = full). */
  angle: number;
  name: MoonPhaseName;
  /** Illuminated fraction, 0-1. */
  illumination: number;
}

export interface Chart {
  /** ISO 8601 UTC instant the chart was computed for. */
  utc: string;
  /** False when hour/minute were null: computed for local noon, no angles or houses. */
  timeKnown: boolean;
  bodies: BodyPosition[];
  asc: number | null;
  mc: number | null;
  /** 12 cusp longitudes, index 0 = house 1. Null when the time is unknown. */
  cusps: number[] | null;
  houseSystem: 'placidus' | 'whole-sign' | null;
  /** Major aspects between bodies (and asc/mc when known), sorted by orb. */
  aspects: Aspect[];
  moonPhase: MoonPhase;
  sunSign: number;
  moonSign: number;
  ascSign: number | null;
  /** True when the time is unknown and the Moon changes sign during that civil day. */
  moonSignUncertain: boolean;
}

export interface Transit {
  transit: BodyId;
  natal: ChartPoint;
  type: AspectType;
  orb: number;
}

export interface DayTone {
  /** Local civil date, YYYY-MM-DD. */
  date: string;
  sunSign: number;
  moonSign: number;
  /** ISO UTC instant when the Moon enters a new sign during that local day, else null. */
  moonSignChangeAt: string | null;
  /** Sign the Moon enters at moonSignChangeAt, else null. */
  moonNextSign: number | null;
  moonPhase: MoonPhase;
  /** Major aspects between transiting bodies at local noon (node excluded), tight orbs, sorted by orb. */
  aspects: Aspect[];
  /** Transiting bodies in major aspect to natal points at local noon, sorted by orb. Empty without a natal chart. */
  transits: Transit[];
  /** Planets (mercury..pluto) that are retrograde at local noon. */
  retrogrades: BodyId[];
}
