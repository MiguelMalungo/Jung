// The quotation library.
//
// Rules this file exists to keep:
// - The app never asks a language model for a quotation. Quotes are picked by code
//   from this list, and only from this list.
// - Every Jung entry was located in the source on 21 December 2026: the Collected
//   Works (Princeton/Bollingen, trans. R. F. C. Hull), Memories, Dreams, Reflections,
//   or the Letters. Popular "Jung quotes" that could not be located are not here
//   (for example "I am not what happened to me, I am what I choose to become").
// - The Portuguese text is the app's own translation, and is shown as such.
// - "OC" means Obras Completas (Collected Works). Paragraph numbers (§) are the same
//   in every edition and language, so the passage can be found in any of them.
//
// Before a public launch, someone with the books at hand should read this list once
// more: two citations rest on indirect evidence and are marked below.

export interface Quote {
  id: string;
  author: 'C. G. Jung' | 'Marco Aurélio' | 'Epicteto' | 'Séneca';
  text: string;
  source: string;
  /** Jung wrote this sentence about men specifically; it is only used for people who identify as men. */
  audience?: 'homem';
}

export const JUNG_QUOTES: Quote[] = [
  {
    id: 'j-destino',
    author: 'C. G. Jung',
    text: 'A regra psicológica diz que, quando uma situação interior não se torna consciente, acontece cá fora, como destino.',
    source: 'Aion, OC 9/2, § 126',
  },
  {
    id: 'j-escuridao-consciente',
    author: 'C. G. Jung',
    text: 'Ninguém se ilumina a imaginar figuras de luz, mas sim a tornar consciente a escuridão.',
    source: '«A Árvore Filosófica», OC 13, § 335',
  },
  {
    id: 'j-sombra-densa',
    author: 'C. G. Jung',
    text: 'Toda a gente carrega uma sombra e, quanto menos ela estiver incorporada na vida consciente do indivíduo, mais negra e mais densa é.',
    source: '«Psicologia e Religião», OC 11, § 131',
  },
  {
    id: 'j-sombra-moral',
    author: 'C. G. Jung',
    text: 'A sombra é um problema moral que desafia toda a personalidade do eu, pois ninguém consegue tomar consciência da sombra sem um considerável esforço moral.',
    source: 'Aion, OC 9/2, § 14',
  },
  {
    id: 'j-projecoes-rosto',
    author: 'C. G. Jung',
    text: 'As projeções transformam o mundo na réplica do nosso próprio rosto desconhecido.',
    source: 'Aion, OC 9/2, § 17',
  },
  {
    id: 'j-irrita',
    author: 'C. G. Jung',
    text: 'Tudo o que nos irrita nos outros pode levar-nos a compreender-nos a nós próprios.',
    source: 'Memórias, Sonhos, Reflexões, cap. «Viagens»',
  },
  {
    id: 'j-olhar-dentro',
    author: 'C. G. Jung',
    text: 'A tua visão só se tornará clara quando conseguires olhar para dentro do teu próprio coração. […] Quem olha para fora, sonha; quem olha para dentro, desperta.',
    source: 'Carta a Fanny Bowditch, 22 de outubro de 1916 (Cartas, vol. 1)',
  },
  {
    id: 'j-encontro',
    author: 'C. G. Jung',
    text: 'O encontro de duas personalidades é como a mistura de duas substâncias químicas: se houver alguma combinação, ambas se transformam.',
    source: '«Problemas da Psicoterapia Moderna», OC 16, § 163',
  },
  {
    id: 'j-amor-poder',
    author: 'C. G. Jung',
    text: 'Onde reina o amor, não há vontade de poder; e onde o poder predomina, falta o amor. Um é a sombra do outro.',
    source: '«Psicologia do Inconsciente», OC 7, § 78',
  },
  {
    id: 'j-propria-escuridao',
    author: 'C. G. Jung',
    text: 'Conhecer a tua própria escuridão é o melhor método para lidar com a escuridão dos outros.',
    source: 'Carta a Kendig B. Cully, 25 de setembro de 1937 (Cartas, vol. 1)',
  },
  {
    id: 'j-dor-consciencia',
    author: 'C. G. Jung',
    text: 'Não há nascimento da consciência sem dor.',
    source: '«O Casamento como Relação Psicológica», OC 17, § 331',
  },
  {
    id: 'j-aceitar-se',
    author: 'C. G. Jung',
    text: 'A aceitação de si mesmo é a essência do problema moral e a prova de fogo de toda uma visão da vida.',
    source: '«Psicoterapeutas ou Clero», OC 11, § 520',
  },
  {
    // Paragraph number inferred from the neighbouring paragraphs (§ 518 and § 520).
    id: 'j-aceitar-mudar',
    author: 'C. G. Jung',
    text: 'Não podemos mudar nada sem primeiro o aceitarmos. A condenação não liberta, oprime.',
    source: '«Psicoterapeutas ou Clero», OC 11, § 519',
  },
  {
    id: 'j-luz-ser',
    author: 'C. G. Jung',
    text: 'Tanto quanto conseguimos discernir, o único sentido da existência humana é acender uma luz na escuridão do mero ser.',
    source: 'Memórias, Sonhos, Reflexões, cap. «Sobre a Vida depois da Morte»',
  },
  {
    id: 'j-problemas-insoluveis',
    author: 'C. G. Jung',
    text: 'Os maiores e mais importantes problemas da vida são todos, no fundo, insolúveis. […] Nunca podem ser resolvidos, apenas ultrapassados.',
    source: 'Comentário a «O Segredo da Flor de Ouro», OC 13, § 18',
  },
  {
    id: 'j-vida-nao-vivida',
    author: 'C. G. Jung',
    text: 'Nada tem um efeito psíquico mais forte sobre o ambiente humano, e sobretudo sobre os filhos, do que a vida que os pais não viveram.',
    source: '«Paracelso», OC 15, § 4',
  },
  {
    // The sentence is in the essay; the paragraph number could not be pinned down, so none is given.
    id: 'j-mudar-nos-filhos',
    author: 'C. G. Jung',
    text: 'Se há alguma coisa que queremos mudar nos nossos filhos, devíamos primeiro examiná-la e ver se não é algo que seria melhor mudar em nós próprios.',
    source: '«O Desenvolvimento da Personalidade», OC 17',
  },
  {
    id: 'j-sonho-porta',
    author: 'C. G. Jung',
    text: 'O sonho é uma pequena porta escondida no mais íntimo e mais secreto recanto da alma.',
    source: '«O Significado da Psicologia para o Homem Moderno», OC 10, § 304',
  },
  {
    id: 'j-individuacao-mundo',
    author: 'C. G. Jung',
    text: 'A individuação não exclui o mundo, inclui-o.',
    source: '«Sobre a Natureza da Psique», OC 8, § 432',
  },
  {
    id: 'j-inferno-paixoes',
    author: 'C. G. Jung',
    text: 'Quem não atravessou o inferno das suas paixões nunca as venceu.',
    source: 'Memórias, Sonhos, Reflexões, cap. «Viagens»',
  },
  {
    id: 'j-problemas-trabalho',
    author: 'C. G. Jung',
    text: 'Os problemas sérios da vida nunca se resolvem por completo. […] O sentido e o propósito de um problema não parecem estar na sua solução, mas em trabalharmos nele sem cessar.',
    source: '«As Etapas da Vida», OC 8, § 771',
  },
  {
    id: 'j-solidao',
    author: 'C. G. Jung',
    text: 'A solidão não vem de não termos pessoas à nossa volta, mas de não conseguirmos comunicar as coisas que nos parecem importantes, ou de defendermos ideias que os outros acham inadmissíveis.',
    source: 'Memórias, Sonhos, Reflexões, cap. «Retrospetiva»',
  },
  {
    id: 'j-inconsciente-neutro',
    author: 'C. G. Jung',
    text: 'O inconsciente não é um monstro demoníaco, mas uma entidade natural que, do ponto de vista moral, estético e intelectual, é completamente neutra. Só se torna perigoso quando a nossa atitude consciente perante ele é irremediavelmente errada.',
    source: '«O Uso Prático da Análise dos Sonhos», OC 16, § 329',
  },
  {
    id: 'j-sombra-luz',
    author: 'C. G. Jung',
    text: 'Confrontar uma pessoa com a sua sombra é mostrar-lhe a sua própria luz.',
    source: '«O Bem e o Mal na Psicologia Analítica», OC 10, § 872',
  },
  {
    id: 'j-dois-lados',
    author: 'C. G. Jung',
    text: 'Quem vê ao mesmo tempo a sua sombra e a sua luz vê-se de dois lados e, assim, chega ao meio.',
    source: '«O Bem e o Mal na Psicologia Analítica», OC 10, § 872',
  },
  {
    id: 'j-lado-escuro',
    author: 'C. G. Jung',
    text: 'Como posso ter substância sem projetar sombra? Também tenho de ter um lado escuro, se quero ser inteiro.',
    source: '«Problemas da Psicoterapia Moderna», OC 16, § 134',
  },
  {
    id: 'j-sombra-assusta',
    author: 'C. G. Jung',
    text: 'É um pensamento assustador que o homem tenha também um lado de sombra, feito não só de pequenas fraquezas e manias, mas de um dinamismo verdadeiramente demoníaco.',
    source: '«Psicologia do Inconsciente», OC 7, § 35',
  },
  {
    id: 'j-sombra-recusa',
    author: 'C. G. Jung',
    text: 'A sombra personifica tudo aquilo que o sujeito se recusa a reconhecer em si próprio.',
    source: '«Consciência, Inconsciente e Individuação», OC 9/1, § 513',
  },
  {
    id: 'j-imagem-mulher',
    author: 'C. G. Jung',
    text: 'Todo o homem traz em si a imagem eterna da mulher; não a imagem desta ou daquela mulher em particular, mas uma imagem feminina bem definida.',
    source: '«O Casamento como Relação Psicológica», OC 17, § 338',
    audience: 'homem',
  },
  {
    id: 'j-persona',
    author: 'C. G. Jung',
    text: 'Poder-se-ia dizer, com algum exagero, que a persona é aquilo que na realidade não somos, mas que nós próprios e os outros pensamos que somos.',
    source: '«Sobre o Renascimento», OC 9/1, § 221',
  },
  {
    id: 'j-self-centro',
    author: 'C. G. Jung',
    text: 'O Self não é só o centro, mas também toda a circunferência que abrange o consciente e o inconsciente; é o centro dessa totalidade, tal como o eu é o centro da consciência.',
    source: 'Psicologia e Alquimia, OC 12, § 44',
  },
  {
    id: 'j-sonho-autorretrato',
    author: 'C. G. Jung',
    text: 'O sonho é um autorretrato espontâneo, em forma simbólica, da situação atual do inconsciente.',
    source: '«Aspetos Gerais da Psicologia do Sonho», OC 8, § 505',
  },
  {
    id: 'j-desvios',
    author: 'C. G. Jung',
    text: 'O caminho certo para a totalidade é feito, infelizmente, de desvios fatídicos e de voltas erradas.',
    source: 'Psicologia e Alquimia, OC 12, § 6',
  },
  {
    id: 'j-o-outro-em-nos',
    author: 'C. G. Jung',
    text: 'Em cada um de nós há um outro que não conhecemos. Fala-nos em sonhos e diz-nos como nos vê de maneira tão diferente daquela como nos vemos.',
    source: '«O Significado da Psicologia para o Homem Moderno», OC 10, § 325',
  },
  {
    id: 'j-mal-autoconhecimento',
    author: 'C. G. Jung',
    text: 'Quem quiser uma resposta para o problema do mal […] precisa, antes de mais, de autoconhecimento, isto é, do maior conhecimento possível da sua própria totalidade.',
    source: 'Memórias, Sonhos, Reflexões, cap. «Últimos Pensamentos»',
  },
  {
    id: 'j-emocao',
    author: 'C. G. Jung',
    text: 'A emoção é a principal fonte de consciência. Não há passagem da escuridão para a luz, nem da inércia para o movimento, sem emoção.',
    source: '«Aspetos Psicológicos do Arquétipo Materno», OC 9/1, § 179',
  },
  {
    id: 'j-evitar-alma',
    author: 'C. G. Jung',
    text: 'As pessoas fazem seja o que for, por mais absurdo que seja, para não terem de encarar a própria alma.',
    source: 'Psicologia e Alquimia, OC 12, § 126',
  },
  {
    id: 'j-sombra-mundo',
    author: 'C. G. Jung',
    text: 'Um homem assim sabe que tudo o que está errado no mundo está nele próprio e que, se aprender a lidar com a sua sombra, já fez alguma coisa real pelo mundo.',
    source: '«Psicologia e Religião», OC 11, § 140',
  },
  {
    id: 'j-erros',
    author: 'C. G. Jung',
    text: 'Os erros são, afinal, os alicerces da verdade; e, se alguém não sabe o que uma coisa é, já é um ganho de conhecimento saber o que ela não é.',
    source: 'Aion, OC 9/2, § 429',
  },
  {
    id: 'j-educar',
    author: 'C. G. Jung',
    text: 'As crianças são educadas por aquilo que o adulto é, e não por aquilo que ele diz.',
    source: '«O Desenvolvimento da Personalidade», OC 17, § 293',
  },
  {
    id: 'j-anima-afetos',
    author: 'C. G. Jung',
    text: 'A anima é um fator da maior importância na psicologia do homem, sempre que estão em jogo emoções e afetos.',
    source: '«Sobre os Arquétipos e o Conceito de Anima», OC 9/1, § 144',
    audience: 'homem',
  },
  {
    id: 'j-aprendiz-obra',
    author: 'C. G. Jung',
    text: 'Se o encontro com a sombra é a «peça de aprendiz» no desenvolvimento do indivíduo, o encontro com a anima é a «obra-prima».',
    source: '«Os Arquétipos do Inconsciente Coletivo», OC 9/1, § 61',
  },
  {
    id: 'j-porta-estreita',
    author: 'C. G. Jung',
    text: 'O encontro consigo mesmo é, antes de mais, o encontro com a própria sombra. A sombra é uma passagem apertada, uma porta estreita, a cujo doloroso aperto não escapa quem desce ao poço fundo.',
    source: '«Os Arquétipos do Inconsciente Coletivo», OC 9/1, § 45',
  },
  {
    id: 'j-espelho-agua',
    author: 'C. G. Jung',
    text: 'Quem olha para o espelho da água vê primeiro o seu próprio rosto. Quem vai ao encontro de si arrisca-se a um confronto consigo mesmo.',
    source: '«Os Arquétipos do Inconsciente Coletivo», OC 9/1, § 43',
  },
  {
    id: 'j-modestia',
    author: 'C. G. Jung',
    text: 'Reconhecer a sombra traz a modéstia de que precisamos para admitir a imperfeição.',
    source: '«O Eu por Descobrir» (Presente e Futuro), OC 10, § 579',
  },
  {
    id: 'j-projecao-isola',
    author: 'C. G. Jung',
    text: 'O efeito da projeção é isolar o sujeito do que o rodeia, pois no lugar de uma relação real passa a haver apenas uma relação ilusória.',
    source: 'Aion, OC 9/2, § 17',
  },
  {
    id: 'j-tragedia',
    author: 'C. G. Jung',
    text: 'É muitas vezes trágico ver como alguém estraga de forma tão evidente a sua vida e a dos outros e continua totalmente incapaz de ver que a tragédia nasce nele próprio, e que é ele quem a alimenta e mantém.',
    source: 'Aion, OC 9/2, § 18',
  },
  {
    id: 'j-self-meta',
    author: 'C. G. Jung',
    text: 'O Self é a meta da nossa vida, pois é a expressão mais completa dessa combinação de destino a que chamamos individualidade.',
    source: '«O Eu e o Inconsciente», OC 7, § 404',
  },
  {
    id: 'j-individuar',
    author: 'C. G. Jung',
    text: 'Individuação significa tornar-se um «in-divíduo» e, na medida em que por «individualidade» entendemos a nossa singularidade mais íntima, última e incomparável, significa também tornarmo-nos o nosso próprio Self.',
    source: '«O Eu e o Inconsciente», OC 7, § 266',
  },
  {
    id: 'j-infinito',
    author: 'C. G. Jung',
    text: 'A pergunta decisiva para o ser humano é: está ou não ligado a algo infinito? É essa a questão da sua vida.',
    source: 'Memórias, Sonhos, Reflexões, cap. «Sobre a Vida depois da Morte»',
  },
  {
    id: 'j-imagens-interiores',
    author: 'C. G. Jung',
    text: 'Os anos em que segui as minhas imagens interiores foram os mais importantes da minha vida; neles se decidiu tudo o que é essencial.',
    source: 'Memórias, Sonhos, Reflexões, cap. «Confronto com o Inconsciente»',
  },
  {
    id: 'j-imagens-responsabilidade',
    author: 'C. G. Jung',
    text: 'As imagens do inconsciente impõem uma grande responsabilidade. Não as compreender, ou fugir à responsabilidade ética, é ficar privado da própria totalidade.',
    source: 'Memórias, Sonhos, Reflexões, cap. «Confronto com o Inconsciente»',
  },
  {
    id: 'j-respostas-erradas',
    author: 'C. G. Jung',
    text: 'Vi muitas vezes pessoas tornarem-se neuróticas por se contentarem com respostas insuficientes ou erradas às perguntas da vida.',
    source: 'Memórias, Sonhos, Reflexões, cap. «Atividade Psiquiátrica»',
  },
  {
    id: 'j-prova-coragem',
    author: 'C. G. Jung',
    text: 'Este confronto é a primeira prova de coragem no caminho interior, uma prova que chega para afugentar a maior parte das pessoas.',
    source: '«Os Arquétipos do Inconsciente Coletivo», OC 9/1, § 44',
  },
  {
    id: 'j-relacao-imperfeicao',
    author: 'C. G. Jung',
    text: 'Uma relação humana não assenta na diferenciação e na perfeição, que só acentuam as diferenças ou provocam exatamente o contrário; assenta antes na imperfeição, naquilo que é fraco, desamparado e precisa de apoio.',
    source: '«O Eu por Descobrir» (Presente e Futuro), OC 10, § 579',
  },
  {
    id: 'j-persona-mascara',
    author: 'C. G. Jung',
    text: 'A persona é um complicado sistema de relações entre a consciência individual e a sociedade, uma espécie de máscara, feita por um lado para causar nos outros uma determinada impressão e, por outro, para ocultar a verdadeira natureza do indivíduo.',
    source: '«O Eu e o Inconsciente», OC 7, § 305',
  },
];

