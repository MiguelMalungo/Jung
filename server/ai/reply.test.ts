import { describe, expect, it } from 'vitest';
import { riskHint } from '../safety';
import { parseReply, visibleText } from './reply';

describe('parseReply', () => {
  it('separates the text from the work, the shadow and the crisis signal', () => {
    const raw = 'Ficaste calado e depois explodiste.\n\nIsso repete-se.\n---TRABALHO:exercicio---\nHoje, quando sentires o calor a subir, escreve a frase que ias dizer.\n---SOMBRA:O Juiz Silencioso---';
    const r = parseReply(raw);
    expect(r.body).toBe('Ficaste calado e depois explodiste.\n\nIsso repete-se.');
    expect(r.work).toEqual({ kind: 'exercicio', text: 'Hoje, quando sentires o calor a subir, escreve a frase que ias dizer.' });
    expect(r.shadowName).toBe('O Juiz Silencioso');
    expect(r.crisis).toBe(false);
  });

  it('accepts accents and capitals in the kind of work', () => {
    expect(parseReply('Texto.\n---TRABALHO: Perceção ---\nVês isto.').work?.kind).toBe('percecao');
    expect(parseReply('Texto.\n---TRABALHO:DECISÃO---\nDecide.').work?.kind).toBe('decisao');
    expect(parseReply('Texto.\n---TRABALHO:outra coisa---\nAlgo.').work?.kind).toBe('pergunta');
  });

  it('sees the crisis signal and keeps it out of the text', () => {
    const r = parseReply('Liga já para o 112.\n---TRABALHO:decisao---\nLiga agora.\n---SINAL:crise---');
    expect(r.crisis).toBe(true);
    expect(r.work?.text).toBe('Liga agora.');
    expect(r.body).not.toMatch(/SINAL/);
  });

  it('never leaves a reply without work: the last question becomes the work', () => {
    const r = parseReply('Disseste que ele te ignora. O que fizeste tu logo a seguir?');
    expect(r.work).toEqual({ kind: 'pergunta', text: 'O que fizeste tu logo a seguir?' });
  });

  it('removes markdown the interface does not render', () => {
    expect(parseReply('**Repara** nisto.\n---TRABALHO:pergunta---\n**O que** evitas?').body).toBe('Repara nisto.');
    expect(parseReply('Texto.\n---TRABALHO:pergunta---\n**O que** evitas?').work?.text).toBe('O que evitas?');
  });
});

describe('visibleText', () => {
  it('shows the reply as it grows and hides the trailer', () => {
    expect(visibleText('Primeira frase.')).toBe('Primeira frase.');
    expect(visibleText('Primeira frase.\n---TRAB')).toBe('Primeira frase.');
    expect(visibleText('Primeira frase.\n---TRABALHO:pergunta---\nO que evitas?')).toBe('Primeira frase.');
  });

  it('holds back a line that may be the start of the trailer', () => {
    expect(visibleText('Primeira frase.\n-')).toBe('Primeira frase.');
    expect(visibleText('Primeira frase.\n--')).toBe('Primeira frase.');
  });

  it('only ever grows, so the screen never has to take words back', () => {
    const full = 'Uma frase. Outra frase, mais longa.\n\nSegundo parágrafo.\n---TRABALHO:exercicio---\nFaz isto.\n---SOMBRA:A Boa Menina---';
    let previous = '';
    for (let i = 1; i <= full.length; i++) {
      const now = visibleText(full.slice(0, i));
      if (now.length >= previous.length) {
        expect(now.startsWith(previous)).toBe(true);
        previous = now;
      }
    }
    expect(previous).toBe('Uma frase. Outra frase, mais longa.\n\nSegundo parágrafo.');
  });
});

describe('riskHint', () => {
  it('notices signs of risk, with or without accents', () => {
    const risky = [
      'Às vezes só me apetece morrer.',
      'Apetecia-me desaparecer.',
      'nao quero mais viver',
      'Já não vale a pena viver assim.',
      'Acho que ficavam melhor sem mim.',
      'Ontem ele bateu-me outra vez',
      'Tenho pensado em suicídio',
      'tenho medo dele',
    ];
    for (const text of risky) {
      expect(riskHint(text), text).toBe(true);
    }
  });

  it('does not fire on ordinary frustration', () => {
    for (const text of ['Estou farto do meu chefe.', 'Ela não me respondeu e fiquei a ferver.', 'Morri de vergonha na reunião.', 'Este trabalho mata qualquer um de tédio.']) {
      expect(riskHint(text), text).toBe(false);
    }
  });
});
