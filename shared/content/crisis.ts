// Real help lines in Portugal, shown when there are signs of risk.
// This is the one place where the app points outside itself, and it does so with
// concrete numbers instead of a vague "procura ajuda".
// Numbers and hours checked against the official pages on 21 December 2026
// (gov.pt, sns24.gov.pt, sosvozamiga.org, cig.gov.pt, apav.pt). Review them once a year.

export interface CrisisLineInfo {
  name: string;
  phone: string;
  note: string;
}

export const CRISIS_LINES: CrisisLineInfo[] = [
  { name: 'Emergência', phone: '112', note: 'Perigo imediato para ti ou para outra pessoa. Gratuito, 24 horas.' },
  {
    name: 'Linha Nacional de Prevenção do Suicídio',
    phone: '1411',
    note: 'Se pensas em fazer-te mal ou em acabar com a vida. Gratuito, 24 horas, todos os dias.',
  },
  { name: 'SNS 24', phone: '808 24 24 24', note: 'Aconselhamento psicológico por psicólogos. 24 horas, todos os dias.' },
  { name: 'SOS Voz Amiga', phone: '213 544 545', note: 'Apoio emocional por voluntários. Todos os dias, das 15h30 às 00h30.' },
  {
    name: 'Violência doméstica (CIG)',
    phone: '800 202 148',
    note: 'Informação e apoio a vítimas. Gratuito e anónimo, 24 horas. Também por SMS para o 3060.',
  },
  { name: 'APAV, apoio à vítima', phone: '116 006', note: 'Gratuito. Dias úteis, das 8h às 23h.' },
];

/** The same lines as one sentence, for the model's instructions. */
export function crisisLinesText(): string {
  return CRISIS_LINES.map((l) => `${l.name}: ${l.phone} (${l.note})`).join(' ');
}
