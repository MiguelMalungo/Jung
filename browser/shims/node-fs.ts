// Stands in for node:fs in the browser-only build. There are no files there: the server
// code's few calls find nothing and create nothing. A person's own files go through
// browser/storage.ts, and the database through the better-sqlite3 stand-in.
function noFiles(): never {
  throw new Error('Não há ficheiros nesta versão da app.');
}

const fs = {
  existsSync: (_path: string): boolean => false,
  mkdirSync: (_path: string, _options?: unknown): undefined => undefined,
  rmSync: (_path: string, _options?: unknown): void => undefined,
  readFileSync: noFiles,
  writeFileSync: noFiles,
  statSync: noFiles,
};

export default fs;
