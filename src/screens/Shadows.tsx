// "Sombras": the five in work, what is emerging, what has been integrated, and how
// each one has moved. A shadow is always work in progress, never a closed diagnosis.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { Shadow, ShadowsResponse } from '../../shared/types';
import { api, errorText } from '../api';
import { PsycheMap, STATUS_LABEL, ShadowMark } from '../components/PsycheMap';
import { Erro, PageHead, dayLabel } from '../components/bits';
import { ME_KEY, useSession } from '../session';
import { ShadowDetail } from './Profile';

type Target = 'ativa' | 'em_resolucao' | 'integrada';

const KEY = ['shadows'] as const;

const MOVES: Record<string, { to: Target; label: string; ask: string }[]> = {
  ativa: [
    { to: 'em_resolucao', label: 'Marcar em resolução', ask: 'O que mudou na forma como lidas com ela?' },
    { to: 'integrada', label: 'Marcar como integrada', ask: 'O que te faz dizer que já a integraste?' },
  ],
  em_resolucao: [
    { to: 'integrada', label: 'Marcar como integrada', ask: 'O que te faz dizer que já a integraste?' },
    { to: 'ativa', label: 'Voltou a estar ativa', ask: 'O que a acordou outra vez?' },
  ],
  integrada: [{ to: 'ativa', label: 'Reabrir o trabalho', ask: 'O que a trouxe de volta?' }],
};

function ShadowCard({ shadow, open, onToggle }: { shadow: Shadow; open: boolean; onToggle: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [move, setMove] = useState<{ to: Target; ask: string; label: string } | null>(null);
  const [note, setNote] = useState('');

  const change = useMutation({
    mutationFn: (body: { status: Target; note: string }) => api<ShadowsResponse>(`/shadows/${shadow.id}`, { method: 'PATCH', body }),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      setMove(null);
      setNote('');
      void qc.invalidateQueries({ queryKey: ['ritual'] });
    },
  });

  const notes = shadow.notes
    .split('\n')
    .map((n) => n.trim())
    .filter(Boolean);

  return (
    <li className={open ? 'sombra sombra--aberta' : 'sombra'}>
      <button type="button" className="sombra-cabeca" aria-expanded={open} onClick={onToggle}>
        <ShadowMark status={shadow.status} />
        <span className="sombra-nome">{shadow.name}</span>
        <span className="sombra-estado">{STATUS_LABEL[shadow.status]}</span>
      </button>
      <p className="sombra-frase">{shadow.description}</p>

      {open ? (
        <div className="pilha">
          <ShadowDetail shadow={shadow} />
          {notes.length ? (
            <div>
              <p className="rotulo">O que se foi vendo</p>
              <ul className="notas">
                {notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {move ? (
            <form
              className="pilha-curta"
              onSubmit={(e) => {
                e.preventDefault();
                change.mutate({ status: move.to, note });
              }}
            >
              <label className="campo">
                <span>{move.ask} Uma frase chega, e podes deixar em branco.</span>
                <textarea rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <div className="linha-acoes">
                <button type="submit" className="botao botao--pequeno" disabled={change.isPending}>
                  {move.label}
                </button>
                <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setMove(null)}>
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <div className="linha-acoes">
              {(MOVES[shadow.status] ?? []).map((m) => (
                <button key={m.to} type="button" className="botao botao--linha botao--pequeno" onClick={() => setMove(m)}>
                  {m.label}
                </button>
              ))}
              {shadow.status !== 'integrada' ? (
                <button
                  type="button"
                  className="botao botao--texto botao--pequeno"
                  onClick={() => navigate('/conversa', { state: { draft: `Quero trabalhar a sombra "${shadow.name}". ` } })}
                >
                  Levar para a conversa
                </button>
              ) : null}
            </div>
          )}
          {change.isError ? <Erro>{errorText(change.error)}</Erro> : null}
        </div>
      ) : null}
    </li>
  );
}

function Candidate({ shadow, full }: { shadow: Shadow; full: boolean }) {
  const qc = useQueryClient();
  const decide = useMutation({
    mutationFn: (what: 'accept' | 'dismiss') => api<ShadowsResponse>(`/shadows/${shadow.id}/${what}`, { method: 'POST' }),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      void qc.invalidateQueries({ queryKey: ['ritual'] });
    },
  });
  return (
    <li className="sombra sombra--candidata">
      <p className="sombra-cabeca sombra-cabeca--fixa">
        <ShadowMark status="candidata" />
        <span className="sombra-nome">{shadow.name}</span>
        <span className="sombra-estado">A emergir</span>
      </p>
      <p className="sombra-frase">{shadow.description}</p>
      <ShadowDetail shadow={shadow} />
      {full ? <p className="quieto pequeno">Para a acolheres, marca primeiro uma das cinco como integrada.</p> : null}
      <div className="linha-acoes">
        <button type="button" className="botao botao--pequeno" disabled={decide.isPending || full} onClick={() => decide.mutate('accept')}>
          Reconheço-a: entra no trabalho
        </button>
        <button type="button" className="botao botao--texto botao--pequeno" disabled={decide.isPending} onClick={() => decide.mutate('dismiss')}>
          Não me reconheço nisto
        </button>
      </div>
      {decide.isError ? <Erro>{errorText(decide.error)}</Erro> : null}
    </li>
  );
}

/** Shown while the five shadows are only an example, with the way out of it. */
function ExampleProfile() {
  const { capabilities } = useSession();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const redo = useMutation({
    mutationFn: () => api<{ ok: boolean }>('/mapping/redo', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mapping'] });
      void qc.invalidateQueries({ queryKey: ME_KEY });
    },
  });
  if (capabilities.ai !== 'claude') {
    return (
      <p className="aviso">
        Estas sombras são um exemplo, escolhido por palavras-chave das tuas respostas. Quando a inteligência artificial estiver ligada, podes refazer aqui o
        mapeamento para teres um perfil a sério.
      </p>
    );
  }
  return (
    <div className="aviso pilha-curta">
      <p>Estas sombras são um exemplo, feito antes de a inteligência artificial estar ligada. Agora já podes ter um perfil a sério.</p>
      {confirm ? (
        <>
          <p>Voltas às vinte perguntas e as sombras de exemplo são substituídas pelas novas. As conversas ficam.</p>
          <div className="linha-acoes">
            <button type="button" className="botao botao--pequeno" disabled={redo.isPending} onClick={() => redo.mutate()}>
              Refazer o mapeamento
            </button>
            <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setConfirm(false)}>
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <div className="linha-acoes">
          <button type="button" className="botao botao--linha botao--pequeno" onClick={() => setConfirm(true)}>
            Refazer o mapeamento
          </button>
        </div>
      )}
      {redo.isError ? <Erro>{errorText(redo.error)}</Erro> : null}
    </div>
  );
}

