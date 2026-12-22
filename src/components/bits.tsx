// Small shared pieces: the work card, the help lines, a quotation, notices.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { CRISIS_LINES } from '../../shared/content/crisis';
import type { QuoteView, WorkItem } from '../../shared/types';
import { api, errorText } from '../api';
import { useSession } from '../session';

export const WORK_LABEL: Record<string, string> = {
  percecao: 'Perceção',
  pergunta: 'Pergunta para levares contigo',
  exercicio: 'Exercício',
  decisao: 'Decisão',
};

/** One concrete piece of work. It can be marked as done, with a note on what came of it. */
export function WorkCard({ work }: { work: WorkItem }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const change = useMutation({
    mutationFn: (body: { status: WorkItem['status']; response?: string }) => api<WorkItem>(`/work/${work.id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ['work'] });
      void qc.invalidateQueries({ queryKey: ['chat'] });
      void qc.invalidateQueries({ queryKey: ['shadows'] });
    },
  });
  const status = change.data?.status ?? work.status;
  const response = change.data?.response ?? work.response;
  // When the answer box opens it may sit below what is visible: bring it into view.
  const formRef = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    if (!open) return;
    formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    formRef.current?.querySelector('textarea')?.focus({ preventScroll: true });
  }, [open]);

  return (
    <div className={`trabalho trabalho--${work.kind}${status !== 'aberto' ? ' trabalho--fechado' : ''}`}>
      <p className="trabalho-tipo">
        {WORK_LABEL[work.kind] ?? 'Trabalho'}
        {work.shadowName ? <span className="trabalho-sombra">{work.shadowName}</span> : null}
      </p>
      <p className="trabalho-texto">{work.text}</p>
      {status === 'feito' && response ? <p className="trabalho-resposta">{response}</p> : null}
      {status === 'aberto' && !open ? (
        <div className="linha-acoes">
          <button type="button" className="botao botao--linha botao--pequeno" onClick={() => setOpen(true)}>
            Já fiz
          </button>
          <button type="button" className="botao botao--texto botao--pequeno" disabled={change.isPending} onClick={() => change.mutate({ status: 'saltado' })}>
            Deixar passar
          </button>
        </div>
      ) : null}
      {status === 'aberto' && open ? (
        <form
          ref={formRef}
          className="pilha-curta trabalho-form"
          onSubmit={(e) => {
            e.preventDefault();
            change.mutate({ status: 'feito', response: note });
          }}
        >
          <label className="campo">
            <span>O que viste ou fizeste? Podes deixar em branco.</span>
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={3000} />
          </label>
          <div className="linha-acoes">
            <button type="submit" className="botao botao--pequeno" disabled={change.isPending}>
              Guardar
            </button>
            <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setOpen(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
      {status !== 'aberto' ? (
        <p className="quieto pequeno">
          {status === 'feito' ? 'Feito.' : 'Deixado passar.'}{' '}
          <button type="button" className="botao botao--texto botao--pequeno" disabled={change.isPending} onClick={() => change.mutate({ status: 'aberto' })}>
            Reabrir
          </button>
        </p>
      ) : null}
      {change.isError ? <Erro>{errorText(change.error)}</Erro> : null}
    </div>
  );
}

/** Real numbers, shown whenever there are signs of risk. */
export function CrisisCard() {
  return (
    <aside className="ajuda" aria-label="Ajuda imediata">
      <p className="ajuda-titulo">Se estás em perigo ou a pensar em fazer-te mal, liga já. Eu continuo aqui.</p>
      <ul>
        {CRISIS_LINES.map((l) => (
          <li key={l.phone}>
            <a href={`tel:${l.phone.replace(/\s/g, '')}`}>{l.phone}</a>
            <span>
              <strong>{l.name}</strong>
              {l.note}
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** Text for display sizes: a hyphenated word ("mostrar-lhe") is never split across two lines. */
export function Unbroken({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\S*-\S*)/).map((part, i) =>
        part.includes('-') ? (
          <span key={i} className="junto">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function QuoteBlock({ quote, large }: { quote: QuoteView | { author: string; text: string; source: string }; large?: boolean }) {
  return (
    <figure className={large ? 'citacao citacao--grande' : 'citacao'}>
      <blockquote>{large ? <Unbroken text={quote.text} /> : quote.text}</blockquote>
      <figcaption>
        {/* Every Portuguese text in the library is the app's own translation, and says so. */}
        {quote.author}, {quote.source} (tradução nossa)
      </figcaption>
    </figure>
  );
}

export function Erro({ children }: { children: ReactNode }) {
  return (
    <p className="erro" role="alert">
      {children}
    </p>
  );
}

/** Says plainly, wherever it matters, that the answers on screen are examples. */
export function DemoNotice({ children }: { children?: ReactNode }) {
  const { capabilities } = useSession();
  if (capabilities.ai !== 'demo') return null;
  return (
    <p className="aviso">
      {children ?? 'Modo de demonstração: a inteligência artificial ainda não está ligada, por isso as respostas da Jung são exemplos e não leituras tuas.'}
    </p>
  );
}

export function PageHead({ title, lead, back }: { title: string; lead?: string; back?: ReactNode }) {
  return (
    <header className="cabeca">
      {back}
      <h1 className="titulo">{title}</h1>
      {lead ? <p className="quieto">{lead}</p> : null}
    </header>
  );
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Whether the page is in front of the person: not in a tab behind another, nor on a locked phone. */
export function usePageInFront(): boolean {
  const [inFront, setInFront] = useState(() => !document.hidden);
  useEffect(() => {
    const on = () => setInFront(!document.hidden);
    on();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return inFront;
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "21 de dezembro" from YYYY-MM-DD or an ISO instant. */
export function dayLabel(iso: string, withYear = false): string {
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const d = isDateOnly ? new Date(`${iso}T12:00:00`) : new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} de ${MONTHS[d.getMonth()]}${withYear ? ` de ${d.getFullYear()}` : ''}`;
}
