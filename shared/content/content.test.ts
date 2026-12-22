// The content the app is built on: the twenty questions, the lessons, the opening
// sequence and the quote library. These checks keep the product promises true.
import { describe, expect, it } from 'vitest';
import { CRISIS_LINES, crisisLinesText } from './crisis';
import { INTRO_SCENES } from './intro';
import { LESSONS, fillTokens } from './lessons';
import { BASE_QUESTIONS, TOTAL_QUESTIONS } from './questions';
import { JUNG_QUOTES, STOIC_QUOTES, jungQuotesFor, quoteById } from './quotes';

describe('the initial mapping', () => {
  it('has exactly twenty questions, numbered in order', () => {
    expect(TOTAL_QUESTIONS).toBe(20);
    expect(BASE_QUESTIONS).toHaveLength(20);
    expect(BASE_QUESTIONS.map((q) => q.n)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('asks open questions', () => {
    for (const q of BASE_QUESTIONS) {
      expect(q.text.length, `pergunta ${q.n}`).toBeGreaterThan(30);
      expect(q.intent.length, `pergunta ${q.n}`).toBeGreaterThan(10);
    }
  });
});

describe('the quote library', () => {
  const all = [...JUNG_QUOTES, ...STOIC_QUOTES];

  it('gives every quote a unique id, a text, an author and a source', () => {
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
    for (const q of all) {
      expect(q.text.trim().length, q.id).toBeGreaterThan(15);
      expect(q.author.trim().length, q.id).toBeGreaterThan(2);
      expect(q.source.trim().length, q.id).toBeGreaterThan(5);
    }
  });

  it('attributes every quote of the Jung library to Jung', () => {
    for (const q of JUNG_QUOTES) expect(q.author, q.id).toMatch(/Jung/);
  });

  it('has enough quotes for a different morning for more than a month', () => {
    expect(JUNG_QUOTES.length).toBeGreaterThanOrEqual(45);
    expect(jungQuotesFor('mulher').length).toBeGreaterThanOrEqual(45);
  });

  it('keeps the quotes about men for people who identify as men', () => {
    const forWomen = jungQuotesFor('mulher');
    const forMen = jungQuotesFor('homem');
    expect(forWomen.some((q) => q.audience === 'homem')).toBe(false);
    expect(forMen.length).toBeGreaterThan(forWomen.length);
  });

  it('finds a quote by id and returns nothing for an unknown one', () => {
    expect(quoteById('j-destino')?.author).toMatch(/Jung/);
    expect(quoteById('nao-existe')).toBeNull();
    expect(quoteById(null)).toBeNull();
  });
});

describe('the lessons', () => {
  it('are ten, numbered in order, with unique ids', () => {
    expect(LESSONS).toHaveLength(10);
    expect(LESSONS.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(10);
  });

  it('only cite quotes that exist in the library', () => {
    for (const lesson of LESSONS) {
      for (const block of lesson.blocks) {
        if (block.t === 'quote') expect(quoteById(block.quoteId), `${lesson.id}: ${block.quoteId}`).not.toBeNull();
      }
    }
  });

  it('only link to screens that exist', () => {
    const known = ['/caminho/sonhos', '/caminho/imaginacao', '/caminho/mapa', '/conversa', '/sombras'];
    for (const lesson of LESSONS) {
      for (const block of lesson.blocks) {
        if (block.t === 'practice') expect(known, `${lesson.id}: ${block.to}`).toContain(block.to);
      }
    }
  });

  it('leave no placeholder unfilled, whoever reads them', () => {
    for (const gender of ['homem', 'mulher', 'nao_binario', null]) {
      for (const lesson of LESSONS) {
        const texts = [lesson.title, lesson.summary, lesson.work];
        for (const block of lesson.blocks) {
          if (block.t === 'p' || block.t === 'h' || block.t === 'note') texts.push(block.text);
          if (block.t === 'diagram') texts.push(block.caption);
          if (block.t === 'list') for (const item of block.items) texts.push(item.title, item.text);
          if (block.t === 'table') texts.push(...block.columns, ...block.rows.flat());
        }
        for (const text of texts) expect(fillTokens(text, gender), lesson.id).not.toMatch(/[{}]/);
      }
    }
  });

  it('never promise seduction results', () => {
    const banned = /magnetismo irresist|conquistar (mulheres|homens)|fazer com que (ela|ele) (se apaixone|te queira)|técnicas? de sedução que/i;
    for (const lesson of LESSONS) expect(JSON.stringify(lesson), lesson.id).not.toMatch(banned);
  });
});

describe('the opening sequence', () => {
  it('lasts between 60 and 90 seconds', () => {
    const total = INTRO_SCENES.reduce((sum, s) => sum + s.seconds, 0);
    expect(total).toBeGreaterThanOrEqual(60);
    expect(total).toBeLessThanOrEqual(90);
  });

  it('only cites quotes that exist in the library', () => {
    for (const scene of INTRO_SCENES) {
      if (scene.quoteId) expect(quoteById(scene.quoteId), scene.id).not.toBeNull();
    }
  });
});

describe('the help lines', () => {
  it('include the emergency number and the national suicide prevention line', () => {
    const phones = CRISIS_LINES.map((l) => l.phone.replace(/\s/g, ''));
    expect(phones).toContain('112');
    expect(phones).toContain('1411');
    expect(crisisLinesText()).toContain('112');
  });
});
