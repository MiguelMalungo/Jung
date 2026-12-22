// Stand-in used while no Claude credentials are connected. It lets the whole app be
// walked through end to end, and says so: nothing here is presented as real analysis.
import type { BaseQuestion } from '../../shared/content/questions';
import type { ChatContext, CoupleFeedback, JournalKind } from '../../shared/types';
import { fold, hash32 } from '../util';
import type { AiProvider, Consolidation, CoupleBrief, HistoryTurn, NewShadow, PersonCtx, QA, QuoteForPrompt, RitualDraft } from './types';

interface Archetype extends NewShadow {
  keys: string[];
}

const BANK: Archetype[] = [
  {
    name: 'O Tribunal Interior',
    description: 'Julgas os outros por dentro com a mesma dureza com que te julgas a ti.',
    trigger: 'Ver alguém falhar onde tu nunca te permites falhar.',
    projection: 'Em colegas e familiares que te parecem descuidados ou incompetentes.',
    gold: 'Um sentido de qualidade que pode servir sem castigar.',
    evidence: '',
    keys: ['critic', 'julg', 'defeito', 'perfei', 'erro', 'falha', 'exig', 'incompet', 'preguic', 'desleix'],
  },
  {
    name: 'A Raiva Engolida',
    description: 'A raiva que não deixas sair acaba em frieza, ironia ou explosões fora de sítio.',
    trigger: 'Sentires que passaram por cima de ti e não teres dito nada.',
    projection: 'Em pessoas que achas agressivas ou mal-educadas.',
    gold: 'Força para marcar limites a tempo.',
    evidence: '',
    keys: ['raiva', 'zang', 'explod', 'calo', 'calei', 'engol', 'grit', 'irrit', 'furi', 'nervos'],
  },
  {
    name: 'A Necessidade de Agradar',
    description: 'Dizes que sim para não perderes o lugar, e ficas em dívida contigo.',
    trigger: 'Alguém ficar desiludido contigo.',
    projection: 'Em pessoas que achas egoístas por dizerem que não sem culpa.',
    gold: 'Uma atenção verdadeira aos outros, quando deixa de ser medo.',
    evidence: '',
    keys: ['agrad', 'dizer que nao', 'dizer nao', 'conflito', 'simpat', 'prestavel', 'bonzinh', 'desilud', 'culpa', 'egois'],
  },
  {
    name: 'A Voz Escondida',
    description: 'Escondes o que queres para não te rejeitarem, e depois ressentes-te por ninguém ver.',
    trigger: 'Uma sala onde podias falar e ficas em silêncio.',
    projection: 'Em quem ocupa espaço sem pedir licença.',
    gold: 'Uma capacidade de observar que poucos têm.',
    evidence: '',
    keys: ['escond', 'invisi', 'vergonh', 'timid', 'reservad', 'ninguem ve', 'calad', 'descubr', 'fraude', 'impost'],
  },
  {
    name: 'A Rédea Curta',
    description: 'Precisas de ter tudo na mão porque confiar te parece perigoso.',
    trigger: 'Planos que mudam à última hora.',
    projection: 'Em pessoas que achas irresponsáveis ou caóticas.',
    gold: 'Capacidade de dar estrutura, quando não nasce do medo.',
    evidence: '',
    keys: ['control', 'organiz', 'confi', 'planei', 'plano', 'imprevis', 'desarrum', 'atras', 'irrespons', 'caos'],
  },
  {
    name: 'O Medo do Abandono',
    description: 'Esperas que te deixem, e por isso agarras-te demais ou sais primeiro.',
    trigger: 'Uma mensagem que fica sem resposta.',
    projection: 'Em quem amas, quando sentes frieza ou distância.',
    gold: 'Uma grande capacidade de ligação.',
    evidence: '',
    keys: ['abandon', 'deix', 'sozinh', 'rejeit', 'ciume', 'trai', 'perd', 'distant', 'frio', 'fria'],
  },
  {
    name: 'O Brilho Proibido',
    description: 'Admiras nos outros a coragem de aparecer que não te permites.',
    trigger: 'O sucesso de alguém da tua idade.',
    projection: 'Em pessoas que admiras ao ponto de encolheres ao pé delas.',
    gold: 'O teu próprio talento, ainda por usar.',
    evidence: '',
    keys: ['invej', 'admir', 'coragem', 'talent', 'sucess', 'confianc', 'pequen', 'livre', 'permite', 'brilh'],
  },
  {
    name: 'A Fome de Cuidado',
    description: 'Pedes a quem amas o cuidado que não aprendeste a dar a ti.',
    trigger: 'Sentires que não és a prioridade de alguém.',
    projection: 'Em quem amas, de quem esperas que adivinhe o que precisas.',
    gold: 'Ternura, quando aprende a virar-se também para dentro.',
    evidence: '',
    keys: ['carent', 'atencao', 'cuid', 'exij', 'preciso que', 'colo', 'mimo', 'amor', 'priorid', 'adivinh'],
  },
  {
    name: 'O Orgulho Ferido',
    description: 'Preferes ter razão a ficar perto, porque ceder te sabe a humilhação.',
    trigger: 'Corrigirem-te à frente de outras pessoas.',
    projection: 'Em pessoas que achas arrogantes.',
    gold: 'Dignidade, quando deixa de precisar de ganhar.',
    evidence: '',
    keys: ['orgulh', 'razao', 'teimos', 'humilh', 'arrogan', 'superior', 'desculpa', 'ceder', 'injust'],
  },
  {
    name: 'A Porta de Saída',
    description: 'Quando a coisa aperta, ou começa a correr bem, arranjas maneira de sair.',
    trigger: 'O momento em que algo passa a ser a sério.',
    projection: 'Em pessoas que acusas de não se comprometerem.',
    gold: 'Amor à liberdade, quando deixa de ser fuga.',
    evidence: '',
    keys: ['fug', 'desist', 'adi', 'procrastin', 'sabot', 'estrag', 'larg', 'cans', 'trav', 'compromet'],
  },
];

