// Files that belong to the person (photo, screenshots, voice notes), in the build that
// runs inside the browser (in place of server/storage.ts). They are kept on the device
// and shown through addresses that only this page can open.
import { newId } from '../server/db';
import { cleanExt, mimeOf, safeSegment } from '../server/fileTypes';
import { addressOf, dropFile, dropFilesOf, getFile, hasFile, putFile } from './files';

export { extForAudioMime, mimeOf } from '../server/fileTypes';

const nameOf = (userId: string, file: string): string => `${userId}/${file}`;

export function userDir(userId: string): string {
  if (!safeSegment(userId)) throw new Error('identificador inválido');
  return userId;
}

/** Keeps the bytes under a new random name and returns that name. */
export function saveFile(userId: string, ext: string, data: Uint8Array | string): string {
  const name = `${newId(10)}.${cleanExt(ext)}`;
  putFile(nameOf(userDir(userId), name), typeof data === 'string' ? new TextEncoder().encode(data) : data);
  return name;
}

/** The name the file is kept under, or null when there is no such file. */
export function filePath(userId: string, file: string): string | null {
  if (!safeSegment(userId) || !safeSegment(file)) return null;
  const name = nameOf(userId, file);
  return hasFile(name) ? name : null;
}

export function readFile(userId: string, file: string): Uint8Array | null {
  const name = filePath(userId, file);
  return name ? getFile(name) : null;
}

export function deleteFile(userId: string, file: string | null | undefined): void {
  if (!file) return;
  const name = filePath(userId, file);
  if (name) dropFile(name);
}

export function removeUserMedia(userId: string): void {
  if (safeSegment(userId)) dropFilesOf(userId);
}

export function mediaUrl(userId: string, file: string | null | undefined): string | null {
  return file ? addressOf(nameOf(userId, file), mimeOf(file)) : null;
}
