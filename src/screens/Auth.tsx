// Create an account or sign in. The account is for adults, and nothing is created
// before the person has seen, in plain words, what happens to what they write.
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import type { MeResponse } from '../../shared/types';
import { api, errorText } from '../api';
import { Erro } from '../components/bits';
import { useSetMe } from '../session';

const HAS_ACCOUNT = 'jung.conta';

export function Auth() {
  const [mode, setMode] = useState<'criar' | 'entrar'>(localStorage.getItem(HAS_ACCOUNT) ? 'entrar' : 'criar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const setMe = useSetMe();

  const submit = useMutation({
    mutationFn: () =>
      mode === 'criar'
        ? api<MeResponse>('/auth/signup', { body: { email, password, adult, consent, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } })
        : api<MeResponse>('/auth/login', { body: { email, password } }),
    onSuccess: (me) => {
      localStorage.setItem(HAS_ACCOUNT, '1');
      setMe(me);
    },
  });

  const creating = mode === 'criar';

  return (
    <main className="pagina pagina--estreita">
      <header className="cabeca">
        <p className="marca">Jung</p>
        <h1 className="titulo">{creating ? 'Cria a tua conta' : 'Entra na tua conta'}</h1>
        <p className="quieto">
          {creating ? 'É aqui que ficam guardadas as tuas sombras e o teu percurso.' : 'As tuas sombras e o teu percurso estão onde os deixaste.'}
        </p>
      </header>

      <form
        className="pilha"
        onSubmit={(e) => {
          e.preventDefault();
          submit.mutate();
        }}
      >
        <label className="campo">
          <span>Email</span>
          <input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="campo">
          <span>Palavra-passe{creating ? ' (pelo menos 8 caracteres)' : ''}</span>
          <input
            type="password"
            autoComplete={creating ? 'new-password' : 'current-password'}
            required
            minLength={creating ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {creating ? (
          <>
            <label className="marcar">
              <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
              <span>Tenho 18 anos ou mais.</span>
            </label>
            <label className="marcar">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Li e aceito a forma como os meus dados são usados.</span>
            </label>
            <details className="detalhe">
              <summary>Como os teus dados são usados</summary>
              <div className="pilha-curta">
                <p>
                  A Jung guarda o que lhe dás: as respostas às vinte perguntas, as conversas, as capturas e notas de voz que enviares, os dados de nascimento e,
                  se quiseres, uma fotografia. Só tu os vês.
                </p>
                <p>
                  Para te responder, os teus textos e capturas são enviados a um serviço de inteligência artificial (Claude, da Anthropic). A voz, a transcrição
                  das notas de voz e as imagens por IA, quando estão ligadas, usam a OpenAI. A tua fotografia só é usada na imagem do dia se o ativares.
                </p>
                <p>
                  A Jung não é terapia nem aconselhamento médico e não substitui um profissional de saúde. Podes exportar tudo ou apagar a conta em qualquer
                  altura, em Eu, Privacidade.
                </p>
              </div>
            </details>
          </>
        ) : null}

        {submit.isError ? <Erro>{errorText(submit.error)}</Erro> : null}

        <button type="submit" className="botao" disabled={submit.isPending || (creating && (!adult || !consent))}>
          {submit.isPending ? 'Um momento' : creating ? 'Criar conta' : 'Entrar'}
        </button>
      </form>

      <p className="quieto centro">
        {creating ? 'Já tens conta?' : 'Ainda não tens conta?'}{' '}
        <button
          type="button"
          className="botao botao--texto"
          onClick={() => {
            submit.reset();
            setMode(creating ? 'entrar' : 'criar');
          }}
        >
          {creating ? 'Entrar' : 'Criar conta'}
        </button>
      </p>
      <p className="quieto centro pequeno">
        <Link to="/bem-vindo">Rever a introdução</Link>
      </p>
    </main>
  );
}
