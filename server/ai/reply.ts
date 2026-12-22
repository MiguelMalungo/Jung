// A chat reply is prose followed by a small trailer:
//
//   ...text...
//   ---TRABALHO:exercicio---
//   Hoje, quando ... escreve ...
//   ---SOMBRA:O Juiz Silencioso---
//   ---SINAL:crise---
//
// The trailer is never shown as text: it becomes the work card.
import type { WorkKind } from '../../shared/types';

const KINDS: WorkKind[] = ['percecao', 'pergunta', 'exercicio', 'decisao'];

export interface ParsedReply {
  body: string;
  work: { kind: WorkKind; text: string } | null;
  shadowName: string | null;
  crisis: boolean;
}

function stripMarkdown(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(^|\s)\*(\S.*?)\*(?=\s|[.,;:!?]|$)/g, '$1$2')
    .replace(/^#{1,6}\s+/gm, '')
    .trim();
}

function normaliseKind(raw: string): WorkKind {
  const k = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return (KINDS as string[]).includes(k) ? (k as WorkKind) : k.startsWith('perce') ? 'percecao' : k.startsWith('exerc') ? 'exercicio' : k.startsWith('decis') ? 'decisao' : 'pergunta';
}

export function parseReply(raw: string): ParsedReply {
  const crisis = /---\s*SINAL\s*:\s*crise\s*---/i.test(raw);
  const shadowMatch = raw.match(/---\s*SOMBRA\s*:\s*(.+?)\s*---/i);
  const workMatch = raw.match(/---\s*TRABALHO\s*:\s*([^-\n]+?)\s*---/i);

  let body = raw;
  let work: ParsedReply['work'] = null;

  if (workMatch && workMatch.index !== undefined) {
    body = raw.slice(0, workMatch.index);
    const after = raw.slice(workMatch.index + workMatch[0].length);
    const text = after.split(/---\s*(?:SOMBRA|SINAL)\s*:/i)[0];
    const clean = stripMarkdown(text);
    if (clean) work = { kind: normaliseKind(workMatch[1]), text: clean };
  } else {
    body = raw.replace(/---\s*(?:SOMBRA|SINAL)\s*:[^\n]*---/gi, '');
  }

  body = stripMarkdown(body);

  // The product promise is that every reply carries concrete work. If the trailer is
  // missing, the last question in the text becomes the work instead of losing it.
  if (!work) {
    const questions = body.match(/[^.!?\n]+\?/g);
    if (questions && questions.length) {
      work = { kind: 'pergunta', text: questions[questions.length - 1].trim() };
    }
  }

  return { body, work, shadowName: shadowMatch ? shadowMatch[1].trim() : null, crisis };
}

/** The part of a still-growing reply that is safe to show: everything before the trailer. */
export function visibleText(raw: string): string {
  const marker = raw.search(/---\s*(?:TRABALHO|SOMBRA|SINAL)/i);
  let text = marker >= 0 ? raw.slice(0, marker) : raw;
  if (marker < 0) {
    // Hold back a last line that may be the beginning of a marker ("-", "--", "---TRAB").
    const lastBreak = text.lastIndexOf('\n');
    const tail = text.slice(lastBreak + 1);
    if (/^-{1,3}[A-Za-z:\s]*$/.test(tail) && tail.length <= 14) text = text.slice(0, lastBreak + 1);
  }
  return text.replace(/\*\*/g, '').replace(/\s+$/, '');
}
