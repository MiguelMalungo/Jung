// Builds what the model is told about one person: identity, shadows in work,
// long-term memory, open work and the birth chart. This is the app's persistent memory.
import { SIGN_NAMES_PT } from '../shared/astro';
import type { Chart } from '../shared/astro/types';
import type { PersonCtx } from './ai/types';
import { hasPlan } from './auth';
import { currentShadows, db, type UserRow } from './db';

const GENDER_PT: Record<string, string> = {
  homem: 'identifica-se como homem',
  mulher: 'identifica-se como mulher',
  nao_binario: 'identifica-se como pessoa não binária',
};

const ATTRACTED_PT: Record<string, string> = {
  mulheres: 'sente atração por mulheres',
  homens: 'sente atração por homens',
  todos: 'sente atração por pessoas de vários géneros',
};

function figureFor(gender: string | null): string {
  if (gender === 'homem') return 'Na linguagem clássica de Carl Jung, a sua imagem interior do Outro é a anima.';
  if (gender === 'mulher') return 'Na linguagem clássica de Carl Jung, a sua imagem interior do Outro é o animus.';
  return 'Fala da imagem interior do Outro (anima ou animus) sem presumir o género de ninguém.';
}

export function chartOf(userId: string): Chart | null {
  const row = db.prepare('SELECT chart_json FROM birth_data WHERE user_id = ?').get(userId) as { chart_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.chart_json) as Chart;
  } catch {
    return null;
  }
}

export function chartSummary(chart: Chart | null): string {
  if (!chart) return '';
  const parts = [`Sol em ${SIGN_NAMES_PT[chart.sunSign]}`, `Lua em ${SIGN_NAMES_PT[chart.moonSign]}${chart.moonSignUncertain ? ' (incerto, hora desconhecida)' : ''}`];
  if (chart.ascSign !== null) parts.push(`Ascendente em ${SIGN_NAMES_PT[chart.ascSign]}`);
  return parts.join(', ');
}

export function buildPersonCtx(user: UserRow): PersonCtx {
  const shadows = currentShadows(user.id);
  const integrated = db.prepare("SELECT name FROM shadows WHERE user_id = ? AND status = 'integrada' ORDER BY updated_at DESC LIMIT 8").all(user.id) as { name: string }[];
  const openWork = db
    .prepare("SELECT kind, text FROM work_items WHERE user_id = ? AND status = 'aberto' ORDER BY created_at DESC LIMIT 4")
    .all(user.id) as { kind: string; text: string }[];
  const doneWork = db
    .prepare("SELECT text, response FROM work_items WHERE user_id = ? AND status = 'feito' AND response IS NOT NULL AND response != '' ORDER BY done_at DESC LIMIT 3")
    .all(user.id) as { text: string; response: string }[];

  const lines: string[] = [];
  lines.push('SOBRE ESTA PESSOA');
  const who = [user.name ? `Chama-se ${user.name}.` : 'Ainda não disse o nome.'];
  if (user.gender && GENDER_PT[user.gender]) who.push(`${GENDER_PT[user.gender][0].toUpperCase()}${GENDER_PT[user.gender].slice(1)}.`);
  if (user.attracted_to && ATTRACTED_PT[user.attracted_to]) who.push(`${ATTRACTED_PT[user.attracted_to][0].toUpperCase()}${ATTRACTED_PT[user.attracted_to].slice(1)}.`);
  who.push(figureFor(user.gender));
  lines.push(who.join(' '));

  const chart = chartSummary(chartOf(user.id));
  if (chart) lines.push(`Mapa astral (só como linguagem simbólica): ${chart}.`);

  if (shadows.length) {
    lines.push('', 'SOMBRAS EM TRABALHO (hipóteses de trabalho, nunca um diagnóstico fechado)');
    for (const s of shadows) {
      const status = s.status === 'em_resolucao' ? 'em resolução' : 'ativa';
      let line = `- ${s.name} [${status}]: ${s.description}`;
      if (s.trigger) line += ` Gatilho típico: ${s.trigger}`;
      if (s.projection) line += ` Projeção: ${s.projection}`;
      if (s.gold) line += ` O que guarda de valioso: ${s.gold}`;
      if (s.notes) line += ` Notas recentes: ${s.notes}`;
      lines.push(line);
    }
    if (shadows.length < 5) lines.push(`Há ${5 - shadows.length} lugar(es) em aberto entre as cinco: está atenta a uma sombra nova que possa estar a emergir.`);
  } else {
    lines.push('', 'Ainda não tem sombras identificadas (o mapeamento inicial não terminou).');
  }
  if (integrated.length) lines.push(`Sombras que marcou como integradas (recursos, não problemas): ${integrated.map((s) => s.name).join(', ')}.`);

  if (user.memory_summary.trim()) lines.push('', 'MEMÓRIA DE CONVERSAS ANTERIORES', user.memory_summary.trim());

  if (openWork.length) {
    lines.push('', 'TRABALHO QUE FICOU EM ABERTO (não o repitas; podes perguntar por ele)');
    for (const w of openWork) lines.push(`- (${w.kind}) ${w.text}`);
  }
  if (doneWork.length) {
    lines.push('', 'TRABALHO FEITO RECENTEMENTE E O QUE RESPONDEU');
    for (const w of doneWork) lines.push(`- ${w.text} → "${w.response}"`);
  }

  return {
    userId: user.id,
    name: user.name,
    gender: user.gender,
    attractedTo: user.attracted_to,
    plan: hasPlan(user) ? 'casal' : 'free',
    brief: lines.join('\n'),
    shadows: shadows.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      status: s.status,
      trigger: s.trigger,
      projection: s.projection,
      gold: s.gold,
      notes: s.notes,
    })),
  };
}
