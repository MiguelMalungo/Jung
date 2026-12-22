// Makes the list of places for the build of the app that runs in a browser
// (browser/gerado/cidades.json). That build cannot read the two data packages the server
// uses, and the full list (about 135 000 places) is too heavy to send to a phone. So it
// carries every place of the Portuguese-speaking countries and, elsewhere, the larger
// ones, each with its time zone already checked the way the server checks it.
//
// Run by "npm run build:browser". JUNG_CITIES_MIN changes the size kept elsewhere.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { packCities } from '../server/geo';

const PORTUGUESE_SPEAKING = new Set(['PT', 'BR', 'AO', 'MZ', 'CV', 'GW', 'ST', 'TL']);
const minimumElsewhere = Number(process.env.JUNG_CITIES_MIN ?? 15000);
if (!Number.isFinite(minimumElsewhere) || minimumElsewhere < 0) throw new Error('JUNG_CITIES_MIN tem de ser um número.');

const packed = packCities((city) => PORTUGUESE_SPEAKING.has(city.country) || city.population >= minimumElsewhere);
// About 100 m: more than a birth chart needs, and what the server uses to recognise a place by its coordinates.
const rounded = (degrees: number): number => Math.round(degrees * 1000) / 1000;
for (const row of packed.rows) {
  row[4] = rounded(row[4]);
  row[5] = rounded(row[5]);
}

const file = path.resolve(import.meta.dirname, '../browser/gerado/cidades.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
const json = JSON.stringify(packed);
fs.writeFileSync(file, json);

const kb = (bytes: number): string => `${Math.round(bytes / 1024)} kB`;
console.log(
  `[locais] ${packed.rows.length} locais (todos os de países de língua portuguesa; nos outros, a partir de ${minimumElsewhere} habitantes), ` +
    `${packed.zones.length} fusos: ${kb(json.length)}, ${kb(gzipSync(json).length)} comprimido.`,
);
