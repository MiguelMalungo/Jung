import { createRequire } from 'node:module';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { searchCities, tzFor } from './geo';
import type { CityHit } from './geo';

const nodeRequire = createRequire(import.meta.url);
const DATASET = nodeRequire.resolve('all-the-cities');

interface DatasetCity {
  cityId: number;
  name: string;
  country: string;
  adminCode: string;
  population: number;
  loc: { coordinates: [number, number] };
}

/** The raw data, read by the test itself. Only called after the first "loading" test has run. */
const loadDataset = (): DatasetCity[] => nodeRequire('all-the-cities') as DatasetCity[];

/** The test's own accent folding, deliberately simpler than the one under test. */
const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const first = (query: string): CityHit => {
  const hits = searchCities(query);
  expect(hits.length, `no result for "${query}"`).toBeGreaterThan(0);
  return hits[0]!;
};

describe('loading', () => {
  it('does not touch the dataset until the first call, and gives its memory back afterwards', () => {
    expect(DATASET in nodeRequire.cache).toBe(false);
    expect(searchCities('Lisboa').length).toBeGreaterThan(0);
    // The module is not left in the cache holding an emptied array: whoever asks next gets it whole.
    expect(DATASET in nodeRequire.cache).toBe(false);
    expect(loadDataset().length).toBeGreaterThan(130_000);
  });

  it('leaves the dataset alone when somebody else loaded it first', async () => {
    const theirs = loadDataset(); // in the require cache from here on
    const size = theirs.length;
    expect(DATASET in nodeRequire.cache).toBe(true);
    vi.resetModules();
    const again = await import('./geo'); // a second copy of the module, with nothing loaded yet
    expect(again.searchCities).not.toBe(searchCities);
    expect(again.searchCities('Lisboa')[0]).toEqual(searchCities('Lisboa')[0]);
    expect(theirs.length).toBe(size);
    expect(nodeRequire.cache[DATASET]?.exports).toBe(theirs);
  });
});

describe('searchCities: the queries of the brief', () => {
  const cases: Array<[query: string, name: string, country: string, countryName: string, tz: string, lat: number, lon: number]> = [
    ['Lisboa', 'Lisboa', 'PT', 'Portugal', 'Europe/Lisbon', 38.72, -9.14],
    ['lisboa', 'Lisboa', 'PT', 'Portugal', 'Europe/Lisbon', 38.72, -9.14],
    ['Londres', 'Londres', 'GB', 'Reino Unido', 'Europe/London', 51.51, -0.13],
    ['Nova Iorque', 'Nova Iorque', 'US', 'Estados Unidos', 'America/New_York', 40.71, -74.01],
    ['sao paulo', 'São Paulo', 'BR', 'Brasil', 'America/Sao_Paulo', -23.55, -46.63],
    ['São Paulo', 'São Paulo', 'BR', 'Brasil', 'America/Sao_Paulo', -23.55, -46.63],
    ['Porto', 'Porto', 'PT', 'Portugal', 'Europe/Lisbon', 41.15, -8.61],
    ['Evora', 'Évora', 'PT', 'Portugal', 'Europe/Lisbon', 38.57, -7.91],
    ['Ponta Delgada', 'Ponta Delgada', 'PT', 'Portugal', 'Atlantic/Azores', 37.74, -25.67],
  ];

  it.each(cases)('"%s" finds %s (%s) first', (query, name, country, countryName, tz, lat, lon) => {
    const hit = first(query);
    expect(hit.name).toBe(name);
    expect(hit.country).toBe(country);
    expect(hit.countryName).toBe(countryName);
    expect(hit.label).toBe(`${name}, ${countryName}`);
    expect(hit.tz).toBe(tz);
    expect(Math.abs(hit.lat - lat)).toBeLessThan(0.1);
    expect(Math.abs(hit.lon - lon)).toBeLessThan(0.1);
  });

  it('returns plain, complete records', () => {
    for (const query of ['Lisboa', 'san', 'porto', 'berg', 'ville', 'Nova Iorque']) {
      const hits = searchCities(query);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits.length).toBeLessThanOrEqual(8);
      for (const hit of hits) {
        expect(Object.keys(hit).sort()).toEqual(
          ['country', 'countryName', 'id', 'label', 'lat', 'lon', 'name', 'population', 'tz'].sort(),
        );
        expect(Number.isInteger(hit.id)).toBe(true);
        expect(hit.country).toMatch(/^[A-Z]{2}$/);
        expect(hit.countryName.length).toBeGreaterThan(2);
        expect(hit.label.startsWith(`${hit.name}, `)).toBe(true);
        expect(hit.label).toContain(hit.countryName);
        expect(Math.abs(hit.lat)).toBeLessThanOrEqual(90);
        expect(Math.abs(hit.lon)).toBeLessThanOrEqual(180);
        expect(hit.population).toBeGreaterThanOrEqual(0);
        expect(hit.tz).toMatch(/^[A-Za-z_]+\/[A-Za-z_\-+0-9/]+$/);
      }
      expect(JSON.parse(JSON.stringify(hits))).toEqual(hits);
    }
  });
});

/**
 * Portuguese name -> where that city is. Coordinates and zones were written down from
 * general knowledge, not read from the dataset, so this also checks that each name leads to
 * the right place and not to a namesake.
 */
