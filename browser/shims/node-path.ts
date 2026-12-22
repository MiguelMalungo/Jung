// Stands in for node:path in the browser-only build: enough to put names together.
const sep = '/';

function join(...parts: string[]): string {
  return parts
    .filter(Boolean)
    .join(sep)
    .replace(/\/{2,}/g, sep);
}

export default { sep, join, resolve: join };
