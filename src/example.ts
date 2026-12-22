// A person made of example answers, for looking at the whole app without typing twenty
// answers first. Only offered where the app opens without an account and the AI is on
// hold, so it costs nothing and touches nobody's real account. It goes through the same
// steps a person does, with the same requests, and stops where the profile gets built.
import type { AttractedTo, CityHit, Gender, MappingState, MeResponse } from '../shared/types';
import { api } from './api';

const ANSWERS = [
  'Fico em silêncio e depois expludo quando já ninguém espera, sobretudo com o meu pai.',
  'Irrita-me profundamente gente arrogante que fala por cima dos outros nas reuniões.',
  'Tenho vergonha de pedir ajuda, prefiro fazer tudo por minha conta mesmo quando não aguento.',
  'Sinto inveja quando alguém próximo tem sucesso e disfarço com elogios exagerados.',
  'Evito conflitos em casa e digo que sim a tudo para ninguém se zangar comigo.',
  'Controlo tudo no trabalho porque acho que os outros vão falhar e eu pago a conta.',
  'Quando não me respondem às mensagens entro em ansiedade e imagino que me vão deixar.',
  'Critico muito a preguiça dos outros, mas adio as minhas próprias decisões há anos.',
];

/** What the person had already filled in on the screen. It counts; the rest is made up. */
export interface ExampleStart {
  name: string;
  gender: Gender | null;
  attractedTo: AttractedTo | null;
}

export async function becomeExample(start: ExampleStart, onStep: (answered: number, total: number) => void): Promise<MeResponse> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await api<MeResponse>('/me', {
    method: 'PATCH',
    body: { name: start.name.trim() || 'Alex', gender: start.gender ?? 'homem', attractedTo: start.attractedTo ?? 'nd', tz },
  });
  try {
    const [city] = await api<CityHit[]>(`/geo/cities?q=${encodeURIComponent('Lisboa')}`);
    if (city) {
      await api('/birth', { method: 'PUT', body: { year: 1990, month: 5, day: 12, hour: 14, minute: 30, placeLabel: city.label, lat: city.lat, lon: city.lon } });
    }
  } catch {
    // The chart is optional: the example goes on without it.
  }
  await api('/birth/continue', { method: 'POST' });
  let state = await api<MappingState>('/mapping');
  while (state.next) {
    onStep(state.next.n - 1, state.total);
    state = await api<MappingState>('/mapping/answer', { body: { n: state.next.n, answer: ANSWERS[(state.next.n - 1) % ANSWERS.length] } });
  }
  return api<MeResponse>('/me');
}
