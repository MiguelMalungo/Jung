// "Arquitetura da Atração": the ten lessons of the path.
// Everything here serves individuation, never manipulation. The source slides that
// promised "magnetism" as a seduction result were deliberately left out.
//
// {figura}, {a_figura}, {A_figura} and {a_tua_figura} are replaced by the anima/animus wording
// that fits the reader (see fillTokens), with the right Portuguese article.

export type DiagramId =
  | 'camadas'
  | 'psique'
  | 'projecao'
  | 'polaridade'
  | 'caminho'
  | 'protocolo'
  | 'figuras'
  | 'imaginacao'
  | 'rebis';

export type Block =
  | { t: 'p'; text: string }
  | { t: 'h'; text: string }
  | { t: 'list'; ordered?: boolean; items: { title: string; text: string }[] }
  | { t: 'quote'; quoteId: string }
  | { t: 'diagram'; id: DiagramId; caption: string }
  | { t: 'table'; columns: [string, string, string]; rows: [string, string, string][] }
  | { t: 'note'; text: string }
  | { t: 'practice'; label: string; to: string };

export interface Lesson {
  id: string;
  n: number;
  title: string;
  summary: string;
  minutes: number;
  blocks: Block[];
  /** Closing question the reader can take into the conversation. */
  work: string;
}

