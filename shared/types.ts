// Shapes shared by the server and the web app.
import type { MandalaInput } from './art/mandala';
import type { Chart, DayTone } from './astro/types';

export type Gender = 'homem' | 'mulher' | 'nao_binario' | 'nd';
export type AttractedTo = 'mulheres' | 'homens' | 'todos' | 'nd';

/** Where the person is in the first-run flow. */
export type Stage = 'identidade' | 'nascimento' | 'mapeamento' | 'perfil' | 'pronto';

export type AiMode = 'claude' | 'demo';

export interface Capabilities {
  /** 'claude' when the real model is connected, otherwise labelled stand-in answers. */
  ai: AiMode;
  /** Server-generated voice for the morning ritual. */
  voice: boolean;
  /** Server transcription of voice notes. */
  transcription: boolean;
  /** AI-generated image of the day (otherwise symbolic art drawn by the app). */
  aiImages: boolean;
  push: boolean;
  /** Subscription payments are simulated. */
  billingTest: boolean;
  /** The paid services (Claude, OpenAI) are deliberately switched off for now: answers are labelled examples. */
  paidOnHold: boolean;
  /** No account screen: this installation runs on one computer, for one person. */
  noLogin: boolean;
  /** There is no server: the whole app runs in this browser and keeps its data on this device. */
  inBrowser: boolean;
  /** In the browser, and the browser refuses to store anything: the data lasts only while the page is open. */
  volatile: boolean;
}

export interface Me {
  id: string;
  email: string;
  name: string;
  gender: Gender | null;
  attractedTo: AttractedTo | null;
  tz: string;
  ritualTime: string; // HH:MM
  ritualEnabled: boolean;
  photoUrl: string | null;
  photoInImage: boolean;
  stage: Stage;
  plan: 'free' | 'casal';
  planUntil: string | null;
  isAdmin: boolean;
  hasBirthData: boolean;
  createdAt: string;
}

export interface MeResponse {
  user: Me;
  capabilities: Capabilities;
}

// ---------- Birth data and astrology ----------

export interface CityHit {
  id: number;
  name: string;
  country: string;
  countryName: string;
  label: string;
  lat: number;
  lon: number;
  population: number;
  tz: string;
}

export interface BirthData {
  year: number;
  month: number;
  day: number;
  hour: number | null;
  minute: number | null;
  placeLabel: string;
  lat: number;
  lon: number;
  tz: string;
}

export interface BirthResponse {
  birth: BirthData | null;
  chart: Chart | null;
}

export interface AstroToday {
  tone: DayTone;
  /** One or two plain sentences, written by the app from the positions. */
  text: string;
}

// ---------- Mapping (the 20 questions) ----------

export interface MappingQuestion {
  n: number; // 1-20
  /** Short sentence that links to the previous answer. Empty for the first question. */
  bridge: string;
  question: string;
}

export interface MappingState {
  total: number;
  answered: { n: number; question: string; answer: string }[];
  next: MappingQuestion | null;
  profileReady: boolean;
}

// ---------- Shadows ----------

export type ShadowStatus = 'ativa' | 'em_resolucao' | 'integrada' | 'candidata' | 'arquivada';

