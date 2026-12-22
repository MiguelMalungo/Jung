// What kind of file a name stands for. Kept apart from storage, which differs between the
// server (files on disk) and the build that runs in a browser (see browser/).

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
};

/** A person's identifier or a stored file's name: nothing that could point outside its folder. */
export function safeSegment(s: string): boolean {
  return /^[A-Za-z0-9_-]+(\.[A-Za-z0-9]+)?$/.test(s);
}

/** The extension as stored: letters and digits only, lower case. */
export function cleanExt(ext: string): string {
  return ext.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

export function mimeOf(file: string): string {
  const ext = file.split('.').pop()?.toLowerCase() ?? '';
  return MIME[ext] ?? 'application/octet-stream';
}

export function extForAudioMime(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes('webm')) return 'webm';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  return 'm4a';
}
