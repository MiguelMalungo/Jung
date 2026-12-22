// "Caminho": the ten lessons of the Architecture of Attraction, the two practices
// (dream journal and active imagination) and the birth chart.
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { LESSONS, fillTokens } from '../../shared/content/lessons';
import type { LessonProgress } from '../../shared/types';
import { api } from '../api';
import { PageHead } from '../components/bits';
import { useSession } from '../session';

export function Path() {
  const { user } = useSession();
  const progress = useQuery({ queryKey: ['lessons'], queryFn: () => api<LessonProgress>('/lessons/progress') });
  const done = new Set(progress.data?.completed ?? []);
  const next = LESSONS.find((l) => !done.has(l.id));

  return (
    <main className="pagina">
      <PageHead
        title="Caminho"
        lead="A arquitetura da atração, em dez lições curtas. Serve para veres o que a tua atração diz sobre ti. Não serve para a provocar em ninguém."
      />

      <section className="bloco" aria-labelledby="licoes">
        <h2 id="licoes" className="subtitulo">
          Lições
        </h2>
        <ol className="licoes">
          {LESSONS.map((l) => (
            <li key={l.id} className={done.has(l.id) ? 'licao licao--feita' : next?.id === l.id ? 'licao licao--seguinte' : 'licao'}>
              <Link to={`/caminho/licao/${l.id}`}>
                <span className="licao-numero" aria-hidden="true">
                  {l.n}
                </span>
                <span className="licao-corpo">
                  <span className="licao-titulo">{l.title}</span>
                  <span className="quieto pequeno">{fillTokens(l.summary, user.gender)}</span>
                </span>
                <span className="licao-estado quieto pequeno">{done.has(l.id) ? 'Lida' : `${l.minutes} min`}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="bloco" aria-labelledby="praticas">
        <h2 id="praticas" className="subtitulo">
          Práticas
        </h2>
        <ul className="lista-linhas">
          <li>
            <Link className="linha-botao" to="/caminho/sonhos">
              <span className="linha-titulo">Diário de sonhos</span>
              <span className="quieto pequeno">Regista um sonho em quatro passos. A Jung pergunta antes de arriscar uma leitura.</span>
            </Link>
          </li>
          <li>
            <Link className="linha-botao" to="/caminho/imaginacao">
              <span className="linha-titulo">Imaginação ativa</span>
              <span className="quieto pequeno">Um diálogo escrito com uma figura interior, fechado com um gesto cá fora.</span>
            </Link>
          </li>
          <li>
            <Link className="linha-botao" to="/caminho/mapa">
              <span className="linha-titulo">O teu mapa astral</span>
              <span className="quieto pequeno">A roda do teu nascimento e o tom do dia de hoje.</span>
            </Link>
          </li>
        </ul>
      </section>
    </main>
  );
}
