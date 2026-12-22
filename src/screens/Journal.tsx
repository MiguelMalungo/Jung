// The two practices of the path, each with its own journal:
// the Dream Protocol and Active Imagination.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import type { JournalEntry, JournalKind } from '../../shared/types';
import { api, errorText } from '../api';
import { DemoNotice, Erro, dayLabel } from '../components/bits';

interface Field {
  id: string;
  label: string;
  hint: string;
  rows: number;
  required?: boolean;
}

const SETUP: Record<JournalKind, { title: string; lead: string; lesson: string; submit: string; working: string; empty: string; fields: Field[] }> = {
  sonho: {
    title: 'Diário de sonhos',
    lead: 'Regista logo ao acordar, no presente, sem corrigir. A Jung não interpreta por ti: devolve-te perguntas e um gesto para hoje.',
    lesson: '/caminho/licao/protocolo-dos-sonhos',
    submit: 'Guardar e trabalhar o sonho',
    working: 'A ler o teu sonho',
    empty: 'Ainda não registaste nenhum sonho.',
    fields: [
      { id: 'sonho', label: 'O sonho', hint: 'No presente: "estou numa casa". Um fragmento chega.', rows: 6, required: true },
      { id: 'emocao', label: 'Com que emoção acordaste?', hint: 'Uma ou duas palavras.', rows: 1 },
      { id: 'associacoes', label: 'As tuas associações', hint: 'Para cada imagem forte: o que é isto para mim?', rows: 3 },
      { id: 'vida', label: 'O que na tua vida acordada se parece com isto?', hint: 'Uma situação, uma pessoa, uma decisão por tomar.', rows: 2 },
    ],
  },
  imaginacao: {
    title: 'Imaginação ativa',
    lead: 'Um diálogo acordado com uma figura interior. Senta-te sem distrações, deixa a imagem aparecer e escreve o que ela diz e o que tu respondes.',
    lesson: '/caminho/licao/imaginacao-ativa',
    submit: 'Guardar a sessão',
    working: 'A ler o diálogo',
    empty: 'Ainda não fizeste nenhuma sessão.',
    fields: [
      { id: 'partida', label: 'De onde partes', hint: 'Uma imagem de um sonho, uma emoção forte ou uma das tuas sombras.', rows: 2 },
      { id: 'figura', label: 'A figura que apareceu', hint: 'Como é, onde está, o que faz. Não a tornes mais bonita.', rows: 2 },
      { id: 'dialogo', label: 'O diálogo', hint: 'Ela diz, tu respondes, à vez. Discorda quando discordares.', rows: 8, required: true },
      { id: 'gesto', label: 'O gesto com que fechas', hint: 'Uma coisa pequena, cá fora, que cumpre o que ficou combinado.', rows: 2 },
    ],
  },
};

function Entry({ entry, labels, startOpen }: { entry: JournalEntry; labels: Field[]; startOpen: boolean }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(startOpen);
  const [confirm, setConfirm] = useState(false);
  const remove = useMutation({
    mutationFn: () => api<{ ok: boolean }>(`/journal/${entry.id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journal', entry.kind] }),
  });
  return (
    <li className={open ? 'registo registo--aberto' : 'registo'}>
      <button type="button" className="linha-botao" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="linha-data">{dayLabel(entry.createdAt, true)}</span>
        <span className="linha-titulo">{entry.title}</span>
      </button>
      {open ? (
        <div className="pilha">
          {labels
            .filter((f) => entry.fields[f.id])
            .map((f) => (
              <div key={f.id}>
                <p className="rotulo">{f.label}</p>
                <p className="palavras-tuas">{entry.fields[f.id]}</p>
              </div>
            ))}
          {entry.reflection ? (
            <div className="devolucao">
              <p className="rotulo">O que a Jung devolve</p>
              <div className="texto-jung">
                {entry.reflection.split(/\n{2,}/).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
              {entry.mode === 'demo' ? <p className="quieto pequeno">Resposta de demonstração.</p> : null}
            </div>
          ) : null}
          {confirm ? (
            <div className="linha-acoes">
              <button type="button" className="botao botao--perigo botao--pequeno" disabled={remove.isPending} onClick={() => remove.mutate()}>
                Apagar este registo
              </button>
              <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setConfirm(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setConfirm(true)}>
              Apagar
            </button>
          )}
          {remove.isError ? <Erro>{errorText(remove.error)}</Erro> : null}
        </div>
      ) : null}
    </li>
  );
}

export function Journal({ kind }: { kind: JournalKind }) {
  const setup = SETUP[kind];
  const qc = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>({});
  const [title, setTitle] = useState('');
  const [writing, setWriting] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);

  const entries = useQuery({ queryKey: ['journal', kind], queryFn: () => api<JournalEntry[]>(`/journal?kind=${kind}`) });
  const save = useMutation({
    mutationFn: () => api<JournalEntry>('/journal', { body: { kind, title, fields: values } }),
    onSuccess: (entry) => {
      qc.setQueryData<JournalEntry[]>(['journal', kind], (old) => [entry, ...(old ?? [])]);
      void qc.invalidateQueries({ queryKey: ['work'] });
      setFresh(entry.id);
      setValues({});
      setTitle('');
      setWriting(false);
    },
  });
  const main = setup.fields.find((f) => f.required)?.id ?? '';
  const list = entries.data ?? [];

  return (
    <main className="pagina">
      <header className="cabeca">
        <Link to="/caminho" className="voltar">
          Voltar ao caminho
        </Link>
        <h1 className="titulo">{setup.title}</h1>
        <p className="quieto">{setup.lead}</p>
        <p className="pequeno">
          <Link to={setup.lesson}>Ler a lição sobre esta prática</Link>
        </p>
      </header>

      <DemoNotice />

      {kind === 'imaginacao' ? (
        <p className="nota">
          Trabalha com figuras interiores, nunca com pessoas reais. Se a imagem te assoberbar, abre os olhos, põe os pés no chão e escreve o que aconteceu. Quem
          já teve episódios de psicose ou de dissociação deve fazer esta prática só com acompanhamento clínico.
        </p>
      ) : null}

      {writing ? (
        <form
          className="pilha"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {setup.fields.map((f) => (
            <label className="campo" key={f.id}>
              <span>{f.label}</span>
              <textarea rows={f.rows} maxLength={6000} placeholder={f.hint} value={values[f.id] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))} />
            </label>
          ))}
          <label className="campo">
            <span>Título, se quiseres</span>
            <input type="text" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          {save.isError ? <Erro>{errorText(save.error)}</Erro> : null}
          <div className="linha-acoes">
            <button type="submit" className="botao" disabled={save.isPending || !(values[main] ?? '').trim()}>
              {save.isPending ? setup.working : setup.submit}
            </button>
            <button type="button" className="botao botao--texto" disabled={save.isPending} onClick={() => setWriting(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="botao" onClick={() => setWriting(true)}>
          {kind === 'sonho' ? 'Registar um sonho' : 'Começar uma sessão'}
        </button>
      )}

      <section className="bloco" aria-labelledby="registos">
        <h2 id="registos" className="subtitulo">
          {kind === 'sonho' ? 'Sonhos registados' : 'Sessões anteriores'}
        </h2>
        {entries.isError ? <Erro>{errorText(entries.error)}</Erro> : null}
        {entries.isSuccess && !list.length ? <p className="quieto">{setup.empty}</p> : null}
        <ul className="lista-linhas">
          {list.map((e) => (
            <Entry key={e.id} entry={e} labels={setup.fields} startOpen={e.id === fresh} />
          ))}
        </ul>
      </section>
    </main>
  );
}
