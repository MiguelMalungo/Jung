// Stands in for node:crypto in the browser-only build, on top of the browser's own
// source of randomness. Passwords and session cookies do not exist there (the app opens
// straight in), so the calls behind them say so instead of pretending.

class Bytes extends Uint8Array {
  toString(encoding?: string): string {
    if (encoding === 'hex') return Array.from(this, (byte) => byte.toString(16).padStart(2, '0')).join('');
    let binary = '';
    for (const byte of this) binary += String.fromCharCode(byte);
    const base64 = btoa(binary);
    return encoding === 'base64url' ? base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : base64;
  }
}

export function randomBytes(size: number): Bytes {
  const bytes = new Bytes(size);
  crypto.getRandomValues(bytes);
  return bytes;
}

/** A whole number from `min` (or 0) up to, but not including, `max`, every one equally likely. */
export function randomInt(min: number, max?: number): number {
  const low = max === undefined ? 0 : min;
  const span = (max === undefined ? min : max) - low;
  if (!Number.isSafeInteger(span) || span <= 0 || span > 0xffff_ffff) throw new RangeError('Intervalo inválido.');
  // Values that would make the low numbers a little more likely are drawn again.
  const limit = Math.floor(0x1_0000_0000 / span) * span;
  const draw = new Uint32Array(1);
  do crypto.getRandomValues(draw);
  while (draw[0] >= limit);
  return low + (draw[0] % span);
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) throw new RangeError('Os dois valores têm de ter o mesmo tamanho.');
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

const NO_ACCOUNTS = 'Nesta versão da app não há contas nem palavras-passe.';

export function createHash(_algorithm: string): never {
  throw new Error(NO_ACCOUNTS);
}

export function scrypt(_password: string, _salt: Uint8Array, _length: number, _options: unknown, done: (error: Error | null, key: Bytes) => void): void {
  done(new Error(NO_ACCOUNTS), new Bytes(0));
}
