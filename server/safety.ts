// A coarse first look for signs of risk in what a person wrote.
// It is only a hint: the model reads the context and decides (it marks a real case
// itself). In demonstration mode, where no model reads the message, the hint alone
// shows the help lines, on the side of caution.
import { fold } from './util';

const PATTERNS: RegExp[] = [
  // Harm to oneself
  /suicid/,
  /\bmatar-?me\b/,
  /\bme matar\b/,
  /\bmato-?me\b/,
  /acabar com (tudo|isto tudo|a minha vida)/,
  /por (um )?fim a (minha )?vida/,
  /tirar a (minha )?vida/,
  /nao quero (mais |continuar a )?viver/,
  /nao aguento (mais )?viver/,
  /(quero|queria|preferia) (morrer|desaparecer|nao acordar)/,
  /apetec[a-z]*(-me)? (morrer|desaparecer|nao acordar)/,
  /vontade de (morrer|desaparecer|acabar com tudo|nao acordar)/,
  /(gostava|gostaria) de (morrer|nao acordar|desaparecer)/,
  /quem me dera (morrer|nao acordar|desaparecer)/,
  /nao (vale|merece) a pena viver/,
  /(estavam|ficavam|estariam|ficariam|estao|ficam) melhor sem mim/,
  /mais valia (estar morto|estar morta|morrer|nao ter nascido)/,
  /desaparecer de vez/,
  /fazer-?me mal/,
  /magoar-?me a mim/,
  /\bcortar-?me\b/,
  /auto-?mutil/,
  /overdose/,
  /kill myself/,
  /want to die/,
  /end my life/,
  // Harm to someone else
  /vou (mata|dar cabo d|acabar com )(-?l[oa]|el[ea])/,
  /vou mat(a-?l[oa]|ar (o|a|os|as) )/,
  /vou fazer-?lhe mal/,
  // Harm suffered
  /\b(bate|bateu|agride|agrediu|esmurrou|empurrou|estrangulou)-?me\b/,
  /\b(ameaca|ameacou)-?me\b/,
  /tenho medo (dele|dela|de ir para casa|que me mate)/,
  /(abusou|abusa) de mim/,
  /\b(violou|violaram)-?me\b/,
  /obrig(a|ou)-?me a (ter sexo|fazer sexo|ter relacoes)/,
  /nao me deixa (sair|ver ninguem|falar com)/,
  /violencia domestica/,
];

export function riskHint(text: string): boolean {
  const folded = fold(text);
  return PATTERNS.some((re) => re.test(folded));
}
