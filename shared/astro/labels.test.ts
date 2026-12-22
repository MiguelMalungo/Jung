import { describe, expect, it } from 'vitest';
import {
  ASPECT_NAMES_PT,
  BODY_NAMES_PT,
  MOON_PHASE_NAMES_PT,
  POINT_NAMES_PT,
  SIGN_NAMES_PT,
  formatPosition,
} from './index';

describe('European Portuguese labels', () => {
  it('names the twelve signs in order', () => {
    expect(SIGN_NAMES_PT).toEqual([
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
    ]);
  });

  it('names the bodies and the chart points', () => {
    expect(BODY_NAMES_PT).toEqual({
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
    });
    expect(POINT_NAMES_PT).toEqual({ ...BODY_NAMES_PT, asc: 'Ascendente', mc: 'Meio do Céu' });
  });

  it('names the aspects and the phases of the Moon', () => {
    expect(ASPECT_NAMES_PT).toEqual({
      conjunction: 'conjunção',
      sextile: 'sextil',
      square: 'quadratura',
      trine: 'trígono',
      opposition: 'oposição',
    });
    expect(MOON_PHASE_NAMES_PT).toEqual({
      new: 'Lua nova',
      'waxing-crescent': 'Lua crescente',
      'first-quarter': 'Quarto crescente',
      'waxing-gibbous': 'Gibosa crescente',
      full: 'Lua cheia',
      'waning-gibbous': 'Gibosa minguante',
      'last-quarter': 'Quarto minguante',
      'waning-crescent': 'Lua minguante',
    });
  });

  it('is written in composed Unicode, so the strings compare equal to typed text', () => {
    const all = [
      ...SIGN_NAMES_PT,
      ...Object.values(POINT_NAMES_PT),
      ...Object.values(ASPECT_NAMES_PT),
      ...Object.values(MOON_PHASE_NAMES_PT),
    ];
    for (const label of all) expect(label).toBe(label.normalize('NFC'));
  });
});

describe('formatPosition', () => {
  it('writes degrees and minutes inside the sign', () => {
    expect(formatPosition(132 + 34 / 60)).toBe('12°34′ Leão');
    expect(formatPosition(0)).toBe('0°00′ Carneiro');
    expect(formatPosition(34.3900763)).toBe('4°23′ Touro');
    expect(formatPosition(263.8239486)).toBe('23°49′ Sagitário');
    expect(formatPosition(300)).toBe('0°00′ Aquário');
    expect(formatPosition(95.5)).toBe('5°30′ Caranguejo');
  });

  it('truncates the minutes instead of rounding into the next degree or sign', () => {
    expect(formatPosition(29.9999)).toBe('29°59′ Carneiro');
    expect(formatPosition(359.99999)).toBe('29°59′ Peixes');
    expect(formatPosition(12.9999)).toBe('12°59′ Carneiro');
    expect(formatPosition(59.991666)).toBe('29°59′ Touro');
  });

  it('is not thrown off by binary rounding of exact minutes', () => {
    for (let sign = 0; sign < 12; sign += 1) {
      for (const [degrees, minutes] of [
        [0, 1],
        [7, 5],
        [12, 34],
        [19, 20],
        [29, 59],
      ] as const) {
        const lon = sign * 30 + degrees + minutes / 60;
        expect(formatPosition(lon)).toBe(`${degrees}°${String(minutes).padStart(2, '0')}′ ${SIGN_NAMES_PT[sign]}`);
      }
    }
  });

  it('normalises longitudes outside 0-360', () => {
    expect(formatPosition(360)).toBe('0°00′ Carneiro');
    expect(formatPosition(-0.5)).toBe('29°30′ Peixes');
    expect(formatPosition(492.5)).toBe('12°30′ Leão');
  });
});
