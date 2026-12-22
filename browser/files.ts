// The person's files, in memory for the life of the page and written through to the
// device. The server code reads and writes files without waiting, so they have to be at
// hand; a picture is shown through an address the browser makes for its bytes.
import { FILE_PREFIX, erase, write } from './store';

let files = new Map<string, Uint8Array>();
const addresses = new Map<string, string>();

export function prepareFiles(saved: Map<string, Uint8Array>): void {
  files = saved;
}

export function hasFile(name: string): boolean {
  return files.has(name);
}

export function getFile(name: string): Uint8Array | null {
  return files.get(name) ?? null;
}

export function putFile(name: string, bytes: Uint8Array): void {
  files.set(name, bytes);
  void write(FILE_PREFIX + name, bytes);
}

export function dropFile(name: string): void {
  if (!files.delete(name)) return;
  const address = addresses.get(name);
  if (address) {
    URL.revokeObjectURL(address);
    addresses.delete(name);
  }
  void erase(FILE_PREFIX + name);
}

export function dropFilesOf(person: string): void {
  for (const name of [...files.keys()]) {
    if (name.startsWith(`${person}/`)) dropFile(name);
  }
}

/** An address for the file that works in this page only, until it is closed. */
export function addressOf(name: string, type: string): string | null {
  const bytes = files.get(name);
  if (!bytes) return null;
  let address = addresses.get(name);
  if (!address) {
    address = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }));
    addresses.set(name, address);
  }
  return address;
}
