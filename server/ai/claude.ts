// The real model. Single calls on the Messages API, no agent loop:
// structured output where the app needs fields, streaming where a person is waiting.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import * as z from 'zod/v4';
import type { BaseQuestion } from '../../shared/content/questions';
import type { ChatContext, CoupleFeedback, JournalKind } from '../../shared/types';
import { env } from '../env';
import { logClaude } from '../usage';
import { BriefSchema, ConsolidationSchema, FeedbackSchema, ProfileSchema, QuestionSchema, RitualSchema, type ShadowSchema } from './schemas';
import {
  SYSTEM_BASE,
  chatNote,
  consolidatePrompt,
  coupleBriefPrompt,
  coupleFeedbackPrompt,
  journalPrompt,
  mappingQuestionPrompt,
  ritualPrompt,
  shadowProfilePrompt,
} from './prompts';
import { AiError, type AiProvider, type Consolidation, type CoupleBrief, type HistoryTurn, type NewShadow, type PersonCtx, type QA, type QuoteForPrompt, type RitualDraft } from './types';

type Effort = 'low' | 'medium' | 'high';

// Server-side fallback: if the requested model declines for policy reasons, the API
// reruns the same request on its default fallback model inside the same call.
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
let fallbacksOn = true;

function fallbackParams(model: string): { betas?: string[]; fallbacks?: 'default' } {
  if (!fallbacksOn || !/opus-5|sonnet-5-5|fable-5/.test(model)) return {};
  return { betas: [FALLBACK_BETA], fallbacks: 'default' };
}

function isFallbackParamProblem(e: unknown): boolean {
  return e instanceof Anthropic.BadRequestError && /fallback|beta/i.test(e.message);
}

function translateError(e: unknown): never {
  if (e instanceof AiError) throw e;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    throw new AiError('credenciais', 'A ligação ao Claude foi recusada. Verifica o início de sessão ou a chave.');
  }
  if (e instanceof Anthropic.RateLimitError) {
    throw new AiError('limite', 'Demasiados pedidos de uma vez. Tenta de novo daqui a um minuto.');
  }
  if (e instanceof Anthropic.APIError) {
    if (/credit balance/i.test(e.message)) throw new AiError('creditos', 'A conta Claude está sem créditos.');
    throw new AiError('indisponivel', `O Claude devolveu um erro (${e.status ?? 'rede'}).`);
  }
  throw new AiError('indisponivel', 'Não foi possível falar com o Claude.');
}

function toShadow(s: z.infer<typeof ShadowSchema>): NewShadow {
  return { name: s.nome.trim(), description: s.descricao.trim(), evidence: s.evidencia.trim(), trigger: s.gatilho.trim(), projection: s.projecao.trim(), gold: s.ouro.trim() };
}

export class ClaudeProvider implements AiProvider {
  mode = 'claude' as const;

  constructor(private client: Anthropic) {}

  private model(p: PersonCtx, light = false): string {
    if (light && env.modelLight) return env.modelLight;
    if (p.plan === 'free' && env.modelFree) return env.modelFree;
    return env.model;
  }

  private system(p: PersonCtx, extra?: string) {
    const blocks: { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }[] = [
      { type: 'text', text: SYSTEM_BASE, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: p.brief, cache_control: { type: 'ephemeral' } },
    ];
    if (extra) blocks.push({ type: 'text', text: extra });
    return blocks;
  }

  private async structured<S extends z.ZodType>(args: {
    p: PersonCtx;
    kind: string;
    model: string;
    effort: Effort;
    prompt: string;
    schema: S;
    maxTokens?: number;
  }): Promise<z.infer<S>> {
    const run = () =>
      this.client.beta.messages.parse({
        model: args.model,
        max_tokens: args.maxTokens ?? 8000,
        system: this.system(args.p),
        messages: [{ role: 'user', content: args.prompt }],
        output_config: { effort: args.effort, format: zodOutputFormat(args.schema) },
        ...fallbackParams(args.model),
      });
    try {
      let res;
      try {
        res = await run();
      } catch (e) {
        if (!isFallbackParamProblem(e)) throw e;
        fallbacksOn = false;
        res = await run();
      }
      logClaude(args.p.userId, args.kind, res.model, res.usage);
      if (res.stop_reason === 'refusal') throw new AiError('recusa', 'O modelo não respondeu a este pedido.');
      if (res.parsed_output == null) throw new AiError('formato', 'A resposta veio incompleta.');
      return res.parsed_output as z.infer<S>;
    } catch (e) {
      translateError(e);
    }
  }

  async mappingQuestion(p: PersonCtx, base: BaseQuestion, previous: QA[]) {
    const out = await this.structured({
      p,
      kind: 'pergunta',
      model: this.model(p, true),
      effort: 'low',
      prompt: mappingQuestionPrompt(base, previous),
      schema: QuestionSchema,
      maxTokens: 4000,
    });
    return { bridge: out.ponte.trim(), question: out.pergunta.trim() || base.text };
  }

