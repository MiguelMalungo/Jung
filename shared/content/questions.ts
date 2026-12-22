// The 20 questions of the initial mapping. The arc is fixed and enforced by code:
// from the surface (persona) down to what has no voice. The model may adapt the
// wording to what the person already said, but never the number or the order.

export interface BaseQuestion {
  n: number;
  /** Stage of the descent this question belongs to. */
  block: string;
  /** What the question is probing, for the model that personalises the wording. */
  intent: string;
  /** Default wording, used as is in demonstration mode. */
  text: string;
}

export const TOTAL_QUESTIONS = 20;

export const BASE_QUESTIONS: BaseQuestion[] = [
  {
    n: 1,
    block: 'A máscara',
    intent: 'Persona: a imagem que a pessoa mostra ao mundo e o esforço que custa mantê-la.',
    text: 'Como te descreveriam as pessoas que só te conhecem de fora, do trabalho ou de vista? Usa três ou quatro palavras e diz qual delas te dá mais trabalho a manter.',
  },
  {
    n: 2,
    block: 'A máscara',
    intent: 'O que fica atrás da persona: a parte escondida e uma situação concreta em que foi escondida.',
    text: 'Que parte de ti quase ninguém vê? Conta uma situação recente em que a escondeste.',
  },
  {
    n: 3,
    block: 'O que te irrita',
    intent: 'Projeção da sombra: o comportamento exato de outra pessoa que provoca irritação desproporcionada.',
    text: 'Pensa numa pessoa que te irrita a sério. O que é que ela faz, exatamente, que te tira do sério?',
  },
  {
    n: 4,
    block: 'O que te irrita',
    intent: 'Projeção da sombra: o defeito imperdoável nos outros e a reação no corpo.',
    text: 'Que defeito tens mais dificuldade em perdoar nos outros? Lembra-te da última vez que o viste em alguém e diz o que sentiste no corpo.',
  },
  {
    n: 5,
    block: 'O que te irrita',
    intent: 'A sombra vista de fora: uma acusação sentida como injusta, citada palavra por palavra.',
    text: 'Quando foi a última vez que te acusaram de uma coisa que achaste injusta? O que te disseram, palavra por palavra?',
  },
  {
    n: 6,
    block: 'O que te falta',
    intent: 'Inveja como sinal de vida não vivida: o que o outro se permite e a pessoa não.',
    text: 'De quem tens inveja, mesmo que pouca e mesmo que te custe admitir? O que é que essa pessoa se permite que tu não te permites?',
  },
  {
    n: 7,
    block: 'O que te falta',
    intent: 'Sombra dourada: a qualidade admirada nos outros que a pessoa julga não ter.',
    text: 'Quem admiras tanto que encolhes ao pé dessa pessoa? Que qualidade dela achas que nunca vais ter?',
  },
  {
    n: 8,
    block: 'O que escondes',
    intent: 'Vergonha: não o episódio em si, mas o que a vergonha obriga a evitar hoje.',
    text: 'Há alguma coisa que fizeste, ou que não fizeste, de que ainda tens vergonha? Não precisas de contar tudo: diz o que essa vergonha te obriga a evitar hoje.',
  },
  {
    n: 9,
    block: 'O que escondes',
    intent: 'Medo de exposição: o que a pessoa teme que os outros descubram.',
    text: 'O que é que mais temes que descubram sobre ti?',
  },
  {
    n: 10,
    block: 'O que escondes',
    intent: 'Destino da agressividade: o que a pessoa faz com a raiva, com um episódio concreto.',
    text: 'O que acontece à tua raiva? Conta a última vez que te zangaste a sério e o que fizeste com isso.',
  },
  {
    n: 11,
    block: 'De onde vem',
    intent: 'Origem familiar da sombra: a emoção ou o comportamento proibido em casa e o preço de o mostrar.',
    text: 'Na casa onde cresceste, que emoção ou comportamento não era permitido? O que acontecia a quem o mostrava?',
  },
  {
    n: 12,
    block: 'De onde vem',
    intent: 'Herança recusada: o traço do pai ou da mãe que a pessoa jurou não repetir e repete.',
    text: 'Em que é que juraste nunca ser como o teu pai ou a tua mãe? E em que momentos dás por ti a ser exatamente assim?',
  },
  {
    n: 13,
    block: 'O que se repete',
    intent: 'Compulsão de repetição: a situação que volta com pessoas diferentes, descrita como um guião.',
    text: 'Que situação se repete na tua vida com pessoas diferentes? Descreve o guião: como começa e como acaba.',
  },
  {
    n: 14,
    block: 'O que se repete',
    intent: 'Autossabotagem: o gesto concreto com que a pessoa trava o que está a correr bem.',
    text: 'Quando as coisas te começam a correr bem, o que costumas fazer para as travar ou estragar?',
  },
  {
    n: 15,
    block: 'O que se repete',
    intent: 'A sombra vista por quem conhece bem a pessoa: a crítica mais frequente e a parte verdadeira.',
    text: 'Que crítica te fazem mais vezes as pessoas que te conhecem bem? Que parte dela é verdade?',
  },
  {
    n: 16,
    block: 'Quem te atrai',
    intent: 'Projeção da anima ou do animus: a imagem vista na pessoa amada antes de a conhecer de facto.',
    text: 'Pensa na pessoa por quem sentiste a atração mais forte da tua vida. O que viste nela nos primeiros tempos, antes de a conheceres de facto?',
  },
  {
    n: 17,
    block: 'Quem te atrai',
    intent: 'Queda da projeção: a desilusão e o que a pessoa esperava que o outro fosse por ela.',
    text: 'Quando essa imagem caiu, se caiu, o que foi que te desiludiu? O que esperavas que essa pessoa fosse por ti?',
  },
  {
    n: 18,
    block: 'Quem te atrai',
    intent: 'O que é exigido ao outro e não é dado a si próprio: a metade entregue ao parceiro.',
    text: 'Nas tuas relações mais próximas, o que é que exiges da outra pessoa e não consegues dar a ti?',
  },
  {
    n: 19,
    block: 'O fundo',
    intent: 'Material do inconsciente: um sonho marcante ou repetido, ou uma imagem que volta.',
    text: 'Conta um sonho que nunca esqueceste, ou que se repete. Se não te lembras de nenhum, descreve uma imagem ou fantasia que te volta muitas vezes.',
  },
  {
    n: 20,
    block: 'O fundo',
    intent: 'Dar voz à parte calada: uma frase dita pela parte da pessoa que nunca fala.',
    text: 'Se a parte de ti que nunca tem voz pudesse dizer uma frase em voz alta, o que diria? Escreve-a tal como vier.',
  },
];

/** Recorded when the person chooses not to answer a question. */
export const NO_ANSWER = '(sem resposta)';
