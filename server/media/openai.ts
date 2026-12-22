// Voice, transcription and images through OpenAI. All three are optional: without
// a key the app uses the phone's own voice, the browser's dictation and symbolic art.
// NOTE: written from the SDK's type definitions; not yet run against a live key.
import OpenAI, { toFile } from 'openai';
import { env, hasOpenAiKey, paidOnHold } from '../env';
import { logImage, logSpeech, logTranscription } from '../usage';

let client: OpenAI | null = null;

/** A key alone is not enough: while the paid services are on hold, OpenAI is never contacted. */
function available(): boolean {
  return !paidOnHold() && hasOpenAiKey();
}

function getClient(): OpenAI | null {
  if (!available()) return null;
  client ??= new OpenAI();
  return client;
}

export function voiceReady(): boolean {
  return available() && env.voice;
}

export function transcriptionReady(): boolean {
  return available();
}

export function aiImagesReady(): boolean {
  return available() && env.images !== 'simbolica';
}

const VOICE_DIRECTION =
  'Fala em português de Portugal, com pronúncia europeia, nunca brasileira. Voz calma, pausada e próxima, como quem lê a alguém de manhã cedo. Faz uma pausa curta entre as partes.';

/** Returns MP3 bytes, or null when voice is off or the call fails. */
export async function speak(userId: string, text: string): Promise<Uint8Array | null> {
  const c = getClient();
  if (!c || !env.voice) return null;
  try {
    const res = await c.audio.speech.create({
      model: env.ttsModel,
      voice: env.ttsVoice,
      input: text.slice(0, 3800),
      response_format: 'mp3',
      ...(env.ttsModel.startsWith('gpt-4o') ? { instructions: VOICE_DIRECTION } : {}),
    });
    const audio = Buffer.from(await res.arrayBuffer());
    logSpeech(userId, env.ttsModel, text.length);
    return audio;
  } catch (e) {
    console.warn('[voz] falhou:', (e as Error).message);
    return null;
  }
}

export async function transcribe(userId: string, audio: Uint8Array, filename: string, seconds: number): Promise<string | null> {
  const c = getClient();
  if (!c) return null;
  try {
    const file = await toFile(audio, filename);
    const out = await c.audio.transcriptions.create({ file, model: env.sttModel, language: 'pt' });
    logTranscription(userId, env.sttModel, seconds > 0 ? seconds : 30);
    return out.text?.trim() || null;
  } catch (e) {
    console.warn('[transcrição] falhou:', (e as Error).message);
    return null;
  }
}

/** Returns JPEG bytes, or null when AI images are off or the call fails. */
export async function generateImage(userId: string, prompt: string, photo: Uint8Array | null): Promise<Uint8Array | null> {
  const c = getClient();
  if (!c || env.images === 'simbolica' || !prompt.trim()) return null;
  try {
    const common = { model: env.imageModel, prompt, size: '1024x1024' as const, quality: env.imageQuality, output_format: 'jpeg' as const };
    const res = photo
      ? await c.images.edit({ ...common, image: await toFile(photo, 'rosto.jpg', { type: 'image/jpeg' }), input_fidelity: 'high' })
      : await c.images.generate(common);
    const b64 = res.data?.[0]?.b64_json;
    if (!b64) return null;
    logImage(userId, env.imageModel, env.imageQuality);
    return Buffer.from(b64, 'base64');
  } catch (e) {
    console.warn('[imagem] falhou:', (e as Error).message);
    return null;
  }
}
