// The initial mapping: exactly twenty open questions, one at a time, each one
// following from what the person has just said.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { MappingState } from '../../shared/types';
import { api, errorText } from '../api';
import { DemoNotice, Erro } from '../components/bits';

const KEY = ['mapping'] as const;

export function Questions() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [answer, setAnswer] = useState('');
  const [confirmRestart, setConfirmRestart] = useState(false);
  const box = useRef<HTMLTextAreaElement | null>(null);

  const mapping = useQuery({ queryKey: KEY, queryFn: () => api<MappingState>('/mapping') });
  const state = mapping.data;

  const send = useMutation({
    mutationFn: (body: { n: number; answer: string }) => api<MappingState>('/mapping/answer', { body }),
    onSuccess: (next) => {
      qc.setQueryData(KEY, next);
      setAnswer('');
    },
  });

  const restart = useMutation({
    mutationFn: () => api<{ ok: boolean }>('/mapping/restart', { method: 'POST' }),
    onSuccess: () => {
      setConfirmRestart(false);
      setAnswer('');
      void qc.invalidateQueries({ queryKey: KEY });
    },
  });

  // After the twentieth answer the profile is built on its own screen.
  useEffect(() => {
    if (state?.profileReady) navigate('/perfil', { replace: true });
  }, [state?.profileReady, navigate]);

  const n = state?.next?.n;
  useEffect(() => {
    if (n) box.current?.focus({ preventScroll: true });
  }, [n]);

  if (mapping.isPending) {
    return (
      <main className="ecra-inteiro" aria-busy="true">
        <div className="marca-pulso" aria-hidden="true" />
      </main>
    );
  }
  if (mapping.isError || !state) {
    return (
      <main className="ecra-inteiro">
        <Erro>{errorText(mapping.error)}</Erro>
        <button type="button" className="botao botao--linha" onClick={() => void mapping.refetch()}>
          Tentar de novo
        </button>
      </main>
    );
  }

  const next = state.next;
  const done = state.answered.length;
  const busy = send.isPending;

  return (
    <main className="pagina pagina--estreita">
      <header className="cabeca">
        <p className="passo">Passo 3 de 3</p>
        <div className="progresso" role="progressbar" aria-valuemin={0} aria-valuemax={state.total} aria-valuenow={done} aria-label="Perguntas respondidas">
          <span style={{ width: `${(done / state.total) * 100}%` }} />
        </div>
        <p className="quieto pequeno">
          {next ? `Pergunta ${next.n} de ${state.total}` : `${done} de ${state.total}`}
        </p>
      </header>

      {done === 0 ? (
        <p className="quieto">
          São vinte perguntas abertas. Não há respostas certas, e ninguém as lê além de ti e da Jung. Quanto mais concreto fores (uma situação, uma pessoa, uma
          frase que disseste), mais certeiro fica o retrato. Demora uns vinte minutos e podes parar e voltar.
        </p>
      ) : null}
      <DemoNotice>
        Modo de demonstração: a inteligência artificial ainda não está ligada. As perguntas são as de base, e o perfil no fim é um exemplo construído a partir de
        palavras-chave, não uma leitura tua.
      </DemoNotice>

      {next ? (
        <form
          className="pilha"
          key={next.n}
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate({ n: next.n, answer });
          }}
        >
          <div className="pergunta" aria-live="polite">
            {next.bridge ? <p className="pergunta-ponte">{next.bridge}</p> : null}
            <h1 className="pergunta-texto">{next.question}</h1>
          </div>
          <label className="campo">
            <span className="so-leitor">A tua resposta</span>
            <textarea ref={box} rows={6} maxLength={6000} placeholder="Escreve como falas." value={answer} onChange={(e) => setAnswer(e.target.value)} />
          </label>
          {send.isError ? <Erro>{errorText(send.error)}</Erro> : null}
          <div className="pilha-curta">
            <button type="submit" className="botao" disabled={busy || answer.trim().length < 2}>
              {busy ? 'A pensar na pergunta seguinte' : next.n === state.total ? 'Responder e ver o meu perfil' : 'Responder'}
            </button>
            <button type="button" className="botao botao--texto" disabled={busy} onClick={() => send.mutate({ n: next.n, answer: '' })}>
              Não quero responder a esta
            </button>
          </div>
        </form>
      ) : (
        <div className="pilha centro" aria-busy="true">
          <div className="marca-pulso" aria-hidden="true" />
          <p className="quieto">A preparar a pergunta.</p>
        </div>
      )}

      {done > 0 ? (
        <details className="detalhe">
          <summary>O que já respondeste</summary>
          <ol className="respostas">
            {state.answered.map((a) => (
              <li key={a.n}>
                <p className="respostas-pergunta">{a.question}</p>
                <p className="palavras-tuas">{a.answer}</p>
              </li>
            ))}
          </ol>
          {confirmRestart ? (
            <div className="pilha-curta">
              <p>Recomeçar apaga as respostas que já deste. Não dá para desfazer.</p>
              <div className="linha-acoes">
                <button type="button" className="botao botao--perigo botao--pequeno" disabled={restart.isPending} onClick={() => restart.mutate()}>
                  Apagar e recomeçar
                </button>
                <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setConfirmRestart(false)}>
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setConfirmRestart(true)}>
              Recomeçar as perguntas
            </button>
          )}
          {restart.isError ? <Erro>{errorText(restart.error)}</Erro> : null}
        </details>
      ) : null}
    </main>
  );
}