function snippet(text: string, max = 110): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t;
}

function lastUserText(history: HistoryTurn[]): string {
  for (let i = history.length - 1; i >= 0; i--) if (history[i].role === 'user') return history[i].text;
  return '';
}

const DEMO_WORK: { kind: string; text: string }[] = [
  { kind: 'pergunta', text: 'O que é que, nesta situação, te incomodou mais do que a situação justificava?' },
  { kind: 'exercicio', text: 'Hoje, da próxima vez que isto voltar, escreve em três linhas o que sentiste no corpo antes de reagires.' },
  { kind: 'percecao', text: 'Repara que descreveste o que a outra pessoa fez, e ainda não o que tu querias que ela fizesse.' },
  { kind: 'decisao', text: 'Ou dizes à pessoa o que te custou, por palavras tuas, ou decides conscientemente deixar passar. Qual das duas?' },
];

/** Sends the text word by word, so the interface behaves as it will with the real model. */
async function streamOut(body: string, onDelta: (text: string) => void): Promise<void> {
  for (const word of body.split(/(?<=\s)/)) {
    onDelta(word);
    await new Promise((r) => setTimeout(r, 12));
  }
}

export class DemoProvider implements AiProvider {
  mode = 'demo' as const;

  async mappingQuestion(_p: PersonCtx, base: BaseQuestion, _previous: QA[]) {
    return { bridge: '', question: base.text };
  }

  async shadowProfile(_p: PersonCtx, answers: QA[]) {
    const folded = answers.map((a) => ({ raw: a.answer, f: fold(a.answer) }));
    const scored = BANK.map((arch, index) => {
      let score = 0;
      let evidence = '';
      for (const a of folded) {
        for (const k of arch.keys) {
          if (a.f.includes(k)) {
            score++;
            if (!evidence) evidence = `Escreveste: "${snippet(a.raw)}"`;
          }
        }
      }
      return { arch, score, evidence, index };
    }).sort((a, b) => b.score - a.score || a.index - b.index);

    const shadows: NewShadow[] = scored.slice(0, 5).map(({ arch, evidence }) => ({
      name: arch.name,
      description: arch.description,
      evidence: evidence || 'Escolhida por aproximação: nesta demonstração não há leitura real das tuas respostas.',
      trigger: arch.trigger,
      projection: arch.projection,
      gold: arch.gold,
    }));
    return {
      portrait:
        'Perfil de demonstração: as cinco sombras foram escolhidas de uma lista fixa por palavras das tuas respostas. Com a IA ligada, são escritas de raiz a partir do que contaste.',
      shadows,
    };
  }

  async chat(p: PersonCtx, input: { history: HistoryTurn[]; context: ChatContext; riskHint: boolean }, onDelta: (text: string) => void): Promise<string> {
    const said = lastUserText(input.history);
    const turn = input.history[input.history.length - 1];
    const shadow = p.shadows.length ? p.shadows[hash32(said) % p.shadows.length] : null;
    const work = DEMO_WORK[hash32(said + input.history.length) % DEMO_WORK.length];

    // Signs of risk are never answered with the sample text: only the plain message and the help lines.
    if (input.riskHint) {
      const body = [
        'O que escreveste é sério, e esta versão de demonstração não o consegue ler: a inteligência artificial ainda não está ligada.',
        'Nos números abaixo atendem pessoas, de graça, e não precisas de saber o que dizer.',
      ].join('\n\n');
      await streamOut(body, onDelta);
      return `${body}\n---TRABALHO:decisao---\nLiga agora para o 1411 ou para o SNS 24 (808 24 24 24), ou diz hoje a uma pessoa em quem confias, com estas mesmas palavras, o que escreveste aqui.\n---SINAL:crise---`;
    }

    const parts: string[] = ['Resposta de demonstração: a IA ainda não está ligada, por isso não li a sério o que escreveste.'];
    if (turn?.images?.length) parts.push('Recebi a captura e ficou guardada. Com a IA ligada, é lida e trabalhada contigo.');
    if (said.trim()) parts.push(`Uma resposta real partiria das tuas palavras ("${snippet(said, 90)}")${shadow ? ` e procuraria a ligação a uma das tuas sombras, por exemplo ${shadow.name}` : ''}.`);
    parts.push('O cartão abaixo mostra como cada resposta termina: com um trabalho concreto.');

    const body = parts.join('\n\n');
    await streamOut(body, onDelta);
    let raw = `${body}\n---TRABALHO:${work.kind}---\n${work.text}`;
    if (shadow) raw += `\n---SOMBRA:${shadow.name}---`;
    return raw;
  }

