// Voice, transcription and AI images, in the build that runs inside the browser (in place
// of server/media/openai.ts): all off, for the same reason as Claude. The device reads the
// ritual aloud, takes dictation, and the app draws the image of the day itself.

export function voiceReady(): boolean {
  return false;
}

export function transcriptionReady(): boolean {
  return false;
}

export function aiImagesReady(): boolean {
  return false;
}

export async function speak(_userId: string, _text: string): Promise<Uint8Array | null> {
  return null;
}

export async function transcribe(_userId: string, _audio: Uint8Array, _filename: string, _seconds: number): Promise<string | null> {
  return null;
}

export async function generateImage(_userId: string, _prompt: string, _photo: Uint8Array | null): Promise<Uint8Array | null> {
  return null;
}