const PORTUGUESE_NAMES: Array<[name: string, country: string, lat: number, lon: number, tz: string]> = [
  // Required by the brief
  ['Lisboa', 'PT', 38.72, -9.14, 'Europe/Lisbon'],
  ['Londres', 'GB', 51.51, -0.13, 'Europe/London'],
  ['Nova Iorque', 'US', 40.71, -74.01, 'America/New_York'],
  ['Paris', 'FR', 48.86, 2.35, 'Europe/Paris'],
  ['Genebra', 'CH', 46.2, 6.15, 'Europe/Zurich'],
  ['Zurique', 'CH', 47.37, 8.54, 'Europe/Zurich'],
  ['Berna', 'CH', 46.95, 7.45, 'Europe/Zurich'],
  ['Bruxelas', 'BE', 50.85, 4.35, 'Europe/Brussels'],
  ['Antuérpia', 'BE', 51.22, 4.4, 'Europe/Brussels'],
  ['Amesterdão', 'NL', 52.37, 4.9, 'Europe/Amsterdam'],
  ['Roterdão', 'NL', 51.92, 4.48, 'Europe/Amsterdam'],
  ['Haia', 'NL', 52.08, 4.31, 'Europe/Amsterdam'],
  ['Luxemburgo', 'LU', 49.61, 6.13, 'Europe/Luxembourg'],
  ['Berlim', 'DE', 52.52, 13.4, 'Europe/Berlin'],
  ['Munique', 'DE', 48.14, 11.58, 'Europe/Berlin'],
  ['Colónia', 'DE', 50.94, 6.96, 'Europe/Berlin'],
  ['Hamburgo', 'DE', 53.55, 9.99, 'Europe/Berlin'],
  ['Francoforte', 'DE', 50.11, 8.68, 'Europe/Berlin'],
  ['Viena', 'AT', 48.21, 16.37, 'Europe/Vienna'],
  ['Praga', 'CZ', 50.08, 14.44, 'Europe/Prague'],
  ['Varsóvia', 'PL', 52.23, 21.01, 'Europe/Warsaw'],
  ['Cracóvia', 'PL', 50.06, 19.94, 'Europe/Warsaw'],
  ['Budapeste', 'HU', 47.5, 19.04, 'Europe/Budapest'],
  ['Bucareste', 'RO', 44.43, 26.1, 'Europe/Bucharest'],
  ['Moscovo', 'RU', 55.75, 37.62, 'Europe/Moscow'],
  ['São Petersburgo', 'RU', 59.94, 30.31, 'Europe/Moscow'],
  ['Atenas', 'GR', 37.98, 23.73, 'Europe/Athens'],
  ['Roma', 'IT', 41.89, 12.48, 'Europe/Rome'],
  ['Milão', 'IT', 45.46, 9.19, 'Europe/Rome'],
  ['Veneza', 'IT', 45.44, 12.33, 'Europe/Rome'],
  ['Florença', 'IT', 43.77, 11.25, 'Europe/Rome'],
  ['Nápoles', 'IT', 40.85, 14.27, 'Europe/Rome'],
  ['Turim', 'IT', 45.07, 7.69, 'Europe/Rome'],
  ['Sevilha', 'ES', 37.39, -5.98, 'Europe/Madrid'],
  ['Estocolmo', 'SE', 59.33, 18.07, 'Europe/Stockholm'],
  ['Copenhaga', 'DK', 55.68, 12.57, 'Europe/Copenhagen'],
  ['Helsínquia', 'FI', 60.17, 24.94, 'Europe/Helsinki'],
  ['Edimburgo', 'GB', 55.95, -3.19, 'Europe/London'],
  ['Dublim', 'IE', 53.35, -6.26, 'Europe/Dublin'],
  ['Pequim', 'CN', 39.91, 116.4, 'Asia/Shanghai'],
  ['Xangai', 'CN', 31.22, 121.46, 'Asia/Shanghai'],
  ['Tóquio', 'JP', 35.69, 139.69, 'Asia/Tokyo'],
  ['Seul', 'KR', 37.57, 126.98, 'Asia/Seoul'],
  ['Nova Deli', 'IN', 28.61, 77.21, 'Asia/Kolkata'],
  ['Bombaim', 'IN', 19.07, 72.88, 'Asia/Kolkata'],
  ['Cidade do Cabo', 'ZA', -33.92, 18.42, 'Africa/Johannesburg'],
  ['Joanesburgo', 'ZA', -26.2, 28.04, 'Africa/Johannesburg'],
  ['Cairo', 'EG', 30.04, 31.24, 'Africa/Cairo'],
  ['Argel', 'DZ', 36.75, 3.06, 'Africa/Algiers'],
  ['Tunes', 'TN', 36.81, 10.18, 'Africa/Tunis'],
  ['Marraquexe', 'MA', 31.63, -8.0, 'Africa/Casablanca'],
  ['Cidade do México', 'MX', 19.43, -99.13, 'America/Mexico_City'],
  ['Havana', 'CU', 23.13, -82.38, 'America/Havana'],
  ['Filadélfia', 'US', 39.95, -75.16, 'America/New_York'],
  ['Nova Orleães', 'US', 29.95, -90.07, 'America/Chicago'],
  ['São Francisco', 'US', 37.77, -122.42, 'America/Los_Angeles'],
  // Portuguese-speaking places of the brief
  ['Porto', 'PT', 41.15, -8.61, 'Europe/Lisbon'],
  ['Coimbra', 'PT', 40.21, -8.43, 'Europe/Lisbon'],
  ['Braga', 'PT', 41.55, -8.42, 'Europe/Lisbon'],
  ['Évora', 'PT', 38.57, -7.91, 'Europe/Lisbon'],
  ['Funchal', 'PT', 32.65, -16.91, 'Atlantic/Madeira'],
  ['Ponta Delgada', 'PT', 37.74, -25.67, 'Atlantic/Azores'],
  ['São Paulo', 'BR', -23.55, -46.63, 'America/Sao_Paulo'],
  ['Rio de Janeiro', 'BR', -22.91, -43.17, 'America/Sao_Paulo'],
  ['Luanda', 'AO', -8.84, 13.23, 'Africa/Luanda'],
  ['Maputo', 'MZ', -25.97, 32.58, 'Africa/Maputo'],
  ['Praia', 'CV', 14.92, -23.51, 'Atlantic/Cape_Verde'],
  ['Bissau', 'GW', 11.86, -15.6, 'Africa/Bissau'],
  ['Díli', 'TL', -8.56, 125.57, 'Asia/Dili'],
  ['Macau', 'MO', 22.2, 113.55, 'Asia/Macau'],
  ['São Tomé', 'ST', 0.34, 6.73, 'Africa/Sao_Tome'],
  // More of the Portuguese-speaking world
  ['Chimoio', 'MZ', -19.12, 33.48, 'Africa/Maputo'],
  ['Pemba', 'MZ', -12.97, 40.52, 'Africa/Maputo'],
  ['Xai-Xai', 'MZ', -25.05, 33.64, 'Africa/Maputo'],
  ['Lichinga', 'MZ', -13.31, 35.24, 'Africa/Maputo'],
  ['Huambo', 'AO', -12.78, 15.74, 'Africa/Luanda'],
  ['Lubango', 'AO', -14.92, 13.49, 'Africa/Luanda'],
  ['Moçâmedes', 'AO', -15.2, 12.15, 'Africa/Luanda'],
  ['Cuíto', 'AO', -12.38, 16.94, 'Africa/Luanda'],
  ['Luena', 'AO', -11.78, 19.92, 'Africa/Luanda'],
  ['Menongue', 'AO', -14.66, 17.69, 'Africa/Luanda'],
  ['Uíge', 'AO', -7.61, 15.06, 'Africa/Luanda'],
  ['N’dalatando', 'AO', -9.3, 14.91, 'Africa/Luanda'],
  ['Saurimo', 'AO', -9.66, 20.39, 'Africa/Luanda'],
  ['Sumbe', 'AO', -11.21, 13.84, 'Africa/Luanda'],
  ['Mbanza Congo', 'AO', -6.27, 14.25, 'Africa/Luanda'],
  ['Soyo', 'AO', -6.13, 12.37, 'Africa/Luanda'],
  ['Camacupa', 'AO', -12.02, 17.48, 'Africa/Luanda'],
  ['Ondjiva', 'AO', -17.07, 15.73, 'Africa/Luanda'],
  ['Pangim', 'IN', 15.5, 73.83, 'Asia/Kolkata'],
  ['Damão', 'IN', 20.41, 72.83, 'Asia/Kolkata'],
  ['Margão', 'IN', 15.27, 73.96, 'Asia/Kolkata'],
  ['Cochim', 'IN', 9.97, 76.28, 'Asia/Kolkata'],
  ['Calecute', 'IN', 11.25, 75.78, 'Asia/Kolkata'],
  ['Malaca', 'MY', 2.19, 102.25, 'Asia/Kuala_Lumpur'],
  // Europe
  ['Basileia', 'CH', 47.56, 7.59, 'Europe/Zurich'],
  ['Lausana', 'CH', 46.52, 6.63, 'Europe/Zurich'],
  ['Lucerna', 'CH', 47.05, 8.31, 'Europe/Zurich'],
  ['Gante', 'BE', 51.05, 3.72, 'Europe/Brussels'],
  ['Bruges', 'BE', 51.21, 3.22, 'Europe/Brussels'],
  ['Lovaina', 'BE', 50.88, 4.7, 'Europe/Brussels'],
  ['Liège', 'BE', 50.63, 5.57, 'Europe/Brussels'],
  ['Marselha', 'FR', 43.3, 5.37, 'Europe/Paris'],
  ['Lião', 'FR', 45.76, 4.84, 'Europe/Paris'],
  ['Bordéus', 'FR', 44.84, -0.58, 'Europe/Paris'],
  ['Estrasburgo', 'FR', 48.58, 7.75, 'Europe/Paris'],
  ['Mónaco', 'MC', 43.73, 7.42, 'Europe/Monaco'],
  ['Andorra-a-Velha', 'AD', 42.51, 1.52, 'Europe/Andorra'],
  ['Saragoça', 'ES', 41.65, -0.88, 'Europe/Madrid'],
  ['Valência', 'ES', 39.47, -0.38, 'Europe/Madrid'],
  ['Córdova', 'ES', 37.89, -4.78, 'Europe/Madrid'],
  ['Cádis', 'ES', 36.53, -6.29, 'Europe/Madrid'],
  ['Corunha', 'ES', 43.37, -8.4, 'Europe/Madrid'],
  ['Bilbau', 'ES', 43.26, -2.93, 'Europe/Madrid'],
  ['Estugarda', 'DE', 48.78, 9.18, 'Europe/Berlin'],
  ['Nuremberga', 'DE', 49.45, 11.08, 'Europe/Berlin'],
  ['Hanôver', 'DE', 52.37, 9.73, 'Europe/Berlin'],
  ['Dresda', 'DE', 51.05, 13.74, 'Europe/Berlin'],
  ['Bona', 'DE', 50.73, 7.1, 'Europe/Berlin'],
  ['Salzburgo', 'AT', 47.8, 13.04, 'Europe/Vienna'],
  ['Génova', 'IT', 44.41, 8.93, 'Europe/Rome'],
  ['Bolonha', 'IT', 44.49, 11.34, 'Europe/Rome'],
  ['Pádua', 'IT', 45.41, 11.88, 'Europe/Rome'],
  ['Mântua', 'IT', 45.16, 10.79, 'Europe/Rome'],
  ['Cidade do Vaticano', 'VA', 41.9, 12.45, 'Europe/Vatican'],
  ['Salónica', 'GR', 40.64, 22.94, 'Europe/Athens'],
  ['Nicósia', 'CY', 35.17, 33.36, 'Asia/Nicosia'],
  ['Sófia', 'BG', 42.7, 23.32, 'Europe/Sofia'],
  ['Belgrado', 'RS', 44.8, 20.47, 'Europe/Belgrade'],
  ['Zagrebe', 'HR', 45.81, 15.98, 'Europe/Zagreb'],
  ['Liubliana', 'SI', 46.05, 14.51, 'Europe/Ljubljana'],
  ['Gotemburgo', 'SE', 57.71, 11.97, 'Europe/Stockholm'],
  ['Reiquiavique', 'IS', 64.14, -21.9, 'Atlantic/Reykjavik'],
  ['Taline', 'EE', 59.44, 24.75, 'Europe/Tallinn'],
  ['Vílnius', 'LT', 54.69, 25.28, 'Europe/Vilnius'],
  ['Minsque', 'BY', 53.9, 27.57, 'Europe/Minsk'],
  ['Quixinau', 'MD', 47.01, 28.86, 'Europe/Chisinau'],
  ['Kiev', 'UA', 50.45, 30.52, 'Europe/Kyiv'],
  ['Istambul', 'TR', 41.01, 28.95, 'Europe/Istanbul'],
  ['Ancara', 'TR', 39.92, 32.85, 'Europe/Istanbul'],
  ['Esmirna', 'TR', 38.42, 27.14, 'Europe/Istanbul'],
  // Africa and the Middle East
  ['Tânger', 'MA', 35.77, -5.8, 'Africa/Casablanca'],
  ['Fez', 'MA', 34.03, -5.0, 'Africa/Casablanca'],
  ['Trípoli', 'LY', 32.89, 13.19, 'Africa/Tripoli'],
  ['Cartum', 'SD', 15.55, 32.53, 'Africa/Khartoum'],
  ['Adis Abeba', 'ET', 9.02, 38.75, 'Africa/Addis_Ababa'],
  ['Nairóbi', 'KE', -1.29, 36.82, 'Africa/Nairobi'],
  ['Mogadíscio', 'SO', 2.04, 45.34, 'Africa/Mogadishu'],
  ['Dacar', 'SN', 14.69, -17.44, 'Africa/Dakar'],
  ['Acra', 'GH', 5.56, -0.2, 'Africa/Accra'],
  ['Conacri', 'GN', 9.54, -13.68, 'Africa/Conakry'],
  ['Lusaca', 'ZM', -15.41, 28.28, 'Africa/Lusaka'],
  ['Jerusalém', 'IL', 31.77, 35.22, 'Asia/Jerusalem'],
  ['Telavive', 'IL', 32.08, 34.78, 'Asia/Jerusalem'],
  ['Beirute', 'LB', 33.89, 35.5, 'Asia/Beirut'],
  ['Damasco', 'SY', 33.51, 36.29, 'Asia/Damascus'],
  ['Amã', 'JO', 31.95, 35.93, 'Asia/Amman'],
  ['Bagdade', 'IQ', 33.34, 44.4, 'Asia/Baghdad'],
  ['Teerão', 'IR', 35.69, 51.42, 'Asia/Tehran'],
  ['Riade', 'SA', 24.69, 46.72, 'Asia/Riyadh'],
  ['Meca', 'SA', 21.43, 39.83, 'Asia/Riyadh'],
  ['Cabul', 'AF', 34.53, 69.17, 'Asia/Kabul'],
  // Asia and Oceania
  ['Cantão', 'CN', 23.12, 113.25, 'Asia/Shanghai'],
  ['Nanquim', 'CN', 32.06, 118.78, 'Asia/Shanghai'],
  ['Taipé', 'TW', 25.05, 121.53, 'Asia/Taipei'],
  ['Quioto', 'JP', 35.02, 135.75, 'Asia/Tokyo'],
  ['Hiroxima', 'JP', 34.4, 132.46, 'Asia/Tokyo'],
  ['Osaka', 'JP', 34.69, 135.5, 'Asia/Tokyo'],
  ['Ulã Bator', 'MN', 47.91, 106.88, 'Asia/Ulaanbaatar'],
  ['Deli', 'IN', 28.65, 77.23, 'Asia/Kolkata'],
  ['Calcutá', 'IN', 22.56, 88.36, 'Asia/Kolkata'],
  ['Carachi', 'PK', 24.86, 67.01, 'Asia/Karachi'],
  ['Daca', 'BD', 23.71, 90.41, 'Asia/Dhaka'],
  ['Catmandu', 'NP', 27.7, 85.32, 'Asia/Kathmandu'],
  ['Banguecoque', 'TH', 13.75, 100.5, 'Asia/Bangkok'],
  ['Hanói', 'VN', 21.02, 105.84, 'Asia/Ho_Chi_Minh'],
  ['Cidade de Ho Chi Minh', 'VN', 10.82, 106.63, 'Asia/Ho_Chi_Minh'],
  ['Singapura', 'SG', 1.29, 103.85, 'Asia/Singapore'],
  ['Jacarta', 'ID', -6.21, 106.85, 'Asia/Jakarta'],
  ['Camberra', 'AU', -35.28, 149.13, 'Australia/Sydney'],
  ['Sydney', 'AU', -33.87, 151.21, 'Australia/Sydney'],
  // The Americas
  ['Washington', 'US', 38.9, -77.04, 'America/New_York'],
  ['Quebeque', 'CA', 46.81, -71.21, 'America/Toronto'],
  ['Otava', 'CA', 45.42, -75.7, 'America/Toronto'],
  ['Montreal', 'CA', 45.51, -73.59, 'America/Toronto'],
  ['Cidade da Guatemala', 'GT', 14.63, -90.51, 'America/Guatemala'],
  ['Cidade do Panamá', 'PA', 8.99, -79.52, 'America/Panama'],
  ['Montevideu', 'UY', -34.9, -56.19, 'America/Montevideo'],
  ['Assunção', 'PY', -25.29, -57.65, 'America/Asuncion'],
];