  async ritual(p: PersonCtx, input: { quote: QuoteForPrompt; stoic: QuoteForPrompt | null; dateLabel: string; astroFacts: string; hasPhoto: boolean }): Promise<RitualDraft> {
    return {
      reading: 'Leitura de demonstração: com a IA ligada, aqui aparece o que esta frase diz, em duas linhas simples.',
      shadows: p.shadows.map((s) => ({
        name: s.name,
        text: s.trigger ? `Hoje, repara no momento em que isto acontece: ${s.trigger.replace(/\.$/, '').toLowerCase()}. É aí que esta sombra acorda.` : `Hoje, repara em que momento ${s.name} toma a palavra.`,
      })),
      focus: 'Hoje, vê primeiro em ti o que te irritar nos outros.',
      themePhrase: 'Tornar consciente o que está no escuro',
      imagePrompt: '',
      astroTone: input.astroFacts.split('\n')[0] ?? '',
    };
  }

  async consolidate(p: PersonCtx, input: { previousSummary: string; transcript: string; openSlot: boolean; knownNames: string[] }): Promise<Consolidation> {
    let candidate: NewShadow | null = null;
    if (input.openSlot) {
      // Never one the person already has, has integrated or has set aside.
      const used = new Set([...p.shadows.map((s) => s.name), ...input.knownNames].map(fold));
      const next = BANK.find((a) => !used.has(fold(a.name)));
      if (next) {
        candidate = {
          name: next.name,
          description: next.description,
          evidence: 'Sugestão de demonstração: com a IA ligada, uma sombra nova só é proposta quando aparece repetidamente nas tuas conversas.',
          trigger: next.trigger,
          projection: next.projection,
          gold: next.gold,
        };
      }
    }
    return { summary: input.previousSummary, shadowNotes: [], candidate };
  }

  async journalReflection(_p: PersonCtx, input: { kind: JournalKind; fields: Record<string, string> }): Promise<string> {
    if (input.kind === 'sonho') {
      return 'Resposta de demonstração: o teu sonho ficou guardado no diário. Com a IA ligada, a Jung aponta a imagem com mais carga e faz-te as perguntas que te levam à tua própria leitura, sem interpretar por ti.\n---TRABALHO:pergunta---\nQual é a imagem do sonho que ainda sentes no corpo, e a que momento da tua vida acordada ela se parece?';
    }
    return 'Resposta de demonstração: a sessão ficou guardada. Com a IA ligada, a Jung diz-te o que a figura parece querer de ti, a partir das palavras do teu diálogo.\n---TRABALHO:exercicio---\nEscolhe um gesto pequeno que cumpra hoje o que ficou combinado no diálogo, e fá-lo antes de te deitares.';
  }

  async coupleBrief(p: PersonCtx, _topic: string): Promise<CoupleBrief> {
    return {
      projections: p.shadows.slice(0, 2).map((s) => s.projection || s.description),
      sensitivities: p.shadows.slice(0, 2).map((s) => s.trigger || s.name),
      implicitRequest: 'Demonstração: sem IA ligada não há resumo real.',
    };
  }

  async coupleFeedback(p: PersonCtx, input: { topic: string; ownBrief: CoupleBrief; partnerBrief: CoupleBrief; partnerName: string }): Promise<CoupleFeedback> {
    const s = p.shadows[0];
    return {
      mainProjection: `Demonstração: com a IA ligada, aqui aparece a projeção mais provável nesta conversa${s ? `, possivelmente ligada a ${s.name}` : ''}.`,
      howItShows: s?.trigger ? `Costuma acordar quando: ${s.trigger}` : 'Como isso costuma aparecer em ti a meio de uma discussão.',
      whatIsYours: 'O que nesta tensão é teu e não da outra pessoa.',
      whatMayBeTheirs: 'Onde as vossas sensibilidades podem encaixar mal, em termos gerais.',
      beforeYouTalk: 'Antes de falares, escreve numa frase o que queres mesmo que a outra pessoa perceba.',
      question: 'O que é que precisas que esta conversa prove sobre ti?',
    };
  }
}
