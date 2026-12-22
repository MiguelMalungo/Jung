// The opening sequence: eight short animated scenes, about 80 seconds.
// Plato's myth of the halves, Jung's reading of it, and what the app is for.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { INTRO_SCENES } from '../../shared/content/intro';
import { quoteById } from '../../shared/content/quotes';
import { IntroArt } from '../components/IntroArt';
import { Unbroken, usePageInFront, useReducedMotion } from '../components/bits';
import { INTRO_SEEN } from '../session';

export function Intro({ signedIn, onPassed }: { signedIn: boolean; onPassed: () => void }) {
  const [i, setI] = useState(0);
  const reduced = useReducedMotion();
  const inFront = usePageInFront();
  const navigate = useNavigate();
  const scene = INTRO_SCENES[i];
  const last = i === INTRO_SCENES.length - 1;
  const quote = quoteById(scene.quoteId);

  const finish = () => {
    localStorage.setItem(INTRO_SEEN, '1');
    onPassed();
    navigate(signedIn ? '/' : '/entrar', { replace: true });
  };

  // Scenes follow one another by themselves, except for people who asked for less motion. With nobody
  // looking they wait, and the scene starts again when the person is back.
  const showing = `${scene.id}-${inFront}`;
  useEffect(() => {
    if (reduced || last || !inFront) return;
    const t = setTimeout(() => setI((x) => Math.min(x + 1, INTRO_SCENES.length - 1)), scene.seconds * 1000);
    return () => clearTimeout(t);
  }, [i, reduced, last, inFront, scene.seconds]);

  return (
    <main className="intro">
      <div className="intro-topo">
        <ol className="intro-passos" aria-label={`Cena ${i + 1} de ${INTRO_SCENES.length}`}>
          {INTRO_SCENES.map((s, n) => (
            <li key={s.id} className={n < i ? 'feito' : n === i ? 'atual' : ''}>
              <span key={n === i ? showing : undefined} style={n === i && !reduced && !last ? { animationDuration: `${s.seconds}s` } : undefined} />
            </li>
          ))}
        </ol>
        {!last ? (
          <button type="button" className="botao botao--texto botao--pequeno" onClick={finish}>
            Saltar
          </button>
        ) : null}
      </div>

      <div className="intro-arte">
        <IntroArt key={showing} id={scene.id} />
      </div>

      <div className="intro-texto" key={showing} aria-live="polite">
        {quote ? (
          <figure className="citacao citacao--grande">
            <blockquote>
              <Unbroken text={quote.text} />
            </blockquote>
            <figcaption>
              {quote.author}, {quote.source} (tradução nossa)
            </figcaption>
          </figure>
        ) : (
          <h1 className="titulo">{scene.title}</h1>
        )}
        <p className="texto-jung">{scene.text}</p>
      </div>

      <div className="intro-base">
        <button type="button" className="botao botao--texto" onClick={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0}>
          Anterior
        </button>
        {last ? (
          <button type="button" className="botao" onClick={finish}>
            Começar
          </button>
        ) : (
          <button type="button" className="botao botao--linha" onClick={() => setI((x) => x + 1)}>
            Seguinte
          </button>
        )}
      </div>
    </main>
  );
}
