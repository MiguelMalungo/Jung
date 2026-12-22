// "Hoje": the morning ritual. An authentic Jung quote, the person's shadows reread in
// its light, a focus phrase, the image of the day and the tone of the day.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { AstroToday, CoupleState, Ritual, RitualTodayResponse, WorkItem } from '../../shared/types';
import { api, errorText } from '../api';
import { AudioPlayer } from '../components/AudioPlayer';
import { DayMandala } from '../components/DayMandala';
import { PsycheMap, ShadowMark } from '../components/PsycheMap';
import { Erro, Unbroken, WorkCard, useReducedMotion } from '../components/bits';
import { firstName, useSession } from '../session';

const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Boa noite';
  if (h < 12) return 'Bom dia';
  if (h < 20) return 'Boa tarde';
  return 'Boa noite';
}

function longDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

/** The ritual itself. Used for today and for earlier days. */
export function RitualView({ ritual, reveal }: { ritual: Ritual; reveal?: boolean }) {
  return (
    <article className={reveal ? 'ritual ritual--revelar' : 'ritual'}>
      <figure className="ritual-imagem">
        {/* Drawn live when the app can; the picture when it carries a portrait or was made by AI. */}
        {ritual.art && !ritual.art.photo ? (
          <DayMandala art={ritual.art} />
        ) : (
          <img className={ritual.art ? 'imagem-simbolica' : undefined} src={ritual.imageUrl} alt="" width="1024" height="1024" />
        )}
        <figcaption>{ritual.themePhrase}</figcaption>
        {ritual.art ? (
          <details className="ler-imagem">
            <summary>Ler a imagem</summary>
            <p>
              {ritual.art.photo ? 'Ao centro estás tu.' : 'Ao centro está o Self.'} À volta, as três órbitas do teu mapa: as sombras ativas na de fora, as que
              estás a resolver na do meio, as integradas junto ao centro. Cada losango é uma sombra tua. No anel de fora estão o Sol, a Lua e os planetas, onde
              estão hoje no céu. A figura entre as órbitas muda todos os dias.
            </p>
          </details>
        ) : null}
      </figure>

      <figure className="citacao citacao--grande ritual-parte">
        <blockquote>
          <Unbroken text={ritual.quote.text} />
        </blockquote>
        <figcaption>
          {ritual.quote.author}, {ritual.quote.source}
          {ritual.quote.ownTranslation ? ' (tradução nossa)' : ''}
        </figcaption>
      </figure>

      <div className="ritual-parte">
        <AudioPlayer src={ritual.audioUrl} text={ritual.voiceText} />
      </div>

      {ritual.mode === 'demo' ? (
        <p className="aviso ritual-parte">
          Ritual de demonstração: a citação é autêntica, mas a leitura das tuas sombras é um exemplo, porque a inteligência artificial ainda não está ligada.
        </p>
      ) : null}

      <p className="texto-jung ritual-parte">{ritual.reading}</p>

      <section className="ritual-parte" aria-label="As tuas sombras hoje">
        <ul className="ritual-sombras">
          {ritual.shadows.map((s) => (
            <li key={s.shadowId}>
              <p className="ritual-sombra-nome">
                <ShadowMark status={s.status} />
                {s.name}
              </p>
              <p>{s.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="foco ritual-parte" aria-label="Foco de hoje">
        <p className="foco-rotulo">Foco de hoje</p>
        <p className="foco-frase">{ritual.focus}</p>
      </section>

      {ritual.stoic ? (
        <figure className="citacao ritual-parte">
          <blockquote>{ritual.stoic.text}</blockquote>
          <figcaption>
            {ritual.stoic.author}, {ritual.stoic.source}
            {ritual.stoic.ownTranslation ? ' (tradução nossa)' : ''}
          </figcaption>
        </figure>
      ) : null}

      {ritual.astroTone ? (
        <section className="tom ritual-parte" aria-label="Tom do dia">
          <p className="tom-rotulo">Tom do dia</p>
          <p>{ritual.astroTone}</p>
        </section>
      ) : null}
    </article>
  );
}

export function Today() {
  const { user } = useSession();
  const qc = useQueryClient();
  const reduced = useReducedMotion();
  const wasNew = useRef<boolean | null>(null);
  // The ritual unfolds once. Any touch, key or scroll shows everything at once.
  const [unfolding, setUnfolding] = useState(true);

  const today = useQuery({
    queryKey: ['ritual', 'today'],
    queryFn: () => api<RitualTodayResponse>('/ritual/today'),
    refetchInterval: (q) => (q.state.data?.status === 'a_preparar' ? 3000 : false),
    refetchOnWindowFocus: true,
  });
  const work = useQuery({ queryKey: ['work', 'aberto'], queryFn: () => api<WorkItem[]>('/work?status=aberto') });
  const astro = useQuery({ queryKey: ['astro', 'today'], queryFn: () => api<AstroToday>('/astro/today'), staleTime: 600_000 });
  // Couple Mode: a reading the other person asked for, or one of mine that finished while I was away.
  const couple = useQuery({ queryKey: ['couple'], queryFn: () => api<CoupleState>('/couple'), refetchOnWindowFocus: true });
  const waiting = couple.data?.status === 'ativo' ? couple.data.sessions.find((s) => s.status === 'pronto' && !s.seen) : undefined;
  const retry = useMutation({
    mutationFn: () => api<RitualTodayResponse>('/ritual/retry', { method: 'POST' }),
    onSuccess: (data) => qc.setQueryData(['ritual', 'today'], data),
  });

  const ritual = today.data?.ritual ?? null;
  // The reveal plays once: the first time today's ritual is opened.
  if (ritual && wasNew.current === null) wasNew.current = ritual.openedAt === null;
  const ritualId = ritual?.id;
  const unopened = ritual ? ritual.openedAt === null : false;
  useEffect(() => {
    if (ritualId && unopened) void api(`/ritual/${ritualId}/opened`, { method: 'POST' }).catch(() => undefined);
  }, [ritualId, unopened]);
  useEffect(() => {
    if (!ritualId || !unfolding) return;
    const done = () => setUnfolding(false);
    const timer = setTimeout(done, 7000);
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
    for (const name of events) window.addEventListener(name, done, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, done);
    };
  }, [ritualId, unfolding]);

  const status = today.data?.status;
  const openWork = work.data ?? [];

  return (
    <main className="pagina pagina--ritual">
      <header className="cabeca centro">
        <p className="quieto">{longDate(ritual?.date ?? new Date().toISOString().slice(0, 10))}</p>
        <h1 className="titulo">
          {greeting()}, {firstName(user.name)}
        </h1>
      </header>

      {waiting ? (
        <p className="aviso aviso--casal">
          {waiting.startedByMe
            ? 'A tua leitura para antes da conversa está pronta.'
            : `${couple.data?.partnerName ?? 'A outra pessoa'} pediu um momento antes de uma conversa. A tua leitura está pronta.`}{' '}
          <Link to="/eu/casal">Ver a minha leitura</Link>
        </p>
      ) : null}

      {today.isPending || status === 'a_preparar' ? (
        <div className="pilha centro" aria-busy="true">
          <div className="mapa-moldura mapa-moldura--pequena">
            <PsycheMap current={[]} working label="A preparar o ritual de hoje" />
          </div>
          <p className="texto-jung centro">A preparar o teu ritual de hoje.</p>
          <p className="quieto pequeno">A escolher a citação e a reler as tuas sombras. Costuma demorar menos de um minuto.</p>
        </div>
      ) : null}

      {today.isError ? (
        <div className="pilha centro">
          <Erro>{errorText(today.error)}</Erro>
          <button type="button" className="botao botao--linha" onClick={() => void today.refetch()}>
            Tentar de novo
          </button>
        </div>
      ) : null}

      {status === 'erro' ? (
        <div className="pilha centro">
          <Erro>{today.data?.error ?? 'Não foi possível preparar o ritual de hoje.'}</Erro>
          <button type="button" className="botao botao--linha" disabled={retry.isPending} onClick={() => retry.mutate()}>
            Preparar de novo
          </button>
          {retry.isError ? <Erro>{errorText(retry.error)}</Erro> : null}
        </div>
      ) : null}

      {status === 'sem_perfil' ? (
        <div className="pilha centro">
          <p className="texto-jung centro">Neste momento não tens nenhuma sombra em trabalho, por isso não há o que reler esta manhã.</p>
          <Link className="botao botao--linha" to="/sombras">
            Ver as minhas sombras
          </Link>
        </div>
      ) : null}

      {ritual ? <RitualView ritual={ritual} reveal={wasNew.current === true && unfolding && !reduced} /> : null}

      {!ritual && astro.data?.text ? (
        <section className="tom" aria-label="Tom do dia">
          <p className="tom-rotulo">Tom do dia</p>
          <p>{astro.data.text}</p>
        </section>
      ) : null}

      <section className="bloco" aria-labelledby="em-aberto">
        <h2 id="em-aberto" className="subtitulo">
          Trabalho em aberto
        </h2>
        {openWork.length ? (
          <div className="pilha">
            {openWork.slice(0, 3).map((w) => (
              <WorkCard key={w.id} work={w} />
            ))}
            {openWork.length > 3 ? <p className="quieto pequeno">E mais {openWork.length - 3} na conversa.</p> : null}
          </div>
        ) : (
          <p className="quieto">
            Nada em aberto. Quando algo te irritar ou ficar a pesar, leva-o à <Link to="/conversa">conversa</Link>: sai sempre de lá com uma coisa concreta para
            fazer.
          </p>
        )}
      </section>

      <p className="centro">
        <Link className="botao botao--texto" to="/hoje/anteriores">
          Rituais anteriores
        </Link>
      </p>
    </main>
  );
}