// Stoic companions. The originals are in the public domain; the Portuguese is the app's own.
export const STOIC_QUOTES: Quote[] = [
  { id: 's-alma-cor', author: 'Marco Aurélio', text: 'A alma tinge-se da cor dos seus pensamentos.', source: 'Meditações, V, 16' },
  {
    id: 's-escava',
    author: 'Marco Aurélio',
    text: 'Escava dentro de ti. Lá dentro está a fonte do bem, sempre pronta a jorrar, se continuares a escavar.',
    source: 'Meditações, VII, 59',
  },
  {
    id: 's-retiro',
    author: 'Marco Aurélio',
    text: 'Procuram-se retiros no campo, à beira-mar, nas montanhas. […] Mas podes retirar-te para dentro de ti quando quiseres: em lado nenhum se encontra um lugar mais sossegado do que a própria alma.',
    source: 'Meditações, IV, 3',
  },
  {
    id: 's-juizo',
    author: 'Marco Aurélio',
    text: 'Se alguma coisa exterior te aflige, não é ela que te perturba, mas o juízo que fazes dela; e esse podes apagá-lo agora mesmo.',
    source: 'Meditações, VIII, 47',
  },
  {
    id: 's-vinganca',
    author: 'Marco Aurélio',
    text: 'A melhor maneira de te vingares é não te tornares igual a quem te fez mal.',
    source: 'Meditações, VI, 6',
  },
  { id: 's-se-o', author: 'Marco Aurélio', text: 'Chega de discutir como deve ser um homem bom: sê-o.', source: 'Meditações, X, 16' },
  {
    id: 's-obstaculo',
    author: 'Marco Aurélio',
    text: 'O que trava a ação faz avançar a ação. O que se atravessa no caminho torna-se o caminho.',
    source: 'Meditações, V, 20',
  },
  {
    id: 's-manha',
    author: 'Marco Aurélio',
    text: 'Logo de manhã, diz a ti próprio: hoje vou cruzar-me com gente intrometida, ingrata, arrogante, falsa, invejosa e insociável.',
    source: 'Meditações, II, 1',
  },
  {
    id: 's-opiniao',
    author: 'Marco Aurélio',
    text: 'Cada um gosta mais de si do que de todos os outros e, no entanto, dá mais valor à opinião dos outros sobre si do que à sua.',
    source: 'Meditações, XII, 4',
  },
  {
    id: 's-propria-maldade',
    author: 'Marco Aurélio',
    text: 'É ridículo não fugires da tua própria maldade, o que é possível, e quereres fugir da dos outros, o que é impossível.',
    source: 'Meditações, VII, 71',
  },
  { id: 's-mal-a-si', author: 'Marco Aurélio', text: 'Quem faz o mal, faz mal a si próprio.', source: 'Meditações, IX, 4' },
  {
    id: 's-juizos-coisas',
    author: 'Epicteto',
    text: 'O que perturba as pessoas não são as coisas, mas os juízos que fazem sobre as coisas.',
    source: 'Manual, 5',
  },
  { id: 's-depende-de-nos', author: 'Epicteto', text: 'Há coisas que dependem de nós e coisas que não dependem de nós.', source: 'Manual, 1' },
  {
    id: 's-julga-saber',
    author: 'Epicteto',
    text: 'É impossível alguém começar a aprender aquilo que julga já saber.',
    source: 'Diatribes, II, 17',
  },
  {
    id: 's-ofensa',
    author: 'Epicteto',
    text: 'Não é quem te insulta ou te bate que te ofende, mas o teu juízo de que isso é uma ofensa.',
    source: 'Manual, 20',
  },
  {
    id: 's-imaginacao',
    author: 'Séneca',
    text: 'São mais as coisas que nos assustam do que as que nos esmagam; sofremos mais vezes na imaginação do que na realidade.',
    source: 'Cartas a Lucílio, 13, 4',
  },
  {
    id: 's-levas-te',
    author: 'Séneca',
    text: 'Porque te admiras de as viagens não te ajudarem, se te levas sempre contigo?',
    source: 'Cartas a Lucílio, 28, 2 (Séneca cita aqui Sócrates)',
  },
  {
    id: 's-porto',
    author: 'Séneca',
    text: 'Para quem não sabe a que porto se dirige, nenhum vento é favorável.',
    source: 'Cartas a Lucílio, 71, 3',
  },
  {
    id: 's-exame',
    author: 'Séneca',
    text: 'Quando a luz se apaga, examino o meu dia inteiro e passo em revista o que fiz e o que disse; não escondo nada de mim, não salto nada.',
    source: 'Da Ira, III, 36',
  },
];

const BY_ID = new Map<string, Quote>([...JUNG_QUOTES, ...STOIC_QUOTES].map((q) => [q.id, q]));

export function quoteById(id: string | null | undefined): Quote | null {
  return id ? (BY_ID.get(id) ?? null) : null;
}

/** Jung quotes that may be used for this person. */
export function jungQuotesFor(gender: string | null | undefined): Quote[] {
  return JUNG_QUOTES.filter((q) => !q.audience || q.audience === gender);
}