/**
 * Names shared with a bigger city elsewhere. The rule is "most populous first" within a rank,
 * so the namesake leads and the city meant comes right after it.
 */
const BIGGER_NAMESAKE: Record<string, string> = { Valência: 'VE' };

describe('searchCities: Portuguese names', () => {
  it.each(PORTUGUESE_NAMES)('%s (%s)', (name, country, lat, lon, tz) => {
    const hits = searchCities(name);
    const position = hits.findIndex((candidate) => candidate.country === country);
    const namesake = BIGGER_NAMESAKE[name];
    if (namesake === undefined) {
      expect(position).toBe(0);
    } else {
      expect(position).toBe(1);
      expect(hits[0]!.country).toBe(namesake);
      expect(hits[0]!.population).toBeGreaterThan(hits[1]!.population);
    }
    const hit = hits[position]!;
    expect(hit.name).toBe(name);
    expect(hit.label.startsWith(`${name}, `)).toBe(true);
    expect(Math.abs(hit.lat - lat), 'latitude').toBeLessThan(0.3);
    expect(Math.abs(hit.lon - lon), 'longitude').toBeLessThan(0.3);
    expect(hit.tz).toBe(tz);
  });

  it('finds them without accents, in capitals and with stray spaces', () => {
    // One name in sixteen: every search scans the whole index, and the point is the folding.
    const sample = PORTUGUESE_NAMES.filter((_, i) => i % 16 === 0).map(([name]) => name);
    expect(sample.length).toBeGreaterThan(10);
    for (const name of [...sample, 'São Petersburgo', 'Évora', 'Cidade do México']) {
      const expected = searchCities(name).map((hit) => hit.id);
      expect(expected.length).toBeGreaterThan(0);
      for (const variant of [fold(name), name.toUpperCase(), `  ${name.replace(/ /g, '   ')} `]) {
        expect(searchCities(variant).map((hit) => hit.id), variant).toEqual(expected);
      }
    }
  });

  it('still answers to the name the data uses, and to other common spellings', () => {
    const same: Array<[string, string]> = [
      ['Lisbon', 'Lisboa'],
      ['London', 'Londres'],
      ['New York', 'Nova Iorque'],
      ['New York City', 'Nova Iorque'],
      ['Nova York', 'Nova Iorque'],
      ['Köln', 'Colónia'],
      ['koln', 'Colónia'],
      ['Cologne', 'Colónia'],
      ['Genève', 'Genebra'],
      ['Geneva', 'Genebra'],
      ['München', 'Munique'],
      ['Munich', 'Munique'],
      ['Moscou', 'Moscovo'],
      ['Amsterdã', 'Amesterdão'],
      ['Frankfurt', 'Francoforte'],
      ['Den Haag', 'Haia'],
      ['Firenze', 'Florença'],
      ['Bombay', 'Bombaim'],
      ['Kyiv', 'Kiev'],
      ['Dili', 'Díli'],
      ['Rio', 'Rio de Janeiro'],
      ['Washington, D.C.', 'Washington'],
      ['Sidney', 'Sydney'],
    ];
    for (const [query, name] of same) expect(first(query).name, query).toBe(name);
  });

  it('knows the names that Portuguese-speaking cities had before independence', () => {
    const former: Array<[string, string, string]> = [
      ['Lourenço Marques', 'Maputo', 'MZ'],
      ['lourenco marques', 'Maputo', 'MZ'],
      ['Vila Pery', 'Chimoio', 'MZ'],
      ['Porto Amélia', 'Pemba', 'MZ'],
      ['João Belo', 'Xai-Xai', 'MZ'],
      ['Vila Cabral', 'Lichinga', 'MZ'],
      ['Nova Lisboa', 'Huambo', 'AO'],
      ['Sá da Bandeira', 'Lubango', 'AO'],
      ['Silva Porto', 'Cuíto', 'AO'],
      ['Serpa Pinto', 'Menongue', 'AO'],
      ['Henrique de Carvalho', 'Saurimo', 'AO'],
      ['Novo Redondo', 'Sumbe', 'AO'],
      ['General Machado', 'Camacupa', 'AO'],
      ['Namibe', 'Moçâmedes', 'AO'],
    ];
    for (const [query, name, country] of former) {
      const hit = first(query);
      expect(hit.name, query).toBe(name);
      expect(hit.country).toBe(country);
    }
    // Names shared with living cities elsewhere: the old name is among the results.
    expect(searchCities('Carmona').some((hit) => hit.name === 'Uíge')).toBe(true);
    expect(searchCities('Salazar').some((hit) => hit.name === 'N’dalatando')).toBe(true);
    // An old name only matches from its first letter: "Lisboa" does not bring up Huambo.
    expect(searchCities('Lisboa', 50).some((hit) => hit.name === 'Huambo')).toBe(false);
    expect(searchCities('nova lis')[0]!.name).toBe('Huambo');
  });

  it('ignores punctuation inside names', () => {
    expect(first("N'dalatando").name).toBe('N’dalatando');
    expect(first('ndalatando').name).toBe('N’dalatando');
    expect(first('xai xai').name).toBe('Xai-Xai');
    expect(first('Sao-Paulo').name).toBe('São Paulo');
    expect(first('andorra a velha').name).toBe('Andorra-a-Velha');
  });
});

