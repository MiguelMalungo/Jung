// The end of the mapping: the written profile. Five named shadows, one sentence each.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { MeResponse, Shadow, ShadowsResponse } from '../../shared/types';
import { ApiFailure, api, errorText } from '../api';
import { PsycheMap, ShadowMark } from '../components/PsycheMap';
import { Erro } from '../components/bits';
import { ME_KEY, firstName, useSession, useSetMe } from '../session';

const STEPS = ['A ler as tuas vinte respostas.', 'À procura do que se repete.', 'A separar o que é teu do que puseste nos outros.', 'A dar nome a cinco sombras.'];

export function ShadowDetail({ shadow }: { shadow: Shadow }) {
  const rows: [string, string][] = [
    ['Onde se viu', shadow.evidence],
    ['O que a acorda', shadow.trigger],
    ['Em quem a pões', shadow.projection],
    ['O que guarda de valor', shadow.gold],
  ];
  return (
    <dl className="sombra-detalhe">
      {rows
        .filter(([, text]) => text)
        .map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
    </dl>
  );
}

function Building() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const started = useRef(false);

  const build = useMutation({
    mutationFn: () => api<ShadowsResponse>('/mapping/profile', { method: 'POST' }),
    onSuccess: (data) => {
      qc.setQueryData(['shadows'], data);
      void qc.invalidateQueries({ queryKey: ME_KEY });
    },
  });
  const restart = useMutation({
    mutationFn: () => api<{ ok: boolean }>('/mapping/restart', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mapping'] });
      navigate('/perguntas', { replace: true });
    },
  });

  const { mutate } = build;
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    mutate();
  }, [mutate]);

  useEffect(() => {
    if (!build.isPending) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 6000);
    return () => clearInterval(t);
  }, [build.isPending]);

  if (build.isError) {
    const few = build.error instanceof ApiFailure && build.error.code === 'poucas_respostas';
    const missing = build.error instanceof ApiFailure && build.error.code === 'passo';
    return (
      <main className="ecra-inteiro">
        <Erro>{errorText(build.error)}</Erro>
        {few ? (
          <button type="button" className="botao" disabled={restart.isPending} onClick={() => restart.mutate()}>
            Recomeçar as perguntas
          </button>
        ) : missing ? (
          <button type="button" className="botao" onClick={() => navigate('/perguntas', { replace: true })}>
            Voltar às perguntas
          </button>
        ) : (
          <button type="button" className="botao" onClick={() => build.mutate()}>
            Tentar de novo
          </button>
        )}
        {restart.isError ? <Erro>{errorText(restart.error)}</Erro> : null}
      </main>
    );
  }

  return (
    <main className="ecra-inteiro" aria-busy="true">
      <div className="mapa-moldura">
        <PsycheMap current={[]} working label="A construir o teu perfil" />
      </div>
      <p className="texto-jung centro" aria-live="polite">
        {STEPS[step]}
      </p>
      <p className="quieto centro pequeno">Pode demorar um minuto. Não feches esta página.</p>
    </main>
  );
}

function Reveal() {
  const { user } = useSession();
  const setMe = useSetMe();
  const [open, setOpen] = useState<string | null>(null);
  const shadows = useQuery({ queryKey: ['shadows'], queryFn: () => api<ShadowsResponse>('/shadows') });
  const start = useMutation({ mutationFn: () => api<MeResponse>('/me/ready', { method: 'POST' }), onSuccess: setMe });

  if (shadows.isPending) {
    return (
      <main className="ecra-inteiro" aria-busy="true">
        <div className="marca-pulso" aria-hidden="true" />
      </main>
    );
  }
  if (shadows.isError || !shadows.data) {
    return (
      <main className="ecra-inteiro">
        <Erro>{errorText(shadows.error)}</Erro>
        <button type="button" className="botao botao--linha" onClick={() => void shadows.refetch()}>
          Tentar de novo
        </button>
      </main>
    );
  }
  const data = shadows.data;

  return (
    <main className="pagina pagina--estreita revelar">
      <header className="cabeca centro">
        <h1 className="titulo">{firstName(user.name)}, as tuas cinco sombras</h1>
        <p className="quieto">São hipóteses de trabalho, tiradas do que escreveste. Não são um diagnóstico e vão mudar contigo.</p>
      </header>

      {data.mode === 'demo' ? (
        <p className="aviso">
          Este perfil é um exemplo. A inteligência artificial ainda não está ligada, por isso as sombras foram escolhidas por palavras-chave das tuas respostas e
          não por uma leitura delas.
        </p>
      ) : null}

      <div className="mapa-moldura">
        <PsycheMap current={data.current} selectedId={open} onSelect={(id) => setOpen(id === open ? null : id)} />
      </div>

      {/* In demonstration mode the notice above already says what the portrait would only repeat. */}
      {data.portrait && data.mode !== 'demo' ? <p className="texto-jung">{data.portrait}</p> : null}

      <ol className="sombras-lista">
        {data.current.map((s) => (
          <li key={s.id} className={open === s.id ? 'sombra sombra--aberta' : 'sombra'}>
            <button type="button" className="sombra-cabeca" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
              <ShadowMark status={s.status} />
              <span className="sombra-nome">{s.name}</span>
            </button>
            <p className="sombra-frase">{s.description}</p>
            {open === s.id ? <ShadowDetail shadow={s} /> : null}
          </li>
        ))}
      </ol>

      <p className="quieto">
        A partir de agora, todas as manhãs a Jung relê estas cinco à luz de uma citação de Carl Jung. Podes marcar cada uma como em resolução ou integrada quando
        sentires que mudou.
      </p>
      {start.isError ? <Erro>{errorText(start.error)}</Erro> : null}
      <button type="button" className="botao" disabled={start.isPending} onClick={() => start.mutate()}>
        Começar o trabalho
      </button>
    </main>
  );
}

export function Profile() {
  const { user } = useSession();
  return user.stage === 'mapeamento' ? <Building /> : <Reveal />;
}