export function Shadows() {
  const [openId, setOpenId] = useState<string | null>(null);
  const shadows = useQuery({ queryKey: KEY, queryFn: () => api<ShadowsResponse>('/shadows') });
  const data = shadows.data;
  const toggle = (id: string) => setOpenId((current) => (current === id ? null : id));

  if (shadows.isPending) {
    return (
      <main className="pagina" aria-busy="true">
        <PageHead title="Sombras" />
        <div className="marca-pulso" aria-hidden="true" />
      </main>
    );
  }
  if (shadows.isError || !data) {
    return (
      <main className="pagina">
        <PageHead title="Sombras" />
        <Erro>{errorText(shadows.error)}</Erro>
        <button type="button" className="botao botao--linha" onClick={() => void shadows.refetch()}>
          Tentar de novo
        </button>
      </main>
    );
  }

  const names = new Map([...data.current, ...data.integrated, ...data.candidates].map((s) => [s.id, s.name]));
  const places = 5 - data.current.length;

  return (
    <main className="pagina">
      <PageHead title="Sombras" lead="As que estão em trabalho ficam nas órbitas de fora. Quanto mais as integras, mais perto do centro ficam." />

      {data.mode === 'demo' ? <ExampleProfile /> : null}

      <div className="mapa-moldura">
        <PsycheMap current={data.current} integrated={data.integrated} candidates={data.candidates} selectedId={openId} onSelect={toggle} />
      </div>
      <ul className="legenda" aria-label="Legenda">
        <li>
          <ShadowMark status="ativa" /> Ativa
        </li>
        <li>
          <ShadowMark status="em_resolucao" /> Em resolução
        </li>
        <li>
          <ShadowMark status="integrada" /> Integrada
        </li>
      </ul>

      {data.candidates.length ? (
        <section className="bloco" aria-labelledby="a-emergir">
          <h2 id="a-emergir" className="subtitulo">
            A emergir
          </h2>
          <p className="quieto">Apareceu nas tuas conversas. É uma hipótese: só entra no trabalho se te reconheceres nela.</p>
          <ul className="sombras-lista">
            {data.candidates.map((s) => (
              <Candidate key={s.id} shadow={s} full={places <= 0} />
            ))}
          </ul>
        </section>
      ) : null}

      <section className="bloco" aria-labelledby="em-trabalho">
        <h2 id="em-trabalho" className="subtitulo">
          Em trabalho
        </h2>
        {data.current.length ? (
          <ul className="sombras-lista">
            {data.current.map((s) => (
              <ShadowCard key={s.id} shadow={s} open={openId === s.id} onToggle={() => toggle(s.id)} />
            ))}
          </ul>
        ) : (
          <p className="quieto">Nenhuma em trabalho neste momento.</p>
        )}
        {places > 0 && !data.candidates.length ? (
          <p className="quieto pequeno">
            {places === 1 ? 'Há um lugar livre.' : `Há ${places} lugares livres.`} Quando uma sombra nova emergir das tuas conversas, aparece aqui para decidires
            se a reconheces.
          </p>
        ) : null}
      </section>

      {data.integrated.length ? (
        <section className="bloco" aria-labelledby="integradas">
          <h2 id="integradas" className="subtitulo">
            Integradas
          </h2>
          <p className="quieto">Integrar não é fazer desaparecer. É ela deixar de te apanhar de surpresa. Se voltar, reabre o trabalho.</p>
          <ul className="sombras-lista">
            {data.integrated.map((s) => (
              <ShadowCard key={s.id} shadow={s} open={openId === s.id} onToggle={() => toggle(s.id)} />
            ))}
          </ul>
        </section>
      ) : null}

      {data.events.length ? (
        <section className="bloco" aria-labelledby="percurso">
          <h2 id="percurso" className="subtitulo">
            Percurso
          </h2>
          <ol className="percurso">
            {data.events.slice(0, 30).map((e) => (
              <li key={e.id}>
                <span className="percurso-data">{dayLabel(e.createdAt)}</span>
                <span>
                  <strong>{names.get(e.shadowId) ?? 'Sombra'}</strong>
                  {e.text}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </main>
  );
}