  async shadowProfile(p: PersonCtx, answers: QA[]) {
    const out = await this.structured({
      p,
      kind: 'perfil',
      model: this.model(p),
      effort: 'high',
      prompt: shadowProfilePrompt(answers),
      schema: ProfileSchema,
      maxTokens: 16000,
    });
    return { portrait: out.retrato.trim(), shadows: out.sombras.map(toShadow) };
  }

  async chat(p: PersonCtx, input: { history: HistoryTurn[]; context: ChatContext; riskHint: boolean }, onDelta: (text: string) => void): Promise<string> {
    const model = this.model(p);
    const messages = input.history.map((turn) => {
      if (turn.role === 'assistant' || !turn.images?.length) {
        return { role: turn.role, content: turn.text || '(sem texto)' };
      }
      return {
        role: 'user' as const,
        content: [
          ...turn.images.map((img) => ({
            type: 'image' as const,
            source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data: Buffer.from(img).toString('base64') },
          })),
          { type: 'text' as const, text: turn.text || 'Envio esta captura.' },
        ],
      };
    });
    const note = chatNote(input.context, input.riskHint);
    const open = () =>
      this.client.beta.messages.stream({
        model,
        max_tokens: 16000,
        system: this.system(p, note || undefined),
        messages,
        output_config: { effort: 'medium' },
        ...fallbackParams(model),
      });
    try {
      let stream = open();
      stream.on('text', (delta) => onDelta(delta));
      let final;
      try {
        final = await stream.finalMessage();
      } catch (e) {
        if (!isFallbackParamProblem(e)) throw e;
        fallbacksOn = false;
        stream = open();
        stream.on('text', (delta) => onDelta(delta));
        final = await stream.finalMessage();
      }
      logClaude(p.userId, 'conversa', final.model, final.usage);
      const text = final.content
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('')
        .trim();
      if (final.stop_reason === 'refusal' && !text) throw new AiError('recusa', 'O modelo não respondeu a este pedido.');
      return text;
    } catch (e) {
      translateError(e);
    }
  }

  async ritual(p: PersonCtx, input: { quote: QuoteForPrompt; stoic: QuoteForPrompt | null; dateLabel: string; astroFacts: string; hasPhoto: boolean }): Promise<RitualDraft> {
    const out = await this.structured({
      p,
      kind: 'ritual',
      model: this.model(p),
      effort: 'medium',
      prompt: ritualPrompt(p, input),
      schema: RitualSchema,
    });
    return {
      reading: out.leitura.trim(),
      shadows: out.sombras.map((s) => ({ name: s.nome.trim(), text: s.texto.trim() })),
      focus: out.foco.trim(),
      themePhrase: out.frase_tematica.trim(),
      imagePrompt: out.imagem.trim(),
      astroTone: out.tom_astral.trim(),
    };
  }

  async consolidate(p: PersonCtx, input: { previousSummary: string; transcript: string; openSlot: boolean; knownNames: string[] }): Promise<Consolidation> {
    const out = await this.structured({
      p,
      kind: 'memoria',
      model: this.model(p, true),
      effort: 'low',
      prompt: consolidatePrompt(input),
      schema: ConsolidationSchema,
    });
    return {
      summary: out.resumo.trim(),
      shadowNotes: out.notas_sombras.map((n) => ({ name: n.nome.trim(), note: n.nota.trim() })),
      candidate: out.candidata ? toShadow(out.candidata) : null,
    };
  }

  async journalReflection(p: PersonCtx, input: { kind: JournalKind; fields: Record<string, string> }): Promise<string> {
    return this.chat(p, { history: [{ role: 'user', text: journalPrompt(input) }], context: input.kind, riskHint: false }, () => {});
  }

  async coupleBrief(p: PersonCtx, topic: string): Promise<CoupleBrief> {
    const out = await this.structured({ p, kind: 'casal', model: this.model(p), effort: 'medium', prompt: coupleBriefPrompt(topic), schema: BriefSchema });
    return { projections: out.projecoes, sensitivities: out.sensibilidades, implicitRequest: out.pedido_implicito };
  }

  async coupleFeedback(p: PersonCtx, input: { topic: string; ownBrief: CoupleBrief; partnerBrief: CoupleBrief; partnerName: string }): Promise<CoupleFeedback> {
    const out = await this.structured({ p, kind: 'casal', model: this.model(p), effort: 'medium', prompt: coupleFeedbackPrompt(input), schema: FeedbackSchema });
    return {
      mainProjection: out.projecao_principal.trim(),
      howItShows: out.como_aparece.trim(),
      whatIsYours: out.o_que_e_teu.trim(),
      whatMayBeTheirs: out.o_que_pode_ser_do_outro.trim(),
      beforeYouTalk: out.antes_de_falares.trim(),
      question: out.pergunta.trim(),
    };
  }
}

/** Creates a client from whatever credentials exist and proves them with one free call. */
export async function connectClaude(): Promise<ClaudeProvider | null> {
  let client: Anthropic;
  try {
    client = new Anthropic();
  } catch {
    return null;
  }
  try {
    // A quick, free request that proves the credentials work. It must never hold up start-up.
    await client.models.list({ limit: 1 }, { timeout: 8000, maxRetries: 0 });
    return new ClaudeProvider(client);
  } catch {
    return null;
  }
}
