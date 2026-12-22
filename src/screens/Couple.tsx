// Couple Mode. Two linked accounts; before a difficult conversation, each person gets
// from their own Jung what they may be projecting onto the other. Only general
// tendencies cross between the two bots, never messages, names or episodes.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { CoupleFeedback, CoupleSession, CoupleState } from '../../shared/types';
import { ApiFailure, api, errorText } from '../api';
import { Erro, dayLabel } from '../components/bits';
import { useSession } from '../session';

const KEY = ['couple'] as const;

const PARTS: { key: keyof CoupleFeedback; label: string }[] = [
  { key: 'mainProjection', label: 'O que podes estar a projetar' },
  { key: 'howItShows', label: 'Como costuma aparecer na conversa' },
  { key: 'whatIsYours', label: 'O que é teu' },
  { key: 'whatMayBeTheirs', label: 'O que pode não ser teu' },
  { key: 'beforeYouTalk', label: 'Antes de falares' },
  { key: 'question', label: 'Uma pergunta para levares' },
];

function SessionView({ session, partner }: { session: CoupleSession; partner: string }) {
  return (
    <li className="registo registo--aberto">
      <p className="linha-data">
        {dayLabel(session.createdAt, true)}, pedido por {session.startedByMe ? 'ti' : partner}
      </p>
      {session.topic ? <p className="palavras-tuas">Tema: {session.topic}</p> : null}
      {session.status === 'a_preparar' ? (
        <p className="a-escrever" aria-busy="true">
          <span className="marca-pulso marca-pulso--pequena" aria-hidden="true" />
          <span className="quieto">A tua Jung e a da outra pessoa estão a trocar o essencial. Demora cerca de um minuto.</span>
        </p>
      ) : null}
      {session.status === 'erro' ? <Erro>Não foi possível preparar este momento. Tenta de novo.</Erro> : null}
      {session.feedback ? (
        <dl className="sombra-detalhe">
          {PARTS.filter((p) => session.feedback?.[p.key]).map((p) => (
            <div key={p.key}>
              <dt>{p.label}</dt>
              <dd className={p.key === 'question' || p.key === 'mainProjection' ? 'texto-jung' : undefined}>{session.feedback?.[p.key]}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {session.mode === 'demo' && session.status === 'pronto' ? <p className="quieto pequeno">Resposta de demonstração.</p> : null}
    </li>
  );
}

export function Couple() {
  const { capabilities } = useSession();
  const qc = useQueryClient();
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState('');
  const [topic, setTopic] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);

  const couple = useQuery({
    queryKey: KEY,
    queryFn: () => api<CoupleState>('/couple'),
    refetchInterval: (q) => {
      const data = q.state.data;
      if (data?.status === 'convite') return 5000;
      return data?.sessions.some((s) => s.status === 'a_preparar') ? 3000 : false;
    },
  });
  const set = (data: CoupleState) => qc.setQueryData(KEY, data);
  const invite = useMutation({ mutationFn: () => api<CoupleState>('/couple/invite', { body: { consent } }), onSuccess: set });
  const join = useMutation({ mutationFn: () => api<CoupleState>('/couple/join', { body: { code: code.trim().toUpperCase(), consent } }), onSuccess: set });
  const leave = useMutation({
    mutationFn: () => api<CoupleState>('/couple/leave', { method: 'POST' }),
    onSuccess: (data) => {
      set(data);
      setConfirmLeave(false);
    },
  });
  const before = useMutation({
    mutationFn: () => api<CoupleState>('/couple/before', { body: { topic: topic.trim() } }),
    onSuccess: (data) => {
      set(data);
      setTopic('');
    },
  });

  const state = couple.data;
  const needsPlan = (e: unknown) => e instanceof ApiFailure && e.code === 'plano';

  // A finished reading that is now on screen counts as seen, so "Hoje" stops announcing it.
  const unseen = state?.sessions.filter((s) => s.status === 'pronto' && !s.seen).length ?? 0;
  useEffect(() => {
    if (!unseen) return;
    let cancelled = false;
    void api<CoupleState>('/couple/seen', { method: 'POST' })
      .then((data) => {
        if (!cancelled) qc.setQueryData(KEY, data);
      })
      .catch(() => {
        /* the notice simply stays until the next visit */
      });
    return () => {
      cancelled = true;
    };
  }, [unseen, qc]);

  return (
    <main className="pagina pagina--estreita">
      <header className="cabeca">
        <Link to="/eu" className="voltar">
          Voltar
        </Link>
        <h1 className="titulo">Modo Casal</h1>
        <p className="quieto">
          Antes de uma conversa difícil, cada pessoa vê o que pode estar a projetar na outra. Cada uma recebe a sua leitura, só para si.
        </p>
      </header>

      {couple.isError ? <Erro>{errorText(couple.error)}</Erro> : null}

      {state?.status === 'nenhum' && capabilities.noLogin ? (
        <p className="aviso">
          {capabilities.inBrowser
            ? 'O Modo Casal liga duas contas através de um servidor. Esta versão corre só no teu navegador, para uma pessoa, por isso aqui não há a quem ligar. Fica a descrição de como funciona.'
            : 'O Modo Casal liga duas contas. Neste computador a app abre sem conta, para uma só pessoa, por isso ainda não há a quem ligar. Fica disponível quando o início de sessão for reativado.'}
        </p>
      ) : null}

      {state?.status === 'nenhum' ? (
        <div className="pilha">
          <div className="nota">
            <p>O que passa de uma Jung para a outra é um resumo geral: o que cada pessoa tende a projetar, onde reage com mais força, o que costuma pedir sem dizer.</p>
            <p>Nunca passam mensagens, capturas, nomes de outras pessoas nem episódios concretos. O resumo não fica guardado. Qualquer das duas pessoas pode terminar a ligação quando quiser.</p>
          </div>
          {capabilities.inBrowser ? null : (
            <>
              <label className="marcar">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>Aceito que a minha Jung partilhe esse resumo geral com a Jung da pessoa a quem me ligar.</span>
              </label>

              <section className="bloco" aria-labelledby="convidar">
                <h2 id="convidar" className="subtitulo">
                  Convidar
                </h2>
                <p className="quieto">Crias um código para dares à outra pessoa. Precisa de subscrição, e uma chega para as duas contas.</p>
                <button type="button" className="botao" disabled={!consent || invite.isPending} onClick={() => invite.mutate()}>
                  Criar um código de convite
                </button>
                {invite.isError ? (
                  <Erro>
                    {errorText(invite.error)} {needsPlan(invite.error) ? <Link to="/eu">Ver a subscrição</Link> : null}
                  </Erro>
                ) : null}
              </section>

              <section className="bloco" aria-labelledby="juntar">
                <h2 id="juntar" className="subtitulo">
                  Tenho um código
                </h2>
                <form
                  className="pilha-curta"
                  onSubmit={(e) => {
                    e.preventDefault();
                    join.mutate();
                  }}
                >
                  <label className="campo campo--curto">
                    <span>Código de convite</span>
                    <input type="text" autoCapitalize="characters" autoComplete="off" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} />
                  </label>
                  <button type="submit" className="botao botao--linha" disabled={!consent || code.trim().length < 6 || join.isPending}>
                    Ligar as contas
                  </button>
                  {join.isError ? <Erro>{errorText(join.error)}</Erro> : null}
                </form>
              </section>
            </>
          )}
        </div>
      ) : null}

      {state?.status === 'convite' ? (
        <div className="pilha">
          <p>Dá este código à outra pessoa. Ela escreve-o aqui, no Modo Casal da conta dela.</p>
          <p className="codigo" aria-label="Código de convite">
            {state.inviteCode}
          </p>
          <p className="quieto pequeno">Esta página atualiza sozinha quando as contas ficarem ligadas.</p>
          <button type="button" className="botao botao--texto" disabled={leave.isPending} onClick={() => leave.mutate()}>
            Cancelar o convite
          </button>
          {leave.isError ? <Erro>{errorText(leave.error)}</Erro> : null}
        </div>
      ) : null}

      {state?.status === 'ativo' ? (
        <div className="pilha">
          <p>
            A tua conta está ligada à de <strong>{state.partnerName}</strong>.
          </p>
          {!state.unlocked ? (
            <p className="aviso">
              A subscrição terminou. Para voltarem a usar este momento, uma das duas contas precisa de a reativar. <Link to="/eu">Ver a subscrição</Link>
            </p>
          ) : null}

          <form
            className="pilha"
            onSubmit={(e) => {
              e.preventDefault();
              before.mutate();
            }}
          >
            <label className="campo">
              <span>Sobre o que vão falar? Opcional. O que escreveres aqui é mostrado a {state.partnerName}.</span>
              <input type="text" maxLength={400} value={topic} onChange={(e) => setTopic(e.target.value)} />
            </label>
            <button type="submit" className="botao" disabled={before.isPending || !state.unlocked}>
              Antes da discussão
            </button>
            <p className="quieto pequeno">{state.partnerName} recebe um aviso e a sua própria leitura. Ninguém vê a leitura da outra pessoa.</p>
            {before.isError ? <Erro>{errorText(before.error)}</Erro> : null}
          </form>

          {state.sessions.length ? (
            <section className="bloco" aria-labelledby="momentos">
              <h2 id="momentos" className="subtitulo">
                As tuas leituras
              </h2>
              <ul className="lista-linhas">
                {state.sessions.map((s) => (
                  <SessionView key={s.id} session={s} partner={state.partnerName ?? 'a outra pessoa'} />
                ))}
              </ul>
            </section>
          ) : null}

          {confirmLeave ? (
            <div className="pilha-curta">
              <p>Terminar a ligação apaga as leituras deste modo nas duas contas.</p>
              <div className="linha-acoes">
                <button type="button" className="botao botao--perigo botao--pequeno" disabled={leave.isPending} onClick={() => leave.mutate()}>
                  Terminar a ligação
                </button>
                <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setConfirmLeave(false)}>
                  Cancelar
                </button>
              </div>
              {leave.isError ? <Erro>{errorText(leave.error)}</Erro> : null}
            </div>
          ) : (
            <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setConfirmLeave(true)}>
              Terminar a ligação
            </button>
          )}
        </div>
      ) : null}
    </main>
  );
}
