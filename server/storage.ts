// Files that belong to one person (photo, screenshots, voice notes, ritual audio and images).
// Stored on disk under data/media/<userId>/ and served only to that person.
import fs from 'node:fs';
import path from 'node:path';
import { newId } from './db';
import { env } from './env';
import { cleanExt, safeSegment } from './fileTypes';

export { extForAudioMime, mimeOf } from './fileTypes';

const MEDIA = path.join(env.dataDir, 'media');

export function userDir(userId: string): string {
  if (!safeSegment(userId)) throw new Error('identificador inválido');
  const dir = path.join(MEDIA, userId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Writes the bytes under a new random name and returns that name. */
export function saveFile(userId: string, ext: string, data: Uint8Array | string): string {
  const name = `${newId(10)}.${cleanExt(ext)}`;
  fs.writeFileSync(path.join(userDir(userId), name), data);
  return name;
}

export function filePath(userId: string, file: string): string | null {
  if (!safeSegment(userId) || !safeSegment(file)) return null;
  const p = path.join(MEDIA, userId, file);
  return fs.existsSync(p) ? p : null;
}

export function readFile(userId: string, file: string): Uint8Array | null {
  const p = filePath(userId, file);
  return p ? fs.readFileSync(p) : null;
}

export function deleteFile(userId: string, file: string | null | undefined): void {
  if (!file) return;
  const p = filePath(userId, file);
  if (p) fs.rmSync(p, { force: true });
}

export function removeUserMedia(userId: string): void {
  if (!safeSegment(userId)) return;
  fs.rmSync(path.join(MEDIA, userId), { recursive: true, force: true });
}

export function mediaUrl(userId: string, file: string | null | undefined): string | null {
  return file ? `/media/${userId}/${file}` : null;
}
