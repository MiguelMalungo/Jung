import type { BaseQuestion } from '../../shared/content/questions';
import type { AiMode, ChatContext, CoupleFeedback, JournalKind } from '../../shared/types';

/** Everything the model is told about one person. Built fresh for each call. */
export interface PersonCtx {
  userId: string;
  name: string;
  gender: string | null;
  attractedTo: string | null;
  plan: 'free' | 'casal';
  /** Portuguese text: identity, shadows in work, memory, open work, chart. */
  brief: string;
  shadows: CtxShadow[];
}

export interface CtxShadow {
  id: string;
  name: string;
  description: string;
  status: string;
  trigger: string;
  projection: string;
  gold: string;
  notes: string;
}

export interface QA {
  n: number;
  question: string;
  answer: string;
}

export interface NewShadow {
  name: string;
  description: string;
  evidence: string;
  trigger: string;
  projection: string;
  gold: string;
}

export interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
  /** JPEG bytes of screenshots sent with this turn. */
  images?: Uint8Array[];
}

export interface QuoteForPrompt {
  author: string;
  text: string;
  source: string;
}

export interface RitualDraft {
  reading: string;
  shadows: { name: string; text: string }[];
  focus: string;
  themePhrase: string;
  /** Visual description for the image generator, in English, no text in the image. */
  imagePrompt: string;
  astroTone: string;
}

export interface Consolidation {
  summary: string;
  shadowNotes: { name: string; note: string }[];
  candidate: NewShadow | null;
}

export interface CoupleBrief {
  projections: string[];
  sensitivities: string[];
  implicitRequest: string;
}

export interface AiProvider {
  mode: AiMode;
  mappingQuestion(p: PersonCtx, base: BaseQuestion, previous: QA[]): Promise<{ bridge: string; question: string }>;
  shadowProfile(p: PersonCtx, answers: QA[]): Promise<{ portrait: string; shadows: NewShadow[] }>;
  /**
   * Streams a reply. The last history turn is the person's new message.
   * Returns the raw text, which ends with the work trailer (see parseReply).
   */
  chat(p: PersonCtx, input: { history: HistoryTurn[]; context: ChatContext; riskHint: boolean }, onDelta: (text: string) => void): Promise<string>;
  ritual(
    p: PersonCtx,
    input: { quote: QuoteForPrompt; stoic: QuoteForPrompt | null; dateLabel: string; astroFacts: string; hasPhoto: boolean },
  ): Promise<RitualDraft>;
  consolidate(p: PersonCtx, input: { previousSummary: string; transcript: string; openSlot: boolean; knownNames: string[] }): Promise<Consolidation>;
  journalReflection(p: PersonCtx, input: { kind: JournalKind; fields: Record<string, string> }): Promise<string>;
  coupleBrief(p: PersonCtx, topic: string): Promise<CoupleBrief>;
  coupleFeedback(p: PersonCtx, input: { topic: string; ownBrief: CoupleBrief; partnerBrief: CoupleBrief; partnerName: string }): Promise<CoupleFeedback>;
}

export class AiError extends Error {
  constructor(
    public code: 'recusa' | 'formato' | 'credenciais' | 'creditos' | 'limite' | 'indisponivel',
    message: string,
  ) {
    super(message);
  }
}
