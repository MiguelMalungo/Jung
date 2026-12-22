// The places for the "where were you born" field, in the build that runs inside the
// browser. The server reads two data packages from disk; here the same index arrives as
// one file made at build time (scripts/make-cities.ts), fetched the first time it is needed.
import lookupZone from '@photostructure/tz-lookup';
import { type PackedCities, unpackCities } from '../server/geo';
import citiesUrl from './gerado/cidades.json?url';
import { provide } from './shims/node-module';

let loading: Promise<void> | null = null;

/** Resolves once city search and time zones work. Rejects when the file cannot be fetched; a later call tries again. */
export function loadCities(): Promise<void> {
  loading ??= (async () => {
    const response = await fetch(citiesUrl);
    if (!response.ok) throw new Error(`cidades: ${response.status}`);
    unpackCities((await response.json()) as PackedCities);
    // For coordinates that are not those of a listed place.
    provide('@photostructure/tz-lookup', lookupZone);
  })().catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}
