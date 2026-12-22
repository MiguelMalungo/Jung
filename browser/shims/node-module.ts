// Stands in for node:module in the browser-only build. The city search loads its two
// data packages with require(); here a package can only be one that was handed over
// first with `provide` (see browser/cities.ts).
const provided = new Map<string, unknown>();

export function provide(name: string, value: unknown): void {
  provided.set(name, value);
}

export function createRequire(_from: string | URL) {
  const load = (name: string): unknown => {
    if (!provided.has(name)) throw new Error(`"${name}" não está disponível nesta versão da app.`);
    return provided.get(name);
  };
  return Object.assign(load, { resolve: (name: string): string => name, cache: {} as Record<string, unknown> });
}