export const LESSONS: Lesson[] = [
  {
    id: 'biologia-e-psicologia',
    n: 1,
    title: 'Biologia e psicologia',
    summary: 'A atração tem dois andares. O segundo é o que te prende.',
    minutes: 3,
    blocks: [
      {
        t: 'p',
        text: 'A atração tem dois andares. O de baixo é biológico: saúde, energia, sinais que o corpo lê em segundos. Explica porque olhas.',
      },
      {
        t: 'p',
        text: 'O de cima é psicológico e explica o resto: porque é que aquela pessoa não te sai da cabeça, porque a idealizas, porque repetes o mesmo tipo de história com pessoas diferentes. Aqui já não é o corpo a escolher. É o teu inconsciente a reconhecer nela uma coisa que é tua.',
      },
      { t: 'diagram', id: 'camadas', caption: 'O corpo explica o olhar. A psique explica a obsessão.' },
      {
        t: 'p',
        text: 'A biologia é igual para quase toda a gente, e por isso ensina pouco sobre ti. O segundo andar é só teu. É dele que trata este caminho: para perceberes quem te atrai e porquê, tens de conhecer a parte da tua mente que não vês.',
      },
      {
        t: 'note',
        text: 'Isto não é um método de sedução. Não vais aprender a provocar atração em ninguém. Vais aprender a ver o que a tua atração diz sobre ti.',
      },
    ],
    work: 'Que tipo de pessoa te atrai sempre, mesmo quando sabes que não te faz bem? Descreve-a em três traços.',
  },
  {
    id: 'a-psique',
    n: 2,
    title: 'A psique por dentro',
    summary: 'Ego, persona, sombra, {figura} e Self: o mapa que vais usar.',
    minutes: 4,
    blocks: [
      { t: 'p', text: 'Carl Jung descreveu a psique como um território com várias regiões. Cinco delas chegam para o trabalho que vais fazer aqui.' },
      { t: 'diagram', id: 'psique', caption: 'Do que mostras ao que és por inteiro.' },
      {
        t: 'list',
        items: [
          { title: 'Ego', text: 'O centro da tua consciência. Aquilo a que chamas "eu" quando dizes "eu sou assim".' },
          { title: 'Persona', text: 'A máscara que usas para funcionar no mundo. É útil. O problema começa quando acreditas que és só ela.' },
          { title: 'Sombra', text: 'Tudo o que não cabe na imagem que tens de ti: o que recusas, o que escondes e também o que nunca te atreveste a ser.' },
          {
            title: 'Anima e animus',
            text: 'A tua imagem interior do Outro. Jung chamou anima à imagem do feminino no homem e animus à do masculino na mulher. Lida de forma mais larga, é a metade que não vives e que procuras em quem te atrai, sejas quem fores.',
          },
          { title: 'Self', text: 'O centro e a totalidade da psique, consciente e inconsciente. Não é o ego melhorado: é aquilo de que o ego faz parte.' },
        ],
      },
      { t: 'quote', quoteId: 'j-self-centro' },
      { t: 'p', text: 'Nesta app, as tuas cinco sombras em trabalho vivem na camada da sombra. O trabalho com {a_tua_figura} começa quando olhas para quem te atrai e para quem te desilude.' },
    ],
    work: 'Qual é a tua persona mais usada? E o que é que ela te poupa de sentir?',
  },
  {
    id: 'projecao',
    n: 3,
    title: 'O mecanismo de projeção',
    summary: 'Não vês a pessoa. Vês o filme que projetas nela.',
    minutes: 4,
    blocks: [
      {
        t: 'p',
        text: 'Projetar é ver fora o que não reconheces dentro. Não é uma decisão nem um defeito: é a forma como o inconsciente se torna visível. Acontece a toda a gente, o tempo todo.',
      },
      { t: 'diagram', id: 'projecao', caption: 'O projetor está atrás de ti. Por isso não o vês.' },
      {
        t: 'list',
        items: [
          {
            title: 'O ecrã em branco',
            text: 'Quanto menos conheces alguém, melhor essa pessoa serve de ecrã. É por isso que a atração mais forte costuma acontecer com quem mal conheces.',
          },
          {
            title: 'O efeito cinema',
            text: 'Na sala escura esqueces o projetor e acreditas que a imagem está no ecrã. Com as pessoas é igual: juras que a qualidade está nela.',
          },
          {
            title: 'A consequência',
            text: 'Apaixonas-te por uma imagem tua. Quando a pessoa real aparece por trás do filme, vem a desilusão, e muitas vezes a raiva: "tu mudaste".',
          },
        ],
      },
      { t: 'quote', quoteId: 'j-projecoes-rosto' },
      { t: 'h', text: 'Como reconhecer uma projeção' },
      {
        t: 'list',
        items: [
          { title: 'Intensidade a mais', text: 'A reação é maior do que a situação. Fascínio ou repulsa que não largam.' },
          { title: 'Certeza imediata', text: '"Soube logo quem ele era." Ninguém se conhece em cinco minutos.' },
          { title: 'Sempre e nunca', text: 'A pessoa deixa de ter nuances. É perfeita ou é insuportável.' },
          { title: 'Repetição', text: 'Pessoas diferentes, o mesmo guião.' },
        ],
      },
      { t: 'p', text: 'Retirar uma projeção não é deixar de sentir. É perguntar: o que é que isto, que vejo nela com tanta força, tem que ver comigo?' },
    ],
    work: 'Em quem estás a ver, neste momento, mais do que lá está? O que é que essa pessoa representa para ti?',
  },
  {
    id: 'matriz',
    n: 4,
    title: 'Matriz de diagnóstico',
    summary: 'Sinais, no dia a dia, de que {a_figura} ainda manda em ti, ou já não.',
    minutes: 3,
    blocks: [
      {
        t: 'p',
        text: 'Enquanto não lhe dás lugar, {a_figura} não fica quieta. Toma conta de ti por dentro, em humores e opiniões que não escolheste, e por fora, nas pessoas que te fascinam ou te desiludem. Esta tabela serve para te observares. Não serve para te rotulares, nem para rotulares ninguém.',
      },
      {
        t: 'table',
        columns: ['No dia a dia', 'Sem integração', 'Com integração'],
        rows: [
          ['Emoções', 'Tomam conta de ti: amuos, explosões, certezas súbitas', 'Informam-te: sentes, percebes de onde vem e escolhes o que fazer'],
          ['Quem te atrai', 'Idealizas e depois desvalorizas', 'Vês a pessoa, com o que tem de bom e de difícil'],
          ['Relação', 'Precisas de alguém que te complete', 'Escolhes estar com alguém sem precisar que te complete'],
          ['Conflito', 'Reages: atacas, foges ou calas', 'Respondes: dizes o que é teu e ouves o que não é'],
          ['Solidão', 'É um vazio a preencher depressa', 'É um lugar onde consegues estar'],
        ],
      },
      { t: 'p', text: 'Ninguém vive só numa coluna. Na mesma semana estás nas duas, conforme a situação e a pessoa. O que interessa é dares por isso.' },
    ],
    work: 'Em que linha da tabela estiveste mais vezes na coluna do meio, na última semana? Dá um exemplo.',
  },
  {
    id: 'polaridade',
    n: 5,
    title: 'O paradoxo da polaridade',
    summary: 'O que recusas em ti governa-te por fora.',
    minutes: 3,
    blocks: [
      {
        t: 'p',
        text: 'Seria de esperar que alguém se tornasse mais firme recusando a sua ternura, ou mais doce recusando a sua força. Acontece o contrário. A qualidade que expulsas de ti não desaparece: passa a mandar a partir de fora.',
      },
      { t: 'diagram', id: 'polaridade', caption: 'A metade recusada volta pelas pessoas que te fascinam e pelas que te tiram do sério.' },
      {
        t: 'p',
        text: 'Quem só se permite ser forte fica refém de quem lhe mostra ternura, e de quem lha recusa. Quem só se permite agradar fica refém de quem se impõe. A metade que não vives é entregue ao outro, e com ela vai o poder sobre o teu humor.',
      },
      {
        t: 'p',
        text: 'Carl Jung descreveu isto com a linguagem do seu tempo, em masculino e feminino. O que interessa aqui é o mecanismo, que serve para qualquer pessoa: integrar o teu oposto não te torna menos tu. Torna-te menos refém.',
      },
      { t: 'quote', quoteId: 'j-amor-poder' },
    ],
    work: 'Que qualidade entregaste aos outros porque "não é para ti"? Quem a carrega por ti neste momento?',
  },
  {
    id: 'caminho',
    n: 6,
    title: 'O caminho da individuação',
    summary: 'Sombra, {figura}, Self: três etapas que se repetem.',
    minutes: 4,
    blocks: [
      { t: 'p', text: 'Individuar-se é tornar-se uma pessoa inteira: aquilo que és quando deixas de ser só a parte que mostras. Carl Jung descreveu este caminho em três encontros.' },
      { t: 'diagram', id: 'caminho', caption: 'Três encontros. Nenhum fica feito de uma vez.' },
      {
        t: 'list',
        ordered: true,
        items: [
          {
            title: 'A sombra: a peça de aprendiz',
            text: 'Reconhecer como teu o que sempre viste nos outros. É o primeiro trabalho porque é o mais próximo: a sombra é feita da tua própria história.',
          },
          {
            title: '{A_figura}: a obra-prima',
            text: 'Retirar das pessoas que te atraem a imagem que nelas projetas e relacionares-te com ela dentro de ti. É mais difícil porque mexe com o amor e com a dependência.',
          },
          {
            title: 'O Self: a imagem da totalidade',
            text: 'Jung chamou-lhe Imago Dei. É a experiência de um centro que não é o ego e que o orienta. Não se conquista. Vai-se dando conta dele.',
          },
        ],
      },
      { t: 'quote', quoteId: 'j-aprendiz-obra' },
      {
        t: 'p',
        text: 'O caminho não é uma escada. Voltas à sombra muitas vezes, cada vez de outro sítio. É por isso que aqui as tuas sombras nunca são um diagnóstico fechado: mudam de estado, saem, e outras tomam o lugar.',
      },
    ],
    work: 'Qual das tuas cinco sombras estás mais perto de reconhecer como tua? O que te falta ver?',
  },
  {
    id: 'protocolo-dos-sonhos',
    n: 7,
    title: 'Protocolo dos Sonhos',
    summary: 'Quatro passos para trabalhar um sonho sem que ninguém o interprete por ti.',
    minutes: 4,
    blocks: [
      {
        t: 'p',
        text: 'O sonho mostra a tua situação interior tal como ela é, sem a versão que costumas contar de ti. Não precisa de ser decifrado por um especialista. Precisa de ser escutado por ti, com método.',
      },
      { t: 'diagram', id: 'protocolo', caption: 'Viver, registar, descodificar, integrar.' },
      {
        t: 'list',
        ordered: true,
        items: [
          { title: 'Viver', text: 'Antes de dormir, diz para ti que queres lembrar-te. Deixa papel ou o telemóvel à mão.' },
          {
            title: 'Registar',
            text: 'Logo ao acordar, antes de falares com alguém. No presente ("estou numa casa"), sem corrigir nem embelezar. Regista também a emoção com que acordaste.',
          },
          {
            title: 'Descodificar',
            text: 'Para cada imagem, a tua associação primeiro: o que é isto para mim? Depois, o que na minha vida acordada se parece com isto? Só no fim, o que seria esta figura se fosse uma parte de mim?',
          },
          { title: 'Integrar', text: 'Um gesto concreto no dia: uma conversa, um limite, um desenho, uma decisão pequena. Sem gesto, o sonho fica uma curiosidade.' },
        ],
      },
      { t: 'quote', quoteId: 'j-sonho-autorretrato' },
      { t: 'h', text: 'A metáfora do ginásio' },
      {
        t: 'p',
        text: 'A Jung pode segurar a barra contigo: faz-te as perguntas certas e aponta o que saltaste. Se levantar o peso por ti, o músculo não cresce. Por isso, no diário de sonhos, a Jung pergunta primeiro e só depois arrisca uma hipótese.',
      },
      { t: 'practice', label: 'Registar um sonho', to: '/caminho/sonhos' },
    ],
    work: 'Que sonho recente ainda te acompanha? Qual é a imagem mais forte dele?',
  },
  {
    id: 'descodificar',
    n: 8,
    title: 'Descodificar o inconsciente',
    summary: 'Figuras que aparecem muito nos sonhos e o que costumam trazer.',
    minutes: 3,
    blocks: [
      {
        t: 'p',
        text: 'Não existe dicionário de sonhos. A mesma cobra é uma coisa para quem cresceu no campo e outra para quem tem fobia. Ainda assim, há figuras que aparecem tantas vezes que vale a pena conhecê-las, como hipóteses de partida.',
      },
      { t: 'diagram', id: 'figuras', caption: 'Três famílias de figuras. A tua associação manda sempre.' },
      {
        t: 'list',
        items: [
          {
            title: 'Figuras hostis do teu sexo',
            text: 'O perseguidor, o rival, o desconhecido que te ameaça. Muitas vezes é a sombra: aquilo que recusas, a pedir para ser visto. Em vez de fugires, pergunta-lhe o que quer.',
          },
          {
            title: 'Figuras fascinantes do sexo que te atrai',
            text: 'A desconhecida luminosa, o guia, quem te chama para outro lado. Muitas vezes é {a_figura}. Repara no que essa figura faz e para onde te leva, mais do que na aparência.',
          },
          {
            title: 'Serpentes e outros animais',
            text: 'Instinto e energia que ainda não têm forma humana. Costumam aparecer quando uma parte da tua vida está demasiado controlada pela cabeça.',
          },
        ],
      },
      { t: 'p', text: 'Outras imagens frequentes: a casa (a tua psique, com caves e sótãos), a água (o inconsciente), o carro (a forma como conduzes a tua vida, e quem vai ao volante).' },
      { t: 'note', text: 'Usa isto para fazer perguntas, nunca para fechar respostas. Um símbolo que explicas depressa demais deixa de trabalhar em ti.' },
    ],
    work: 'Que figura aparece mais nos teus sonhos? Se fosse uma parte de ti, que parte seria?',
  },
  {
    id: 'imaginacao-ativa',
    n: 9,
    title: 'Imaginação Ativa',
    summary: 'Um diálogo acordado com uma figura interior, em quatro passos.',
    minutes: 5,
    blocks: [
      {
        t: 'p',
        text: 'Na imaginação ativa fazes acordado o que o sonho faz a dormir: deixas uma figura interior aparecer e falas com ela. Não é visualização guiada, porque não és tu que mandas na imagem. E não é devaneio, porque estás presente, com os teus valores, e respondes.',
      },
      { t: 'diagram', id: 'imaginacao', caption: 'Indução, observação, invocação, diálogo.' },
      {
        t: 'list',
        ordered: true,
        items: [
          { title: 'Indução', text: 'Senta-te sem distrações. Parte de uma imagem de um sonho, de uma emoção forte ou de uma das tuas sombras. Fica com ela até ganhar forma.' },
          { title: 'Observação', text: 'Deixa a imagem mexer-se sozinha. Se muda, deixa mudar. Não a corrijas nem a tornes mais bonita.' },
          { title: 'Invocação', text: 'Dirige-te à figura. Pergunta quem é e o que quer de ti. Trata-a como a alguém que tem razões próprias.' },
          {
            title: 'Diálogo',
            text: 'Escreve o que ela diz e o que tu respondes, à vez. Discorda quando discordares. O objetivo não é obedecer-lhe nem vencê-la: é chegarem a alguma coisa que nenhum dos dois tinha à partida.',
          },
        ],
      },
      { t: 'quote', quoteId: 'j-imagens-responsabilidade' },
      { t: 'h', text: 'Três regras' },
      {
        t: 'list',
        items: [
          { title: 'Figuras interiores, não pessoas reais', text: 'Não imagines pessoas vivas a fazer ou a dizer coisas. Trabalha a imagem que tens delas como uma figura tua.' },
          { title: 'Acaba sempre com um gesto', text: 'O que ficou combinado no diálogo cumpre-se cá fora, numa coisa pequena. É isso que o distingue de fantasia.' },
          {
            title: 'Para se ficar demais',
            text: 'Se a imagem te assoberbar, abre os olhos, põe os pés no chão e escreve o que aconteceu. Quem já teve episódios de psicose ou de dissociação deve fazer esta prática só com acompanhamento clínico.',
          },
        ],
      },
      { t: 'practice', label: 'Fazer uma sessão guiada', to: '/caminho/imaginacao' },
    ],
    work: 'Com qual das tuas sombras gostavas de falar primeiro? O que lhe perguntavas?',
  },
  {
    id: 'rebis',
    n: 10,
    title: 'Rebis',
    summary: 'A imagem da pessoa inteira, e o que ela não é.',
    minutes: 3,
    blocks: [
      {
        t: 'p',
        text: 'Os alquimistas desenhavam o fim da obra como uma só figura com duas cabeças, sol e lua, rei e rainha. Chamavam-lhe Rebis, a coisa dupla. Carl Jung leu nela uma imagem psicológica: a pessoa que deixou de precisar que outro carregue a sua metade.',
      },
      { t: 'diagram', id: 'rebis', caption: 'Dois num só. Os opostos não se anulam: seguram-se.' },
      {
        t: 'p',
        text: 'Voltamos assim ao mito com que começaste. Em Platão, cada pessoa procura a metade que lhe cortaram. Jung concorda com a saudade e discorda do sítio onde a procuras: a metade que te falta não está noutra pessoa. Está em ti, por viver.',
      },
      { t: 'h', text: 'O que isto não é' },
      {
        t: 'p',
        text: 'Não é perfeição nem autossuficiência. Continuas a precisar de pessoas, e passas a vê-las como são. E não é uma técnica para atrair ninguém. Quem usa estas ideias para manipular só mudou de máscara: continua a precisar de controlar no outro o que não suporta sentir em si.',
      },
      {
        t: 'p',
        text: 'O efeito que se nota por fora é simples e não se finge: mais presença, menos carência, menos medo de perder. As pessoas sentem a diferença entre quem as quer e quem precisa delas.',
      },
      { t: 'quote', quoteId: 'j-individuacao-mundo' },
    ],
    work: 'O que é que ainda esperas que outra pessoa seja por ti?',
  },
];

export function figureWord(gender: string | null | undefined): string {
  if (gender === 'homem') return 'anima';
  if (gender === 'mulher') return 'animus';
  return 'anima ou animus';
}

export function fillTokens(text: string, gender: string | null | undefined): string {
  const withArticle = gender === 'homem' ? 'a anima' : gender === 'mulher' ? 'o animus' : 'a anima ou o animus';
  const yours = gender === 'homem' ? 'a tua anima' : gender === 'mulher' ? 'o teu animus' : 'a tua anima ou o teu animus';
  return text
    .replaceAll('{a_tua_figura}', yours)
    .replaceAll('{A_figura}', withArticle.charAt(0).toUpperCase() + withArticle.slice(1))
    .replaceAll('{a_figura}', withArticle)
    .replaceAll('{figura}', figureWord(gender));
}
