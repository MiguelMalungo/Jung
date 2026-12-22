// First step after creating the account: a name, and the two things that decide how
// Jung talks about the inner image of the Other (anima or animus).
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import type { AttractedTo, Gender, MeResponse } from '../../shared/types';
import { api, errorText } from '../api';
import { Erro } from '../components/bits';
import { becomeExample } from '../example';
import { useSession, useSetMe } from '../session';

export const GENDERS: { value: Gender; label: string }[] = [
  { value: 'homem', label: 'Homem' },
  { value: 'mulher', label: 'Mulher' },
];

export const ATTRACTIONS: { value: AttractedTo; label: string }[] = [
  { value: 'mulheres', label: 'Mulheres' },
  { value: 'homens', label: 'Homens' },
  { value: 'todos', label: 'Homens e mulheres' },
  { value: 'nd', label: 'Prefiro não dizer' },
];

export function Choice<T extends string>({ legend, options, value, onChange }: { legend: string; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <fieldset className="escolha">
      <legend>{legend}</legend>
      <div className="escolha-opcoes">
        {options.map((o) => (
          <label key={o.value} className={value === o.value ? 'opcao opcao--escolhida' : 'opcao'}>
            <input type="radio" name={legend} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Identity() {
  const { user, capabilities } = useSession();
  const setMe = useSetMe();
  // Someone further along only comes back here when their earlier answer is no longer one of the options.
  const starting = user.stage === 'identidade';
  const [name, setName] = useState(user.name);
  const [gender, setGender] = useState<Gender | null>(user.gender);
  const [attractedTo, setAttractedTo] = useState<AttractedTo | null>(user.attractedTo);

  const save = useMutation({
    mutationFn: () => api<MeResponse>('/me', { method: 'PATCH', body: { name, gender, attractedTo, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } }),
    onSuccess: setMe,
  });
  // Where nothing is paid for and nobody signs in, the app can be seen with an example person.
  const [answered, setAnswered] = useState(0);
  const example = useMutation({
    mutationFn: () => becomeExample({ name, gender, attractedTo }, (n) => setAnswered(n)),
    onSuccess: setMe,
  });
  const canTryExample = starting && capabilities.noLogin && capabilities.ai === 'demo';

  return (
    <main className="pagina pagina--estreita">
      <header className="cabeca">
        {starting ? (
          <>
            <p className="passo">Passo 1 de 3</p>
            <h1 className="titulo">Primeiro, tu</h1>
            <p className="quieto">
              Três coisas, para a Jung falar contigo da forma certa. As duas últimas servem só para adaptar o que Carl Jung chamou anima e animus: a tua imagem
              interior do Outro.
            </p>
          </>
        ) : (
          <>
            <h1 className="titulo">Falta uma resposta</h1>
            <p className="quieto">
              A Jung precisa de saber se és homem ou mulher, para te falar da anima ou do animus. Responde e continuas onde estavas: tudo o que fizeste está
              guardado.
            </p>
          </>
        )}
        {starting && capabilities.noLogin ? (
          <p className="quieto pequeno">
            {capabilities.inBrowser
              ? 'Aqui entra-se sem conta. A app é para maiores de 18 anos, e o que escreveres fica guardado só neste navegador, neste dispositivo: não é enviado para lado nenhum.'
              : 'Neste computador entra-se sem conta. A app é para maiores de 18 anos, e o que escreveres fica guardado neste computador.'}
          </p>
        ) : null}
      </header>
      <form
        className="pilha"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <label className="campo">
          <span>Como queres que te trate?</span>
          <input type="text" autoComplete="given-name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <Choice legend="És homem ou mulher?" options={GENDERS} value={gender} onChange={setGender} />
        <Choice legend="Por quem sentes atração?" options={ATTRACTIONS} value={attractedTo} onChange={setAttractedTo} />
        {save.isError ? <Erro>{errorText(save.error)}</Erro> : null}
        <button type="submit" className="botao" disabled={save.isPending || example.isPending || !name.trim() || !gender || !attractedTo}>
          Continuar
        </button>
      </form>
      {canTryExample ? (
        <section className="exemplo">
          <p className="quieto">
            Só queres ver como é? Entra com uma pessoa de exemplo: a app responde por ti às vinte perguntas e mostra-te tudo o resto. Quando quiseres começar a
            sério, apagas tudo em Eu.
          </p>
          <button type="button" className="botao botao--linha" disabled={example.isPending || save.isPending} onClick={() => example.mutate()}>
            Entrar com uma pessoa de exemplo
          </button>
          {example.isPending ? (
            <p className="quieto pequeno" aria-live="polite">
              A responder às perguntas de exemplo: {answered} de 20.
            </p>
          ) : null}
          {example.isError ? <Erro>{errorText(example.error)}</Erro> : null}
        </section>
      ) : null}
      {starting ? (
        <p className="quieto centro pequeno">
          <Link to="/bem-vindo">Rever a introdução</Link>
        </p>
      ) : null}
    </main>
  );
}
