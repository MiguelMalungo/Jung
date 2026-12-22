// Words for the sky of the day. Astrology is used here as a symbolic language that
// sets a tone, never as a rule or a prediction, so the phrasing stays soft on purpose.
import { ASPECT_NAMES_PT, BODY_NAMES_PT, MOON_PHASE_NAMES_PT, POINT_NAMES_PT, SIGN_NAMES_PT } from '../shared/astro';
import type { DayTone, MoonPhaseName } from '../shared/astro/types';
import { localParts } from './util';

/** What the Moon's sign tends to colour, as an invitation. Indexed by sign. */
const MOON_SIGN_TONE: string[] = [
  'pede movimento e respostas rápidas; repara no que te apetece começar antes de pensares duas vezes',
  'pede devagar: corpo, chão e uma coisa de cada vez',
  'solta a língua e a curiosidade; é um bom dia para perguntar em vez de presumir',
  'vira a atenção para casa e para quem te é próximo; o que sentes vem mais à superfície',
  'gosta de ser vista; repara onde procuras aplauso e onde te apetece simplesmente brincar',
  'afina o olhar para o pormenor; útil para arrumar, perigoso para te criticares',
  'procura equilíbrio e companhia; repara no que calas para manter a paz',
  'vai ao fundo; o que costuma ficar escondido pede hoje para ser olhado de frente',
  'alarga o horizonte; apetece sentido, estrada e dizer as coisas como são',
  'puxa pela disciplina e pelo dever; repara se o rigor te serve ou te endurece',
  'dá distância e ideias; bom para ver o padrão, fácil para fugir ao que sentes',
  'dissolve contornos; sonho, compaixão e alguma névoa, por isso vai com calma nas certezas',
];

const PHASE_TONE: Record<MoonPhaseName, string> = {
  new: 'Com a Lua nova, o dia convida a começar em silêncio, antes de mostrar.',
  'waxing-crescent': 'A Lua cresce: o que é novo ainda é frágil e pede um primeiro gesto.',
  'first-quarter': 'No quarto crescente há tensão entre o que queres e o que te trava; é a altura de decidir um passo.',
  'waxing-gibbous': 'A Lua quase cheia pede afinação: ajustar, em vez de recomeçar.',
  full: 'Com a Lua cheia, o que estava na sombra fica mais à vista, em ti e nos outros.',
  'waning-gibbous': 'A Lua começa a minguar: boa altura para perceber o que a semana te mostrou.',
  'last-quarter': 'No quarto minguante apetece largar o que já não serve; repara no que te custa soltar.',
  'waning-crescent': 'A Lua está quase a desaparecer: o dia pede descanso e fecho, mais do que arranque.',
};

function hourMinute(iso: string, tz: string): string {
  const p = localParts(new Date(iso), tz);
  return `${p.hour}h${String(p.minute).padStart(2, '0')}`;
}

/** Plain facts for the model, one per line. */
export function dayToneFacts(tone: DayTone, tz: string): string {
  const lines: string[] = [];
  lines.push(`Sol em ${SIGN_NAMES_PT[tone.sunSign]}.`);
  let moon = `Lua em ${SIGN_NAMES_PT[tone.moonSign]}, ${MOON_PHASE_NAMES_PT[tone.moonPhase.name].toLowerCase()} (${Math.round(tone.moonPhase.illumination * 100)}% iluminada).`;
  if (tone.moonSignChangeAt && tone.moonNextSign !== null) {
    moon += ` Passa para ${SIGN_NAMES_PT[tone.moonNextSign]} às ${hourMinute(tone.moonSignChangeAt, tz)}.`;
  }
  lines.push(moon);
  const aspect = tone.aspects[0];
  if (aspect) lines.push(`Aspeto mais exato no céu: ${POINT_NAMES_PT[aspect.a]} em ${ASPECT_NAMES_PT[aspect.type]} com ${POINT_NAMES_PT[aspect.b]}.`);
  const transit = tone.transits[0];
  if (transit) {
    lines.push(`Sobre o mapa natal desta pessoa: ${BODY_NAMES_PT[transit.transit]} em ${ASPECT_NAMES_PT[transit.type]} com ${POINT_NAMES_PT[transit.natal]} natal.`);
  }
  if (tone.retrogrades.length) lines.push(`Retrógrados: ${tone.retrogrades.map((b) => BODY_NAMES_PT[b]).join(', ')}.`);
  return lines.join('\n');
}

/** One or two soft sentences written by the app itself, with no model involved. */
export function dayToneText(tone: DayTone): string {
  const first = `A Lua em ${SIGN_NAMES_PT[tone.moonSign]} ${MOON_SIGN_TONE[tone.moonSign]}.`;
  return `${first} ${PHASE_TONE[tone.moonPhase.name]}`;
}
