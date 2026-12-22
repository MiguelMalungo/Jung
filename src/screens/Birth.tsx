// Birth date, time and place, from which the chart and the ascendant are calculated.
// The sun sign is never asked for: it follows from the date.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BODY_NAMES_PT, SIGN_NAMES_PT, formatPosition } from '../../shared/astro/labels';
import type { Chart } from '../../shared/astro/types';
import type { BirthResponse, CityHit } from '../../shared/types';
import { api, errorText } from '../api';
import { AstroWheel } from '../components/AstroWheel';
import { Erro, useDebounced } from '../components/bits';
import { ME_KEY } from '../session';

/** The wheel, the three positions people ask for first, and the full list. */
export function ChartView({ chart }: { chart: Chart }) {
  return (
    <div className="pilha">
      <AstroWheel chart={chart} />
      <dl className="tres-grandes">
        <div>
          <dt>Sol</dt>
          <dd>{SIGN_NAMES_PT[chart.sunSign]}</dd>
        </div>
        <div>
          <dt>Lua</dt>
          <dd>
            {SIGN_NAMES_PT[chart.moonSign]}
            {chart.moonSignUncertain ? ' (incerto)' : ''}
          </dd>
        </div>
        <div>
          <dt>Ascendente</dt>
          <dd>{chart.ascSign !== null ? SIGN_NAMES_PT[chart.ascSign] : 'Precisa da hora'}</dd>
        </div>
      </dl>
      {chart.moonSignUncertain ? (
        <p className="quieto pequeno">Sem a hora de nascimento, a Lua fica incerta: nesse dia mudou de signo.</p>
      ) : null}
      <details className="detalhe">
        <summary>Todas as posições</summary>
        <table className="tabela">
          <tbody>
            {chart.bodies.map((b) => (
              <tr key={b.id}>
                <th scope="row">{BODY_NAMES_PT[b.id]}</th>
                <td>
                  {formatPosition(b.lon)}
                  {/* The lunar node always moves backwards, so saying it adds nothing. */}
                  {b.retrograde && b.id !== 'node' ? ', retrógrado' : ''}
                </td>
                <td>{b.house ? `Casa ${b.house}` : ''}</td>
              </tr>
            ))}
            {chart.asc !== null ? (
              <tr>
                <th scope="row">Ascendente</th>
                <td>{formatPosition(chart.asc)}</td>
                <td />
              </tr>
            ) : null}
            {chart.mc !== null ? (
              <tr>
                <th scope="row">Meio do Céu</th>
                <td>{formatPosition(chart.mc)}</td>
                <td />
              </tr>
            ) : null}
          </tbody>
        </table>
        {chart.houseSystem ? (
          <p className="quieto pequeno">Casas: {chart.houseSystem === 'placidus' ? 'sistema de Placidus' : 'signos inteiros (latitude muito alta para Placidus)'}.</p>
        ) : null}
      </details>
      <p className="quieto pequeno">O mapa é uma linguagem simbólica. Aqui serve para dar tom aos teus dias, nunca para prever nem para decidir por ti.</p>
    </div>
  );
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function Birth({ mode }: { mode: 'inicio' | 'editar' }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const existing = useQuery({ queryKey: ['birth'], queryFn: () => api<BirthResponse>('/birth') });

  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [unknownTime, setUnknownTime] = useState(false);
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState<{ label: string; lat: number; lon: number } | null>(null);
  const [result, setResult] = useState<Chart | null>(null);

  // Fill the form with what was saved before, once.
  const saved = existing.data?.birth;
  useEffect(() => {
    if (!saved) return;
    setDate(`${saved.year}-${pad(saved.month)}-${pad(saved.day)}`);
    if (saved.hour !== null && saved.minute !== null) setTime(`${pad(saved.hour)}:${pad(saved.minute)}`);
    else setUnknownTime(true);
    setPlace({ label: saved.placeLabel, lat: saved.lat, lon: saved.lon });
    setQuery(saved.placeLabel);
  }, [saved]);

  const search = useDebounced(query.trim(), 250);
  const cities = useQuery({
    queryKey: ['cities', search],
    queryFn: () => api<CityHit[]>(`/geo/cities?q=${encodeURIComponent(search)}`),
    enabled: search.length >= 2 && search !== place?.label,
    staleTime: 600_000,
  });

  const save = useMutation({
    mutationFn: () => {
      const [year, month, day] = date.split('-').map(Number);
      const [hour, minute] = unknownTime || !time ? [null, null] : time.split(':').map(Number);
      return api<BirthResponse>('/birth', { method: 'PUT', body: { year, month, day, hour, minute, placeLabel: place?.label, lat: place?.lat, lon: place?.lon } });
    },
    onSuccess: (res) => {
      qc.setQueryData(['birth'], res);
      void qc.invalidateQueries({ queryKey: ['astro'] });
      if (mode === 'editar') navigate('/caminho/mapa', { replace: true });
      else setResult(res.chart);
    },
  });

  const proceed = useMutation({
    mutationFn: () => api<{ ok: boolean }>('/birth/continue', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ME_KEY }),
  });

  if (mode === 'inicio' && result) {
    return (
      <main className="pagina pagina--estreita">
        <header className="cabeca">
          <p className="passo">Passo 2 de 3</p>
          <h1 className="titulo">O teu mapa</h1>
        </header>
        <ChartView chart={result} />
        {proceed.isError ? <Erro>{errorText(proceed.error)}</Erro> : null}
        <div className="pilha-curta">
          <button type="button" className="botao" disabled={proceed.isPending} onClick={() => proceed.mutate()}>
            Continuar para as perguntas
          </button>
          <button type="button" className="botao botao--texto" onClick={() => setResult(null)}>
            Corrigir os dados
          </button>
        </div>
      </main>
    );
  }

  const ready = !!date && !!place && (unknownTime || !!time);

  return (
    <main className="pagina pagina--estreita">
      <header className="cabeca">
        {mode === 'inicio' ? <p className="passo">Passo 2 de 3</p> : <Link to="/caminho/mapa" className="voltar">Voltar ao mapa</Link>}
        <h1 className="titulo">Quando e onde nasceste</h1>
        <p className="quieto">Com a data, a hora e o local calcula-se o teu mapa astral e o ascendente. A hora costuma estar no boletim de nascimento.</p>
      </header>
      <form
        className="pilha"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <label className="campo">
          <span>Data de nascimento</span>
          <input type="date" required min="1900-01-01" max={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="campo">
          <span>Hora de nascimento</span>
          <input type="time" disabled={unknownTime} required={!unknownTime} value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="marcar">
          <input type="checkbox" checked={unknownTime} onChange={(e) => setUnknownTime(e.target.checked)} />
          <span>Não sei a hora. O mapa fica sem ascendente e sem casas.</span>
        </label>
        <div className="campo">
          <label htmlFor="local">Local de nascimento</label>
          <input
            id="local"
            type="text"
            autoComplete="off"
            placeholder="Escreve a cidade ou vila"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPlace(null);
            }}
            aria-describedby="local-ajuda"
          />
          {place ? (
            <p id="local-ajuda" className="quieto pequeno">
              Local escolhido: {place.label}
            </p>
          ) : (
            <p id="local-ajuda" className="quieto pequeno">
              Escolhe o local na lista que aparece ao escrever.
            </p>
          )}
          {!place && cities.data?.length ? (
            <ul className="sugestoes">
              {cities.data.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPlace({ label: c.label, lat: c.lat, lon: c.lon });
                      setQuery(c.label);
                    }}
                  >
                    {c.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {!place && search.length >= 2 && cities.isSuccess && !cities.data.length ? (
            <p className="quieto pequeno">Não encontrei esse local. Experimenta a cidade grande mais próxima.</p>
          ) : null}
        </div>
        {save.isError ? <Erro>{errorText(save.error)}</Erro> : null}
        {proceed.isError ? <Erro>{errorText(proceed.error)}</Erro> : null}
        <button type="submit" className="botao" disabled={!ready || save.isPending}>
          {save.isPending ? 'A calcular' : mode === 'editar' ? 'Guardar e recalcular' : 'Calcular o meu mapa'}
        </button>
        {mode === 'inicio' ? (
          <button type="button" className="botao botao--texto" disabled={proceed.isPending} onClick={() => proceed.mutate()}>
            Agora não. Posso acrescentar depois.
          </button>
        ) : null}
      </form>
    </main>
  );
}