export interface Shadow {
  id: string;
  name: string;
  /** One sentence. */
  description: string;
  /** What in the person's own words points to it. */
  evidence: string;
  /** Typical situation that wakes it up. */
  trigger: string;
  /** On whom and how it tends to be projected. */
  projection: string;
  /** What it holds that is worth recovering. */
  gold: string;
  status: ShadowStatus;
  origin: 'mapeamento' | 'emergente';
  position: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShadowEvent {
  id: string;
  shadowId: string;
  kind: 'criada' | 'estado' | 'nota' | 'trabalho' | 'substituicao';
  text: string;
  createdAt: string;
}

export interface ShadowsResponse {
  portrait: string;
  /** Shadows in work: 'ativa' and 'em_resolucao', at most five. */
  current: Shadow[];
  integrated: Shadow[];
  candidates: Shadow[];
  events: ShadowEvent[];
  mode: AiMode | null;
}

// ---------- Conversation ----------

export type ChatContext = 'conversa' | 'gatilho' | 'sonho' | 'imaginacao';

export type WorkKind = 'percecao' | 'pergunta' | 'exercicio' | 'decisao';

export interface WorkItem {
  id: string;
  kind: WorkKind;
  text: string;
  shadowId: string | null;
  shadowName: string | null;
  status: 'aberto' | 'feito' | 'saltado';
  response: string | null;
  createdAt: string;
  doneAt: string | null;
}

export interface Attachment {
  id: string;
  kind: 'image' | 'audio';
  url: string;
  transcript: string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  context: ChatContext;
  attachments: Attachment[];
  work: WorkItem | null;
  mode: AiMode | null;
  crisis: boolean;
  createdAt: string;
}

export interface CrisisLine {
  name: string;
  phone: string;
  note: string;
}

/** Events sent while a reply is being written (server-sent events). */
export type ChatStreamEvent =
  | { type: 'user'; message: ChatMessage }
  | { type: 'delta'; text: string }
  | { type: 'done'; message: ChatMessage }
  | { type: 'error'; message: string };

// ---------- Morning ritual ----------

export interface QuoteView {
  id: string;
  author: string;
  text: string;
  source: string;
  /** True when the Portuguese text is the app's own translation. */
  ownTranslation: boolean;
}

export interface RitualShadowLine {
  shadowId: string | null;
  name: string;
  status: ShadowStatus;
  text: string;
}

export interface Ritual {
  id: string;
  date: string; // YYYY-MM-DD, the person's local date
  quote: QuoteView;
  /** Occasional Stoic line that accompanies the Jung quote. */
  stoic: QuoteView | null;
  reading: string;
  shadows: RitualShadowLine[];
  focus: string;
  themePhrase: string;
  astroTone: string;
  voiceText: string;
  audioUrl: string | null;
  imageUrl: string;
  imageKind: 'ia' | 'simbolica';
  /** What the symbolic image is drawn from, so the app can draw it live. Null for an image made by AI. */
  art: MandalaInput | null;
  mode: AiMode;
  openedAt: string | null;
}

export interface RitualTodayResponse {
  status: 'pronto' | 'a_preparar' | 'sem_perfil' | 'erro';
  ritual: Ritual | null;
  error?: string;
}

// ---------- Path: lessons and practices ----------

export interface LessonProgress {
  completed: string[];
}

export type JournalKind = 'sonho' | 'imaginacao';

export interface JournalEntry {
  id: string;
  kind: JournalKind;
  title: string;
  /** Free-form fields of the entry, keyed by step id. */
  fields: Record<string, string>;
  /** What Jung gave back: questions and one piece of work, never a ready-made interpretation. */
  reflection: string;
  mode: AiMode | null;
  createdAt: string;
}

// ---------- Couple mode ----------

export interface CoupleFeedback {
  mainProjection: string;
  howItShows: string;
  whatIsYours: string;
  whatMayBeTheirs: string;
  beforeYouTalk: string;
  question: string;
}

export interface CoupleSession {
  id: string;
  startedByMe: boolean;
  topic: string;
  status: 'a_preparar' | 'pronto' | 'erro';
  feedback: CoupleFeedback | null;
  mode: AiMode | null;
  /** Whether the person reading this has already opened their side of it. */
  seen: boolean;
  createdAt: string;
}

export interface CoupleState {
  status: 'nenhum' | 'convite' | 'ativo';
  partnerName: string | null;
  inviteCode: string | null;
  /** True when either partner has the subscription. */
  unlocked: boolean;
  sessions: CoupleSession[];
}

// ---------- Billing and usage ----------

export interface BillingState {
  plan: 'free' | 'casal';
  until: string | null;
  priceLabel: string;
  testMode: boolean;
}

export interface UsageSummary {
  days: number;
  totalUsd: number;
  byKind: { kind: string; calls: number; usd: number }[];
  perUser?: { email: string; usd: number; calls: number }[];
  dailyMessageLimit: number;
  messagesToday: number;
}

export interface ApiError {
  error: string;
  code?: string;
}
