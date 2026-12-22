// One lesson of the path.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { type Block, LESSONS, fillTokens } from '../../shared/content/lessons';
import { quoteById } from '../../shared/content/quotes';
import type { LessonProgress } from '../../shared/types';
import { api, errorText } from '../api';
import { Diagram } from '../components/Diagram';
import { Erro, QuoteBlock } from '../components/bits';
import { useSession } from '../session';

function BlockView({ block, gender }: { block: Block; gender: string | null }) {
  const t = (text: string) => fillTokens(text, gender);
  switch (block.t) {
    case 'p':
      return <p>{t(block.text)}</p>;
    case 'h':
      return <h2 className="subtitulo">{t(block.text)}</h2>;
    case 'note':
      return <p className="nota">{t(block.text)}</p>;
    case 'quote': {
      const quote = quoteById(block.quoteId);
      return quote ? <QuoteBlock quote={quote} /> : null;
    }
    case 'diagram':
      return (
        <figure className="diagrama">
          <Diagram id={block.id} gender={gender} />
          <figcaption>{t(block.caption)}</figcaption>
        </figure>
      );
    case 'list': {
      const items = block.items.map((item) => (
        <li key={item.title}>
          <strong>{t(item.title)}</strong>
          <span>{t(item.text)}</span>
        </li>
      ));
      return block.ordered ? <ol className="passos">{items}</ol> : <ul className="pontos">{items}</ul>;
    }
    case 'table':
      return (
        <div className="tabela-rolo">
          <table className="tabela tabela--matriz">
            <thead>
              <tr>
                {block.columns.map((c, i) => (
                  <th key={i} scope="col">
                    {t(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row[0]}>
                  <th scope="row">{t(row[0])}</th>
                  <td>{t(row[1])}</td>
                  <td>{t(row[2])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'practice':
      return (
        <p>
          <Link className="botao botao--linha" to={block.to}>
            {block.label}
          </Link>
        </p>
      );
  }
}

export function Lesson() {
  const { id } = useParams();
  const { user } = useSession();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const index = LESSONS.findIndex((l) => l.id === id);
  const lesson = LESSONS[index];
  const next = LESSONS[index + 1];

  const progress = useQuery({ queryKey: ['lessons'], queryFn: () => api<LessonProgress>('/lessons/progress') });
  const finish = useMutation({
    mutationFn: () => api<LessonProgress>(`/lessons/${id}/done`, { method: 'POST' }),
    onSuccess: (data) => qc.setQueryData(['lessons'], data),
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  if (!lesson) return <Navigate to="/caminho" replace />;
  const done = progress.data?.completed.includes(lesson.id) ?? false;
  const question = fillTokens(lesson.work, user.gender);

  return (
    <main className="pagina licao-pagina">
      <header className="cabeca">
        <Link to="/caminho" className="voltar">
          Voltar ao caminho
        </Link>
        <p className="quieto pequeno">
          Lição {lesson.n} de {LESSONS.length}
        </p>
        <h1 className="titulo">{fillTokens(lesson.title, user.gender)}</h1>
      </header>

      <div className="leitura">
        {lesson.blocks.map((block, i) => (
          <BlockView key={i} block={block} gender={user.gender} />
        ))}
      </div>

      <section className="foco" aria-label="Para levares contigo">
        <p className="foco-rotulo">Para levares contigo</p>
        <p className="foco-frase">{question}</p>
        <button type="button" className="botao botao--linha botao--pequeno" onClick={() => navigate('/conversa', { state: { draft: `Sobre a pergunta "${question}"\n\n` } })}>
          Responder na conversa
        </button>
      </section>

      {finish.isError ? <Erro>{errorText(finish.error)}</Erro> : null}
      <div className="linha-acoes linha-acoes--fim">
        {done ? (
          <span className="quieto">Lição lida.</span>
        ) : (
          <button type="button" className="botao" disabled={finish.isPending} onClick={() => finish.mutate()}>
            Marcar como lida
          </button>
        )}
        {next ? (
          <Link className={done ? 'botao' : 'botao botao--texto'} to={`/caminho/licao/${next.id}`}>
            Lição seguinte: {fillTokens(next.title, user.gender)}
          </Link>
        ) : (
          <Link className={done ? 'botao' : 'botao botao--texto'} to="/caminho">
            Voltar ao caminho
          </Link>
        )}
      </div>
    </main>
  );
}