describe('searchCities: ranking', () => {
  /** A name in plain letters: no accents, apostrophes dropped, other punctuation as a space. */
  const plain = (text: string): string =>
    fold(text)
      .replace(/['’‘`´ʻʼ"“”]/g, '')
      .replace(/ß/g, 'ss')
      .replace(/[øðđłıħ]/g, (letter) => ({ ø: 'o', ð: 'd', đ: 'd', ł: 'l', ı: 'i', ħ: 'h' })[letter] ?? letter)
      .replace(/æ/g, 'ae')
      .replace(/œ/g, 'oe')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const rankOfName = (name: string, query: string): number => {
    if (name === query) return 0;
    if (name.startsWith(query)) return 1;
    if (name.includes(` ${query}`)) return 2;
    if (name.includes(query)) return 3;
    return 4;
  };
  let namesInData: Map<number, string> | undefined;
  /** 0 exact, 1 prefix, 2 word prefix, 3 inside: the better of the name shown and the name in the data. */
  const rankOf = (hit: CityHit, query: string): number => {
    namesInData ??= new Map(loadDataset().map((city) => [city.cityId, city.name]));
    return Math.min(rankOfName(plain(hit.name), query), rankOfName(plain(namesInData.get(hit.id) ?? ''), query));
  };

  it.each(['vila nova', 'santa mar', 'braga', 'york', 'berg', 'ana', 'ton'])(
    'orders "%s" exact > prefix > word prefix > inside, most populous first',
    (query) => {
      const hits = searchCities(query, 50);
      expect(hits.length).toBeGreaterThan(3);
      const ranks = hits.map((hit) => rankOf(hit, query));
      expect(ranks.every((rank) => rank < 4)).toBe(true);
      for (let i = 1; i < hits.length; i += 1) {
        expect(ranks[i]!).toBeGreaterThanOrEqual(ranks[i - 1]!);
        if (ranks[i] === ranks[i - 1]) expect(hits[i]!.population).toBeLessThanOrEqual(hits[i - 1]!.population);
      }
    },
  );

  it('shows all four ranks for a query that has them', () => {
    const hits = searchCities('york', 50);
    const ranks = hits.map((hit) => rankOf(hit, 'york'));
    expect(ranks).toContain(0);
    expect(ranks).toContain(1);
    expect(ranks).toContain(2);
    expect(Math.max(...ranks)).toBeLessThanOrEqual(3);
    expect(hits[0]!.name).toBe('York');
    // Word prefix: "New York City", shown under its Portuguese name.
    expect(hits.some((hit) => hit.name === 'Nova Iorque')).toBe(true);
    // Inside a word: "isbo" is in the middle of "Lisboa".
    expect(searchCities('isbo', 50).some((hit) => hit.name === 'Lisboa')).toBe(true);
  });

  it('puts an exact small place before a bigger place that merely starts with the query', () => {
    const hits = searchCities('Porto');
    expect(hits[0]).toMatchObject({ name: 'Porto', country: 'PT' });
    const alegre = searchCities('Porto', 50).findIndex((hit) => hit.name === 'Porto Alegre');
    const lastExact = searchCities('Porto', 50).map((hit) => fold(hit.name)).lastIndexOf('porto');
    expect(alegre).toBeGreaterThan(lastExact);
    expect(searchCities('porto al')[0]!.name).toBe('Porto Alegre');
  });

  it('is the same list whatever the case or accents of the query', () => {
    const ids = (query: string) => searchCities(query, 20).map((hit) => hit.id);
    expect(ids('SÃO JOÃO')).toEqual(ids('sao joao'));
    expect(ids('Évora')).toEqual(ids('evora'));
    expect(ids('zürich')).toEqual(ids('ZURICH'));
  });

  it('respects the limit: 8 by default', () => {
    expect(searchCities('san')).toHaveLength(8);
    expect(searchCities('san', 3)).toHaveLength(3);
    expect(searchCities('san', 1)).toHaveLength(1);
    expect(searchCities('san', 20)).toHaveLength(20);
    expect(searchCities('san', 0)).toEqual([]);
    expect(searchCities('san', -5)).toEqual([]);
    expect(searchCities('san', 1000).length).toBeLessThanOrEqual(50);
    expect(searchCities('san', 3)).toEqual(searchCities('san', 8).slice(0, 3));
  });

  it('returns nothing for queries shorter than two letters, or with no match', () => {
    for (const query of ['', ' ', 'a', ' a ', 'é', '-', ',,', '. ', 'L']) expect(searchCities(query)).toEqual([]);
    expect(searchCities('qqqqzzzz')).toEqual([]);
    expect(searchCities('li').length).toBeGreaterThan(0);
    // Not a string at all (a missing query parameter, say).
    expect(searchCities(undefined as unknown as string)).toEqual([]);
    expect(searchCities(null as unknown as string)).toEqual([]);
  });
});

describe('searchCities: labels', () => {
  const ambiguous = [
    'lagoa',
    'santa cruz',
    'calheta',
    'san fernando',
    'springfield',
    'santa maria',
    'sao joao',
    'victoria',
    'san antonio',
    'washington',
    'newport',
    'richmond',
    'santo antonio',
    'bom jesus',
    'la paz',
    'san jose',
  ];

  it('never repeats a label within one list', () => {
    for (const query of ambiguous) {
      for (const limit of [8, 50]) {
        const labels = searchCities(query, limit).map((hit) => hit.label);
        expect(labels.length).toBeGreaterThan(1);
        expect(new Set(labels).size, `${query}: ${labels.join(' | ')}`).toBe(labels.length);
      }
    }
  });

  it('names the region where a country has two places of the same name', () => {
    const lagoa = searchCities('lagoa').map((hit) => hit.label);
    expect(lagoa).toContain('Lagoa, Açores, Portugal');
    expect(lagoa).toContain('Lagoa, Faro, Portugal');
    const valenca = searchCities('Valença').map((hit) => hit.label);
    expect(valenca).toContain('Valença, Bahia, Brasil');
    expect(valenca).toContain('Valença, Rio de Janeiro, Brasil');
    expect(valenca).toContain('Valença, Portugal');
    const springfield = searchCities('springfield').map((hit) => hit.label);
    expect(springfield).toContain('Springfield, IL, Estados Unidos');
    expect(springfield).toContain('Springfield, MA, Estados Unidos');
    // Wales has two Newports: the region is not enough, the size is added.
    const newport = searchCities('newport', 50).map((hit) => hit.label);
    expect(newport).toContain('Newport, País de Gales, Reino Unido (306 844 hab.)');
    expect(newport).toContain('Newport, RI, Estados Unidos');
    // The region is part of the name of such a place, not of one particular list.
    expect(searchCities('Lagoa, Açores')[0]!.label).toBe('Lagoa, Açores, Portugal');
    expect(searchCities('springfield', 1)[0]!.label).toMatch(/^Springfield, [A-Z]{2}, Estados Unidos$/);
  });

  it('falls back to the population where it has no region names', () => {
    const labels = searchCities('san fernando', 50).map((hit) => hit.label);
    const philippines = labels.filter((label) => label.startsWith('San Fernando, Filipinas'));
    expect(philippines.length).toBeGreaterThan(1);
    for (const label of philippines) expect(label).toMatch(/^San Fernando, Filipinas \((\d{1,3}( \d{3})* hab\.|\d+,\d\d° [NS], \d+,\d\d° [EO])\)$/);
  });

  it('keeps plain labels plain', () => {
    expect(first('Lisboa').label).toBe('Lisboa, Portugal');
    expect(first('Macau').label).toBe('Macau, Macau');
    expect(first('Hong Kong').label).toBe('Hong Kong, Hong Kong');
    expect(first('Abidjan').countryName).toBe('Costa do Marfim');
    expect(first('Praia').label).toBe('Praia, Cabo Verde');
    expect(first('Bissau').label).toBe('Bissau, Guiné-Bissau');
    expect(first('Díli').label).toBe('Díli, Timor-Leste');
    expect(first('Maputo').label).toBe('Maputo, Moçambique');
    expect(first('Berlim').label).toBe('Berlim, Alemanha');
    expect(first('Genebra').label).toBe('Genebra, Suíça');
  });

  it('finds a place again from its own label, whole or half-typed', () => {
    // The form puts the chosen label back into the search box.
    const queries = ['Lisboa', 'lagoa', 'springfield', 'Valença', 'Nova Iorque'];
    let checked = 0;
    for (const query of queries) {
      for (const hit of searchCities(query)) {
        if (hit.label.includes('(')) continue; // size or position detail is not a search term
        expect(first(hit.label).id, hit.label).toBe(hit.id);
        expect(first(hit.label.slice(0, -1)).id, hit.label.slice(0, -1)).toBe(hit.id);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(15);
  });

  it('understands a region or country after a comma, in Portuguese or English', () => {
    expect(first('Lisboa, Portugal')).toMatchObject({ name: 'Lisboa', country: 'PT' });
    expect(first('Lisboa,')).toMatchObject({ name: 'Lisboa', country: 'PT' });
    expect(first('Paris, França')).toMatchObject({ name: 'Paris', country: 'FR' });
    expect(first('Paris, France')).toMatchObject({ name: 'Paris', country: 'FR' });
    expect(first('Paris, TX').label).toBe('Paris, TX, Estados Unidos');
    expect(first('Paris, Estados Unidos').country).toBe('US');
    expect(first('Lagoa, Faro').tz).toBe('Europe/Lisbon');
    expect(first('Lagoa, Açores').tz).toBe('Atlantic/Azores');
    expect(first('Santa Cruz, Madeira').tz).toBe('Atlantic/Madeira');
    expect(first('Valença, Portugal').country).toBe('PT');
    expect(first('Valença, Bahia').label).toBe('Valença, Bahia, Brasil');
    expect(first('San Fernando, Espanha').country).toBe('ES');
    // A comma that belongs to the name, and a qualifier that means nothing.
    expect(first('Washington, D.C.').label).toBe('Washington, DC, Estados Unidos');
    expect(first('Paris, Zzzz')).toMatchObject({ name: 'Paris', country: 'FR' });
    // Detail in brackets is ignored, closed or not.
    expect(first('San Fernando, Filipinas (251 248 hab.)').country).toBe('PH');
    expect(first('Lisboa, Portugal (').name).toBe('Lisboa');
  });
});

describe('time zones', () => {
  let dataset: DatasetCity[];
  let rawLookup: (lat: number, lon: number) => string;

  beforeAll(() => {
    searchCities('Lisboa'); // make sure the index was built by the module itself
    dataset = nodeRequire('all-the-cities') as DatasetCity[];
    rawLookup = nodeRequire('@photostructure/tz-lookup') as (lat: number, lon: number) => string;
  });

  it('tzFor(38.72, -9.14) is Europe/Lisbon', () => {
    expect(tzFor(38.72, -9.14)).toBe('Europe/Lisbon');
  });

  it('knows a few places around the world', () => {
    const places: Array<[number, number, string]> = [
      [41.15, -8.61, 'Europe/Lisbon'],
      [32.65, -16.91, 'Atlantic/Madeira'],
      [37.74, -25.67, 'Atlantic/Azores'],
      [-23.55, -46.63, 'America/Sao_Paulo'],
      [-3.1, -60.02, 'America/Manaus'],
      [-8.84, 13.23, 'Africa/Luanda'],
      [-25.97, 32.58, 'Africa/Maputo'],
      [14.92, -23.51, 'Atlantic/Cape_Verde'],
      [22.2, 113.55, 'Asia/Macau'],
      [51.51, -0.13, 'Europe/London'],
      [48.86, 2.35, 'Europe/Paris'],
      [40.42, -3.7, 'Europe/Madrid'],
      [40.71, -74.01, 'America/New_York'],
      [34.05, -118.24, 'America/Los_Angeles'],
      [35.69, 139.69, 'Asia/Tokyo'],
      [-33.87, 151.21, 'Australia/Sydney'],
      [28.61, 77.21, 'Asia/Kolkata'],
    ];
    for (const [lat, lon, tz] of places) expect(tzFor(lat, lon), `${lat}, ${lon}`).toBe(tz);
  });

  it('agrees with the zone of every search result', () => {
    for (const query of ['Lisboa', 'Valença', 'Moura', 'Díli', 'san', 'porto', 'santa cruz', 'new', 'saint', 'al']) {
      for (const hit of searchCities(query, 50)) {
        expect(tzFor(hit.lat, hit.lon), hit.label).toBe(hit.tz);
        // Also when a client has rounded the coordinates to four decimals.
        expect(tzFor(Math.round(hit.lat * 1e4) / 1e4, Math.round(hit.lon * 1e4) / 1e4), hit.label).toBe(hit.tz);
      }
    }
  });

  it('does not hand Portuguese border towns to Spain, nor Díli to Indonesia', () => {
    // What tz-lookup alone answers for these places, and what they must get.
    const cases: Array<[name: string, country: string, raw: string, tz: string]> = [
      ['Valença', 'PT', 'Europe/Madrid', 'Europe/Lisbon'],
      ['Monção', 'PT', 'Europe/Madrid', 'Europe/Lisbon'],
      ['Moura', 'PT', 'Europe/Madrid', 'Europe/Lisbon'],
      ['Barrancos', 'PT', 'Europe/Madrid', 'Europe/Lisbon'],
      ['Mourão', 'PT', 'Europe/Madrid', 'Europe/Lisbon'],
      ['Alcoutim', 'PT', 'Europe/Madrid', 'Europe/Lisbon'],
      ['Olivenza', 'ES', 'Europe/Lisbon', 'Europe/Madrid'],
      ['Fuentes de Oñoro', 'ES', 'Europe/Lisbon', 'Europe/Madrid'],
      ['Dili', 'TL', 'Asia/Makassar', 'Asia/Dili'],
      ['Maliana', 'TL', 'Asia/Makassar', 'Asia/Dili'],
      ['Bissorã', 'GW', 'Africa/Dakar', 'Africa/Bissau'],
      ['Chuí', 'BR', 'America/Montevideo', 'America/Sao_Paulo'],
      ['Plácido de Castro', 'BR', 'America/La_Paz', 'America/Rio_Branco'],
      ['Delémont', 'CH', 'Europe/Paris', 'Europe/Zurich'],
      ['Echternach', 'LU', 'Europe/Berlin', 'Europe/Luxembourg'],
      ['Gjirokastër', 'AL', 'Europe/Athens', 'Europe/Tirane'],
      ['Changuinola', 'PA', 'America/Costa_Rica', 'America/Panama'],
      ['Holguín', 'CU', 'America/Nassau', 'America/Havana'],
    ];
    for (const [name, country, raw, tz] of cases) {
      const city = dataset.filter((c) => c.name === name && c.country === country).sort((a, b) => b.population - a.population)[0];
      expect(city, `${name} is in the dataset`).toBeDefined();
      const [lon, lat] = city!.loc.coordinates;
      expect(rawLookup(lat, lon), `tz-lookup alone for ${name}`).toBe(raw);
      expect(tzFor(lat, lon), name).toBe(tz);
      const hit = searchCities(`${name}, ${country}`, 50).find((h) => h.id === city!.cityId);
      expect(hit?.tz, `search result for ${name}`).toBe(tz);
    }
  });

  it('gives every Portuguese place the zone of its district or islands', () => {
    const portugal = dataset.filter((city) => city.country === 'PT');
    expect(portugal.length).toBeGreaterThan(800);
    const wrong: string[] = [];
    let correctedFromRaw = 0;
    for (const city of portugal) {
      const [lon, lat] = city.loc.coordinates;
      const expected = city.adminCode === '10' ? 'Atlantic/Madeira' : city.adminCode === '23' ? 'Atlantic/Azores' : 'Europe/Lisbon';
      if (tzFor(lat, lon) !== expected) wrong.push(`${city.name} (${city.adminCode}): ${tzFor(lat, lon)}`);
      if (rawLookup(lat, lon) !== expected) correctedFromRaw += 1;
    }
    expect(wrong).toEqual([]);
    expect(correctedFromRaw).toBe(8); // the eight border towns that tz-lookup places in Spain
  });

  /** The most populous place of that name in that country (and state, if given). */
  const find = (name: string, country: string, admin?: string): DatasetCity => {
    const found = dataset
      .filter((city) => city.name === name && city.country === country && (admin === undefined || city.adminCode === admin))
      .sort((a, b) => b.population - a.population)[0];
    expect(found, `${name} (${country}) is in the dataset`).toBeDefined();
    return found!;
  };
  const zone = (city: DatasetCity): string => tzFor(city.loc.coordinates[1], city.loc.coordinates[0]);
  const rawZone = (city: DatasetCity): string => rawLookup(city.loc.coordinates[1], city.loc.coordinates[0]);

  /** Counts the places of a country whose zone is not one of their state's, after and before correction. */
  const againstStates = (country: string, states: Record<string, string[]>) => {
    const wrong: string[] = [];
    let total = 0;
    let wrongBefore = 0;
    for (const city of dataset) {
      if (city.country !== country) continue;
      const allowed = states[city.adminCode];
      if (!allowed) continue;
      total += 1;
      if (!allowed.includes(zone(city))) wrong.push(`${city.name} (${city.adminCode}): ${zone(city)}`);
      if (!allowed.includes(rawZone(city))) wrongBefore += 1;
    }
    return { total, wrong, wrongBefore };
  };

  it('keeps every Brazilian place in the zone of its state', () => {
    // The tz database's description of its Brazilian zones, by GeoNames state code.
    const brasilia = ['America/Sao_Paulo'];
    const northeast = ['America/Fortaleza'];
    const states: Record<string, string[]> = {
      '01': ['America/Rio_Branco'],
      '02': ['America/Maceio'],
      '03': ['America/Belem'],
      '04': ['America/Manaus', 'America/Eirunepe'],
      '05': ['America/Bahia'],
      '06': northeast,
      '07': brasilia,
      '08': brasilia,
      '11': ['America/Campo_Grande'],
      '13': northeast,
      '14': ['America/Cuiaba'],
      '15': brasilia,
      '16': ['America/Belem', 'America/Santarem'],
      '17': northeast,
      '18': brasilia,
      '20': northeast,
      '21': brasilia,
      '22': northeast,
      '23': brasilia,
      '24': ['America/Porto_Velho'],
      '25': ['America/Boa_Vista'],
      '26': brasilia,
      '27': brasilia,
      '28': ['America/Maceio'],
      '29': brasilia,
      '30': ['America/Recife', 'America/Noronha'],
      '31': ['America/Araguaina'],
    };
    const brazil = againstStates('BR', states);
    expect(brazil.total).toBe(dataset.filter((city) => city.country === 'BR').length);
    expect(brazil.total).toBeGreaterThan(2000);
    expect(brazil.wrong).toEqual([]);
    expect(brazil.wrongBefore).toBeGreaterThanOrEqual(54); // what tz-lookup alone gets wrong

    // An hour off the whole year if left alone: Mato Grosso do Sul is not on Brasília time.
    const paranaiba = find('Paranaíba', 'BR');
    expect(rawZone(paranaiba)).toBe('America/Sao_Paulo');
    expect(zone(paranaiba)).toBe('America/Campo_Grande');
    expect(zone(find('Bragança', 'BR'))).toBe('America/Belem');
    expect(zone(find('Mucuri', 'BR'))).toBe('America/Bahia');
    expect(zone(find('Extrema', 'BR', '24'))).toBe('America/Porto_Velho');
    expect(zone(find('Santarém', 'BR'))).toBe('America/Santarem');
    expect(zone(find('Tabatinga', 'BR', '04'))).toBe('America/Eirunepe');
    expect(zone(find('Manaus', 'BR'))).toBe('America/Manaus');
    expect(zone(find('Recife', 'BR'))).toBe('America/Recife');
    expect(zone(find('Salvador', 'BR'))).toBe('America/Bahia');
    expect(zone(find('Brasília', 'BR'))).toBe('America/Sao_Paulo');
  });

  it('keeps Australian and American places in a zone of their state', () => {
    const australia = againstStates('AU', {
      '01': ['Australia/Sydney'],
      '02': ['Australia/Sydney', 'Australia/Broken_Hill', 'Australia/Lord_Howe'],
      '03': ['Australia/Darwin'],
      '04': ['Australia/Brisbane', 'Australia/Lindeman'],
      '05': ['Australia/Adelaide'],
      '06': ['Australia/Hobart'],
      '07': ['Australia/Melbourne'],
      '08': ['Australia/Perth', 'Australia/Eucla'],
    });
    expect(australia.total).toBeGreaterThan(3000);
    expect(australia.wrong).toEqual([]);
    expect(australia.wrongBefore).toBeGreaterThanOrEqual(19);
    // Queensland has no summer time: Sydney's zone would be an hour off half the year.
    expect(rawZone(find('Coolangatta', 'AU'))).toBe('Australia/Sydney');
    expect(zone(find('Coolangatta', 'AU'))).toBe('Australia/Brisbane');
    expect(zone(find('Broken Hill', 'AU'))).toBe('Australia/Broken_Hill');

    // Only the states that lie wholly in one zone.
    const one = (zoneName: string, codes: string): Array<[string, string[]]> => codes.split(' ').map((code) => [code, [zoneName]]);
    const america = againstStates(
      'US',
      Object.fromEntries([
        ...one('America/New_York', 'CT DC DE GA MA MD ME NC NH NJ NY OH PA RI SC VA VT WV'),
        ...one('America/Chicago', 'AR IA IL LA MN MO MS OK WI'),
        ...one('America/Denver', 'CO MT NM UT WY'),
        ...one('America/Los_Angeles', 'CA WA'),
        ...one('Pacific/Honolulu', 'HI'),
      ]),
    );
    expect(america.total).toBeGreaterThan(9000);
    expect(america.wrong).toEqual([]);
    expect(america.wrongBefore).toBeGreaterThanOrEqual(25);
    // Arizona keeps winter time all year; Yuma came back as Pacific.
    expect(rawZone(find('Yuma', 'US', 'AZ'))).toBe('America/Los_Angeles');
    expect(zone(find('Yuma', 'US', 'AZ'))).toBe('America/Phoenix');
    expect(zone(find('Granger', 'US', 'IN'))).toBe('America/Indiana/Indianapolis');
    expect(zone(find('Kellogg', 'US', 'ID'))).toBe('America/Los_Angeles');
    // Real exceptions to their state are left as they are.
    expect(zone(find('Phenix City', 'US', 'AL'))).toBe('America/New_York');
    expect(zone(find('West Wendover', 'US', 'NV'))).toBe('America/Denver');
    expect(zone(find('El Paso', 'US', 'TX'))).toBe('America/Denver');
  });

  it('gives Nicosia the zone of the Republic of Cyprus', () => {
    expect(rawZone(find('Nicosia', 'CY'))).toBe('Asia/Famagusta');
    expect(zone(find('Nicosia', 'CY'))).toBe('Asia/Nicosia');
    expect(first('Nicósia').tz).toBe('Asia/Nicosia');
    expect(zone(find('Famagusta', 'CY'))).toBe('Asia/Famagusta');
    expect(zone(find('Limassol', 'CY'))).toBe('Asia/Nicosia');
  });

  it('gives every city in the dataset a zone of its own country that the runtime accepts', () => {
    type LocaleZones = { getTimeZones?: () => string[]; timeZones?: string[] };
    const zonesOf = new Map<string, Set<string>>();
    const canonical = (zone: string) => new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
    const canonicalOf = new Map<string, string>();
    const canon = (zone: string) => {
      if (!canonicalOf.has(zone)) canonicalOf.set(zone, canonical(zone)); // throws on a name Intl rejects
      return canonicalOf.get(zone)!;
    };

    let corrected = 0;
    let unchecked = 0;
    const foreign: string[] = [];
    for (const city of dataset) {
      const [lon, lat] = city.loc.coordinates;
      const tz = tzFor(lat, lon);
      if (tz !== rawLookup(lat, lon)) corrected += 1;
      let zones = zonesOf.get(city.country);
      if (!zones) {
        const locale = new Intl.Locale(`und-${city.country}`) as unknown as LocaleZones;
        const list = (typeof locale.getTimeZones === 'function' ? locale.getTimeZones() : locale.timeZones) ?? [];
        zones = new Set(list.map(canon));
        zonesOf.set(city.country, zones);
      }
      if (zones.size === 0) unchecked += 1;
      else if (!zones.has(canon(tz))) foreign.push(`${city.name} (${city.country}): ${tz}`);
    }
    expect(foreign).toEqual([]);
    // Kosovo is the only country the runtime has no zone list for.
    expect(unchecked).toBeLessThan(100);
    // 2523 of the 135 233 cities needed correcting (1.9 %): 2400 for a foreign zone, 123 for
    // the zone of a neighbouring state.
    expect(corrected).toBeGreaterThan(2300);
    expect(corrected).toBeLessThan(2750);
    expect(canonicalOf.size).toBeGreaterThan(350);
  });

  it('answers at sea and at the edges of the map, and rejects what is not on it', () => {
    expect(tzFor(0, -30)).toBe('Etc/GMT+2');
    for (const [lat, lon] of [
      [90, 0],
      [-90, 0],
      [0, 180],
      [0, -180],
      [90, 180],
      [-90, -180],
      [0, 0],
    ] as const) {
      const tz = tzFor(lat, lon);
      expect(() => new Intl.DateTimeFormat('en-US', { timeZone: tz })).not.toThrow();
    }
    expect(() => tzFor(91, 0)).toThrow(RangeError);
    expect(() => tzFor(-90.01, 0)).toThrow(RangeError);
    expect(() => tzFor(0, 180.5)).toThrow(RangeError);
    expect(() => tzFor(Number.NaN, 0)).toThrow(RangeError);
    expect(() => tzFor(0, Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => tzFor('38.72' as unknown as number, -9.14)).toThrow(RangeError);
  });
});

describe('speed', () => {
  it('answers well under 50 ms once warm', () => {
    const queries = [
      'li', 'lisboa', 'porto', 'são paulo', 'san', 'santa maria', 'nova iorque', 'an', 'er', 'st', 'burg', 'zzzz',
      'Lagoa, Açores', 'vila nova de', 'München', 'Washington, D.C.',
    ];
    for (const query of queries) searchCities(query); // warm-up
    const times: number[] = [];
    for (const query of queries) {
      // The best of three runs, so that a pause of the machine is not taken for slowness.
      let best = Infinity;
      for (let run = 0; run < 3; run += 1) {
        const start = performance.now();
        searchCities(query);
        best = Math.min(best, performance.now() - start);
      }
      times.push(best);
    }
    const slowest = Math.max(...times);
    const mean = times.reduce((sum, t) => sum + t, 0) / times.length;
    expect(slowest).toBeLessThan(50);
    expect(mean).toBeLessThan(20);
  });
});
