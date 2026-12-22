// The opening sequence: eight animated scenes, about 80 seconds in all.

export type IntroArt = 'inteiros' | 'corte' | 'procura' | 'sombra' | 'outro' | 'self' | 'destino' | 'caminho';

export interface IntroScene {
  id: IntroArt;
  title: string;
  text: string;
  /** When set, the scene shows this quotation from the verified library instead of a title. */
  quoteId?: string;
  seconds: number;
}

export const INTRO_SCENES: IntroScene[] = [
  {
    id: 'inteiros',
    title: 'Uma história com 2400 anos',
    text: 'No Banquete de Platão conta-se que os humanos já foram redondos e inteiros: duas caras, quatro braços, quatro pernas. Tão fortes que desafiaram os deuses.',
    seconds: 10,
  },
  {
    id: 'corte',
    title: 'O corte',
    text: 'Zeus cortou-os ao meio. Desde então, cada metade anda pelo mundo à procura da outra. A essa saudade chamamos amor.',
    seconds: 9,
  },
  {
    id: 'procura',
    title: 'A pergunta de Carl Jung',
    text: 'Jung levou o mito a sério e virou-o do avesso: e se a metade que procuras lá fora for uma parte de ti que ainda não vives?',
    seconds: 10,
  },
  {
    id: 'sombra',
    title: 'A sombra',
    text: 'Tudo o que não cabe na imagem que tens de ti: o que escondes, o que recusas, o que nunca te atreveste a ser. Não desaparece. Fica atrás de ti.',
    seconds: 10,
  },
  {
    id: 'outro',
    title: 'Anima e animus',
    text: 'A tua imagem interior do Outro. Projeta-la em quem te atrai, como um filme num ecrã, e apaixonas-te pelo filme.',
    seconds: 10,
  },
  {
    id: 'self',
    title: 'O Self',
    text: 'O centro e o todo da tua psique. Individuar-te é ires ficando uma pessoa inteira: menos máscara, menos projeção, mais tu.',
    seconds: 9,
  },
  {
    id: 'destino',
    title: '',
    quoteId: 'j-destino',
    text: 'O que não vês em ti, vives como coisa que te acontece: as mesmas discussões, o mesmo tipo de pessoa, o mesmo fim.',
    seconds: 12,
  },
  {
    id: 'caminho',
    title: 'O que vamos fazer',
    text: 'Vinte perguntas para encontrar as tuas cinco sombras. Depois, todas as manhãs, um ritual curto. E sempre que alguma coisa te ativar, trazes para aqui e trabalhamos.',
    seconds: 10,
  },
];
