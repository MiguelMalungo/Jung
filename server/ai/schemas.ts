// The shapes the model must answer in when the app needs fields rather than prose.
// Keys are in Portuguese because the model writes better Portuguese when the whole
// request is in one language. Kept apart from the adapter so they can be checked alone.
import * as z from 'zod/v4';

export const ShadowSchema = z.object({
  nome: z.string(),
  descricao: z.string(),
  evidencia: z.string(),
  gatilho: z.string(),
  projecao: z.string(),
  ouro: z.string(),
});

export const QuestionSchema = z.object({ ponte: z.string(), pergunta: z.string() });
export const ProfileSchema = z.object({ sombras: z.array(ShadowSchema), retrato: z.string() });
export const RitualSchema = z.object({
  leitura: z.string(),
  sombras: z.array(z.object({ nome: z.string(), texto: z.string() })),
  foco: z.string(),
  frase_tematica: z.string(),
  tom_astral: z.string(),
  imagem: z.string(),
});
export const ConsolidationSchema = z.object({
  resumo: z.string(),
  notas_sombras: z.array(z.object({ nome: z.string(), nota: z.string() })),
  candidata: ShadowSchema.nullable(),
});
export const BriefSchema = z.object({ projecoes: z.array(z.string()), sensibilidades: z.array(z.string()), pedido_implicito: z.string() });
export const FeedbackSchema = z.object({
  projecao_principal: z.string(),
  como_aparece: z.string(),
  o_que_e_teu: z.string(),
  o_que_pode_ser_do_outro: z.string(),
  antes_de_falares: z.string(),
  pergunta: z.string(),
});
