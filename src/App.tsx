// Routing. A person moves through the first-run steps in order (identity, birth data,
// the twenty questions, the profile) and only then reaches the five tabs.
import { useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import type { MeResponse } from '../shared/types';
import { ApiFailure } from './api';
import { Shell } from './components/Shell';
import { Auth } from './screens/Auth';
import { Birth } from './screens/Birth';
import { Chart } from './screens/Chart';
import { Chat } from './screens/Chat';
import { Couple } from './screens/Couple';
import { History } from './screens/History';
import { Identity } from './screens/Identity';
import { Intro } from './screens/Intro';
import { Journal } from './screens/Journal';
import { Lesson } from './screens/Lesson';
import { Me } from './screens/Me';
import { Path } from './screens/Path';
import { Profile } from './screens/Profile';
import { Questions } from './screens/Questions';
import { Shadows } from './screens/Shadows';
import { Today } from './screens/Today';
import { INTRO_SEEN, SessionProvider, useMeQuery } from './session';
import { inBrowser } from './transport';

function Splash({ message }: { message?: string }) {
  return (
    <main className="ecra-inteiro" aria-busy={!message}>
      <div className="marca-pulso" aria-hidden="true" />
      {message ? <p className="quieto centro">{message}</p> : null}
    </main>
  );
}

function Signed({ session }: { session: MeResponse }) {
  const { stage, gender } = session.user;
  // Asked before anything else, and asked again of someone whose earlier answer is no longer one of the options.
  if (stage === 'identidade' || !gender) {
    return (
      <Routes>
        <Route path="/identidade" element={<Identity />} />
        <Route path="*" element={<Navigate to="/identidade" replace />} />
      </Routes>
    );
  }
  if (stage === 'nascimento') {
    return (
      <Routes>
        <Route path="/nascimento" element={<Birth mode="inicio" />} />
        <Route path="*" element={<Navigate to="/nascimento" replace />} />
      </Routes>
    );
  }
  if (stage === 'mapeamento' || stage === 'perfil') {
    return (
      <Routes>
        {stage === 'mapeamento' ? <Route path="/perguntas" element={<Questions />} /> : null}
        <Route path="/perfil" element={<Profile />} />
        <Route path="*" element={<Navigate to={stage === 'mapeamento' ? '/perguntas' : '/perfil'} replace />} />
      </Routes>
    );
  }
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/" element={<Today />} />
        <Route path="/hoje/anteriores" element={<History />} />
        <Route path="/conversa" element={<Chat />} />
        <Route path="/sombras" element={<Shadows />} />
        <Route path="/caminho" element={<Path />} />
        <Route path="/caminho/licao/:id" element={<Lesson />} />
        <Route path="/caminho/sonhos" element={<Journal kind="sonho" />} />
        <Route path="/caminho/imaginacao" element={<Journal kind="imaginacao" />} />
        <Route path="/caminho/mapa" element={<Chart />} />
        <Route path="/caminho/mapa/editar" element={<Birth mode="editar" />} />
        <Route path="/eu" element={<Me />} />
        <Route path="/eu/casal" element={<Couple />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  const me = useMeQuery();
  // "Has seen the opening sequence" is read again on every navigation, because it changes while the app is open.
  useLocation();
  // Whether it was watched or skipped since the app was opened, this time.
  const [introPassed, setIntroPassed] = useState(false);

  const seenIntro = localStorage.getItem(INTRO_SEEN) === '1';
  // Where the app runs by itself in the browser there is no account to wait for, so a first
  // visit opens on the introduction at once, while the rest of the app gets ready behind it.
  const introMeanwhile = inBrowser && me.isPending && !seenIntro;

  if (me.isPending && !introMeanwhile) return <Splash />;
  const signedOut = me.isError && me.error instanceof ApiFailure && me.error.status === 401;
  if (me.isError && !signedOut) {
    return (
      <main className="ecra-inteiro">
        <p className="texto-jung centro">
          {me.error instanceof ApiFailure && (me.error.code === 'arranque' || me.error.code === 'aberta') ? me.error.message : 'Não foi possível ligar ao servidor.'}
        </p>
        <button className="botao botao--linha" onClick={() => void me.refetch()}>
          Tentar de novo
        </button>
      </main>
    );
  }
  const session = signedOut ? null : (me.data ?? null);
  // Where there is no account screen, whoever has not started yet begins with the opening sequence, every
  // time they open the app: skipping it once must not leave them with a bare form from then on.
  const startAtIntro = !!session && session.capabilities.noLogin && session.user.stage === 'identidade' && !introPassed;

  return (
    <Routes>
      <Route path="/bem-vindo" element={<Intro signedIn={!!session || introMeanwhile} onPassed={() => setIntroPassed(true)} />} />
      <Route path="/entrar" element={session || introMeanwhile ? <Navigate to="/" replace /> : <Auth />} />
      <Route
        path="*"
        element={
          introMeanwhile ? (
            <Navigate to="/bem-vindo" replace />
          ) : session ? (
            startAtIntro ? (
              <Navigate to="/bem-vindo" replace />
            ) : (
              <SessionProvider value={session}>
                <Signed session={session} />
              </SessionProvider>
            )
          ) : (
            <Navigate to={seenIntro ? '/entrar' : '/bem-vindo'} replace />
          )
        }
      />
    </Routes>
  );
}
