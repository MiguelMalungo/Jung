// The birth chart and the tone of today. Astrology here is a language for the mood
// of the day ("não como regra, mas como tom do dia"), never a forecast.
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ASPECT_NAMES_PT, BODY_NAMES_PT, MOON_PHASE_NAMES_PT, POINT_NAMES_PT, SIGN_NAMES_PT } from '../../shared/astro/labels';
import type { ChartPoint } from '../../shared/astro/types';
import type { AstroToday, BirthResponse } from '../../shared/types';
import { api, errorText } from '../api';
import { Erro } from '../components/bits';
import { ChartView } from './Birth';

function hourOf(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
}

/** "o teu Mercúrio de nascimento", "a tua Lua de nascimento", "o teu Ascendente". */
function natalName(point: ChartPoint): string {
  if (point === 'asc' || point === 'mc') return `o teu ${POINT_NAMES_PT[point]}`;
  return `${point === 'moon' ? 'a tua' : 'o teu'} ${POINT_NAMES_PT[point]} de nascimento`;
}

/** "Júpiter", "Júpiter e Urano", "Júpiter, Urano e Neptuno". */
function listOf(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

export function Chart() {
  const birth = useQuery({ queryKey: ['birth'], queryFn: () => api<BirthResponse>('/birth') });
  const today = useQuery({ queryKey: ['astro', 'today'], queryFn: () => api<AstroToday>('/astro/today'), staleTime: 600_000 });
  const tone = today.data?.tone;
  const saved = birth.data?.birth;

  return (
    <main className="pagina pagina--estreita">
      <header className="cabeca">
        <Link to="/caminho" className="voltar">
          Voltar ao caminho
        </Link>
        <h1 className="titulo">O teu mapa astral</h1>
      </header>

      {today.data ? (
        <section className="tom" aria-label="Tom do dia">
          <p className="tom-rotulo">Tom do dia</p>
          <p className="texto-jung">{today.data.text}</p>
          {tone ? (
            <ul className="factos">
              <li>
                Lua em {SIGN_NAMES_PT[tone.moonSign]}
                {tone.moonSignChangeAt && tone.moonNextSign !== null ? `, e em ${SIGN_NAMES_PT[tone.moonNextSign]} a partir das ${hourOf(tone.moonSignChangeAt)}` : ''}
              </li>
              <li>
                {MOON_PHASE_NAMES_PT[tone.moonPhase.name]}, {Math.round(tone.moonPhase.illumination * 100)}% iluminada
              </li>
              <li>Sol em {SIGN_NAMES_PT[tone.sunSign]}</li>
              {tone.retrogrades.length ? (
                <li>
                  {listOf(tone.retrogrades.map((b) => BODY_NAMES_PT[b]))} em movimento retrógrado
                </li>
              ) : null}
              {tone.transits.slice(0, 3).map((t, i) => (
                <li key={i}>
                  {BODY_NAMES_PT[t.transit]} em {ASPECT_NAMES_PT[t.type]} com {natalName(t.natal)}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="quieto pequeno">É um tom, não uma regra. Se não te disser nada hoje, ignora-o.</p>
        </section>
      ) : null}
      {today.isError ? <Erro>{errorText(today.error)}</Erro> : null}

      {birth.isError ? <Erro>{errorText(birth.error)}</Erro> : null}
      {birth.data?.chart ? (
        <>
          <ChartView chart={birth.data.chart} />
          {saved ? (
            <p className="quieto pequeno">
              Calculado para {saved.day}/{saved.month}/{saved.year}
              {saved.hour !== null && saved.minute !== null ? `, ${String(saved.hour).padStart(2, '0')}:${String(saved.minute).padStart(2, '0')}` : ', hora desconhecida'}, em{' '}
              {saved.placeLabel} (fuso horário {saved.tz.replace(/_/g, ' ')}).
            </p>
          ) : null}
          <Link className="botao botao--linha" to="/caminho/mapa/editar">
            Corrigir os dados de nascimento
          </Link>
        </>
      ) : null}
      {birth.isSuccess && !birth.data.chart ? (
        <div className="pilha">
          <p className="quieto">Ainda não deste os teus dados de nascimento. Com a data, a hora e o local, a Jung desenha a tua roda e calcula o ascendente.</p>
          <Link className="botao" to="/caminho/mapa/editar">
            Acrescentar os dados de nascimento
          </Link>
        </div>
      ) : null}
    </main>
  );
}
