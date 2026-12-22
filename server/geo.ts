// City search and time zones for the birth form. Node only.
//
// Data: all-the-cities (GeoNames places with more than 1000 inhabitants, about 135 000) and
// @photostructure/tz-lookup. Both are CommonJS and are loaded lazily, on the first call.
//
// Things found out about the data, and what this file does about them:
// - all-the-cities' `altName` is NOT a list of alternate names. It is GeoNames' "cc2"
//   (alternate country codes) and is empty for all but a handful of places. Portuguese
//   names therefore come from the table below.
// - tz-lookup is approximate by design (lossy compression): about 1 city in 50 gets a
//   zone that does not even belong to its country, e.g. Valença and Moura come back as
//   Europe/Madrid and Díli as Asia/Makassar, and near internal borders it mixes up the
//   zones of one country (54 of Brazil's 2032 places get a neighbouring state's zone).
//   A birth chart cast an hour off is wrong, so every city's zone is checked against the
//   zones of its country (the runtime's CLDR table), and in Brazil, Australia and the
//   United States against the zones of its state, and corrected when it disagrees.
//   See assignTimeZones().

import { createRequire } from 'node:module';

export interface CityHit {
  id: number;
  /** Portuguese name when there is one ("Lisboa", "Londres"), otherwise the name in the data. */
  name: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  /** Country name in European Portuguese. */
  countryName: string;
  /** "<name>, <countryName>", with a region or another detail added when two hits would read the same. */
  label: string;
  lat: number;
  lon: number;
  population: number;
  /** IANA time zone. */
  tz: string;
}

const nodeRequire = createRequire(import.meta.url);

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 50;
const MAX_QUERY_LENGTH = 200;

// ---------------------------------------------------------------------------------------
// Portuguese names
// ---------------------------------------------------------------------------------------

/**
 * [name shown, name in the data, country, ...other spellings that also find it].
 * The name shown is the European Portuguese one; the other spellings are search-only
 * (Brazilian forms, local names, names of the colonial period).
 */
type NameRow = readonly [shown: string, inData: string, country: string, ...alsoFoundAs: string[]];

const PORTUGUESE_NAMES: readonly NameRow[] = [
  // Portuguese-speaking places whose name in the data is not the Portuguese one, or that
  // people look for under an older name.
  ['Lisboa', 'Lisbon', 'PT'],
  ['Díli', 'Dili', 'TL'],
  ['Rio de Janeiro', 'Rio de Janeiro', 'BR', 'Rio'],
  ['Maputo', 'Maputo', 'MZ', 'Lourenço Marques'],
  ['Chimoio', 'Chimoio', 'MZ', 'Vila Pery'],
  ['Pemba', 'Pemba', 'MZ', 'Porto Amélia'],
  ['Xai-Xai', 'Xai-Xai', 'MZ', 'João Belo', 'Vila de João Belo'],
  ['Lichinga', 'Lichinga', 'MZ', 'Vila Cabral'],
  ['Huambo', 'Huambo', 'AO', 'Nova Lisboa'],
  ['Lubango', 'Lubango', 'AO', 'Sá da Bandeira'],
  ['Moçâmedes', 'Namibe', 'AO', 'Namibe'],
  ['Cuíto', 'Cuito', 'AO', 'Kuito', 'Silva Porto'],
  ['Luena', 'Luena', 'AO', 'Luso', 'Vila Luso'],
  ['Menongue', 'Menongue', 'AO', 'Serpa Pinto'],
  ['Uíge', 'Uíge', 'AO', 'Carmona'],
  ['N’dalatando', 'N’dalatando', 'AO', 'Salazar', 'Vila Salazar'],
  ['Saurimo', 'Saurimo', 'AO', 'Henrique de Carvalho'],
  ['Sumbe', 'Sumbe', 'AO', 'Novo Redondo'],
  ['Mbanza Congo', 'Mbanza Kongo', 'AO', 'São Salvador do Congo'],
  ['Soyo', 'Soio', 'AO', 'Santo António do Zaire'],
  ['Camacupa', 'Camacupa', 'AO', 'General Machado'],
  ['Ondjiva', 'Ondjiva', 'AO', 'Pereira de Eça', 'Vila Pereira de Eça'],
  ['Pangim', 'Panaji', 'IN', 'Panjim', 'Nova Goa'],
  ['Damão', 'Daman', 'IN'],
  ['Margão', 'Madgaon', 'IN'],
  ['Cochim', 'Cochin', 'IN', 'Kochi'],
  ['Calecute', 'Kozhikode', 'IN', 'Calicut'],
  ['Malaca', 'Malacca', 'MY', 'Melaka'],

  // Europe
  ['Londres', 'London', 'GB'],
  ['Edimburgo', 'Edinburgh', 'GB'],
  ['Dublim', 'Dublin', 'IE'],
  ['Genebra', 'Genève', 'CH', 'Geneva', 'Genf'],
  ['Zurique', 'Zürich', 'CH', 'Zuerich'],
  ['Berna', 'Bern', 'CH'],
  ['Basileia', 'Basel', 'CH', 'Bâle'],
  ['Lausana', 'Lausanne', 'CH'],
  ['Lucerna', 'Luzern', 'CH', 'Lucerne'],
  ['Bruxelas', 'Brussels', 'BE', 'Bruxelles', 'Brussel'],
  ['Antuérpia', 'Antwerpen', 'BE', 'Antwerp', 'Anvers'],
  ['Gante', 'Gent', 'BE', 'Ghent', 'Gand'],
  ['Bruges', 'Brugge', 'BE'],
  ['Lovaina', 'Leuven', 'BE', 'Louvain'],
  ['Liège', 'Liège', 'BE', 'Lieja'],
  ['Amesterdão', 'Amsterdam', 'NL', 'Amsterdã'],
  ['Roterdão', 'Rotterdam', 'NL', 'Roterdã'],
  ['Haia', 'The Hague', 'NL', 'Den Haag'],
  ['Luxemburgo', 'Luxembourg', 'LU'],
  ['Marselha', 'Marseille', 'FR'],
  ['Lião', 'Lyon', 'FR'],
  ['Bordéus', 'Bordeaux', 'FR'],
  ['Estrasburgo', 'Strasbourg', 'FR'],
  ['Mónaco', 'Monaco', 'MC'],
  ['Andorra-a-Velha', 'Andorra la Vella', 'AD'],
  ['Sevilha', 'Sevilla', 'ES', 'Seville'],
  ['Saragoça', 'Zaragoza', 'ES'],
  ['Valência', 'Valencia', 'ES'],
  ['Córdova', 'Córdoba', 'ES'],
  ['Cádis', 'Cadiz', 'ES'],
  ['Corunha', 'A Coruña', 'ES', 'La Coruña'],
  ['Bilbau', 'Bilbao', 'ES'],
  ['Berlim', 'Berlin', 'DE'],
  ['Munique', 'Munich', 'DE', 'München', 'Muenchen'],
  ['Colónia', 'Köln', 'DE', 'Cologne', 'Koeln'],
  ['Hamburgo', 'Hamburg', 'DE'],
  ['Francoforte', 'Frankfurt am Main', 'DE', 'Frankfurt', 'Francoforte do Meno'],
  ['Estugarda', 'Stuttgart', 'DE'],
  ['Nuremberga', 'Nürnberg', 'DE', 'Nuremberg', 'Nuernberg'],
  ['Hanôver', 'Hannover', 'DE', 'Hanover'],
  ['Dresda', 'Dresden', 'DE'],
  ['Bona', 'Bonn', 'DE'],
  ['Viena', 'Vienna', 'AT', 'Wien'],
  ['Salzburgo', 'Salzburg', 'AT'],
  ['Roma', 'Rome', 'IT'],
  ['Milão', 'Milan', 'IT', 'Milano'],
  ['Veneza', 'Venice', 'IT', 'Venezia'],
  ['Florença', 'Florence', 'IT', 'Firenze'],
  ['Nápoles', 'Naples', 'IT', 'Napoli'],
  ['Turim', 'Turin', 'IT', 'Torino'],
  ['Génova', 'Genoa', 'IT', 'Genova'],
  ['Bolonha', 'Bologna', 'IT'],
  ['Pádua', 'Padova', 'IT', 'Padua'],
  ['Mântua', 'Mantova', 'IT', 'Mantua'],
  ['Cidade do Vaticano', 'Vatican City', 'VA', 'Vaticano'],
  ['Atenas', 'Athens', 'GR'],
  ['Salónica', 'Thessaloníki', 'GR', 'Tessalónica', 'Thessaloniki'],
  ['Nicósia', 'Nicosia', 'CY'],
  ['Praga', 'Prague', 'CZ', 'Praha'],
  ['Varsóvia', 'Warsaw', 'PL', 'Warszawa'],
  ['Cracóvia', 'Kraków', 'PL', 'Cracow'],
  ['Budapeste', 'Budapest', 'HU'],
  ['Bucareste', 'Bucharest', 'RO', 'București'],
  ['Sófia', 'Sofia', 'BG'],
  ['Belgrado', 'Belgrade', 'RS', 'Beograd'],
  ['Zagrebe', 'Zagreb', 'HR'],
  ['Liubliana', 'Ljubljana', 'SI'],
  ['Estocolmo', 'Stockholm', 'SE'],
  ['Gotemburgo', 'Göteborg', 'SE', 'Gothenburg'],
  ['Copenhaga', 'Copenhagen', 'DK', 'Copenhague', 'København'],
  ['Helsínquia', 'Helsinki', 'FI', 'Helsinque'],
  ['Reiquiavique', 'Reykjavík', 'IS'],
  ['Taline', 'Tallinn', 'EE'],
  ['Vílnius', 'Vilnius', 'LT'],
  ['Minsque', 'Minsk', 'BY'],
  ['Quixinau', 'Chisinau', 'MD', 'Chișinău'],
  ['Kiev', 'Kyiv', 'UA', 'Quieve'],
  ['Moscovo', 'Moscow', 'RU', 'Moscou', 'Moskva'],
  ['São Petersburgo', 'Saint Petersburg', 'RU', 'St Petersburg', 'Leninegrado', 'Leningrado'],
  ['Istambul', 'Istanbul', 'TR'],
  ['Ancara', 'Ankara', 'TR'],
  ['Esmirna', 'İzmir', 'TR'],

  // Africa and the Middle East
  ['Cidade do Cabo', 'Cape Town', 'ZA'],
  ['Joanesburgo', 'Johannesburg', 'ZA'],
  ['Argel', 'Algiers', 'DZ', 'Alger'],
  ['Tunes', 'Tunis', 'TN', 'Túnis'],
  ['Marraquexe', 'Marrakesh', 'MA', 'Marrakech'],
  ['Tânger', 'Tangier', 'MA'],
  ['Fez', 'Fès', 'MA'],
  ['Trípoli', 'Tripoli', 'LY'],
  ['Cartum', 'Khartoum', 'SD'],
  ['Adis Abeba', 'Addis Ababa', 'ET'],
  ['Nairóbi', 'Nairobi', 'KE'],
  ['Mogadíscio', 'Mogadishu', 'SO'],
  ['Dacar', 'Dakar', 'SN'],
  ['Acra', 'Accra', 'GH'],
  ['Conacri', 'Conakry', 'GN'],
  ['Lusaca', 'Lusaka', 'ZM'],
  ['Jerusalém', 'Jerusalem', 'IL'],
  ['Telavive', 'Tel Aviv', 'IL'],
  ['Beirute', 'Beirut', 'LB'],
  ['Damasco', 'Damascus', 'SY'],
  ['Amã', 'Amman', 'JO'],
  ['Bagdade', 'Baghdad', 'IQ', 'Bagdá'],
  ['Teerão', 'Tehran', 'IR', 'Teerã'],
  ['Riade', 'Riyadh', 'SA'],
  ['Meca', 'Mecca', 'SA'],
  ['Cabul', 'Kabul', 'AF'],

  // Asia and Oceania
  ['Pequim', 'Beijing', 'CN'],
  ['Xangai', 'Shanghai', 'CN'],
  ['Cantão', 'Guangzhou', 'CN'],
  ['Nanquim', 'Nanjing', 'CN'],
  ['Taipé', 'Taipei', 'TW'],
  ['Tóquio', 'Tokyo', 'JP'],
  ['Quioto', 'Kyoto', 'JP'],
  ['Hiroxima', 'Hiroshima', 'JP'],
  ['Osaka', 'Osaka', 'JP', 'Osaca'],
  ['Seul', 'Seoul', 'KR'],
  ['Ulã Bator', 'Ulan Bator', 'MN', 'Ulaanbaatar'],
  ['Nova Deli', 'New Delhi', 'IN', 'Nova Délhi'],
  ['Deli', 'Delhi', 'IN', 'Délhi'],
  ['Bombaim', 'Mumbai', 'IN', 'Bombay'],
  ['Calcutá', 'Kolkata', 'IN', 'Calcutta'],
  ['Carachi', 'Karachi', 'PK'],
  ['Daca', 'Dhaka', 'BD'],
  ['Catmandu', 'Kathmandu', 'NP'],
  ['Banguecoque', 'Bangkok', 'TH'],
  ['Hanói', 'Hanoi', 'VN'],
  ['Cidade de Ho Chi Minh', 'Ho Chi Minh City', 'VN', 'Saigão', 'Saigon'],
  ['Singapura', 'Singapore', 'SG'],
  ['Jacarta', 'Jakarta', 'ID'],
  ['Camberra', 'Canberra', 'AU'],
  ['Sydney', 'Sydney', 'AU', 'Sidney'],

  // The Americas
  ['Nova Iorque', 'New York City', 'US', 'Nova York', 'New York', 'NYC'],
  ['Filadélfia', 'Philadelphia', 'US'],
  ['Nova Orleães', 'New Orleans', 'US', 'Nova Orleans'],
  ['São Francisco', 'San Francisco', 'US'],
  ['Washington', 'Washington, D.C.', 'US', 'Washington DC'],
  ['Quebeque', 'Québec', 'CA'],
  ['Otava', 'Ottawa', 'CA'],
  ['Montreal', 'Montréal', 'CA'],
  ['Cidade do México', 'Mexico City', 'MX', 'Ciudad de México'],
  ['Cidade da Guatemala', 'Guatemala City', 'GT'],
  ['Cidade do Panamá', 'Panamá', 'PA'],
  ['Havana', 'Havana', 'CU', 'La Habana'],
  ['Montevideu', 'Montevideo', 'UY', 'Montevidéu'],
  ['Assunção', 'Asunción', 'PY'],
];

// GeoNames first-level division codes, used to tell homonyms apart and to understand
// "city, region" queries. Checked against the data: each capital carries the code given here.
const REGION_NAMES: Record<string, Record<string, string>> = {
  PT: {
    '02': 'Aveiro',
    '03': 'Beja',
    '04': 'Braga',
    '05': 'Bragança',
    '06': 'Castelo Branco',
    '07': 'Coimbra',
    '08': 'Évora',
    '09': 'Faro',
    '10': 'Madeira',
    '11': 'Guarda',
    '13': 'Leiria',
    '14': 'Lisboa',
    '16': 'Portalegre',
    '17': 'Porto',
    '18': 'Santarém',
    '19': 'Setúbal',
    '20': 'Viana do Castelo',
    '21': 'Vila Real',
    '22': 'Viseu',
    '23': 'Açores',
  },
  BR: {
    '01': 'Acre',
    '02': 'Alagoas',
    '03': 'Amapá',
    '04': 'Amazonas',
    '05': 'Bahia',
    '06': 'Ceará',
    '07': 'Distrito Federal',
    '08': 'Espírito Santo',
    '11': 'Mato Grosso do Sul',
    '13': 'Maranhão',
    '14': 'Mato Grosso',
    '15': 'Minas Gerais',
    '16': 'Pará',
    '17': 'Paraíba',
    '18': 'Paraná',
    '20': 'Piauí',
    '21': 'Rio de Janeiro',
    '22': 'Rio Grande do Norte',
    '23': 'Rio Grande do Sul',
    '24': 'Rondônia',
    '25': 'Roraima',
    '26': 'Santa Catarina',
    '27': 'São Paulo',
    '28': 'Sergipe',
    '29': 'Goiás',
    '30': 'Pernambuco',
    '31': 'Tocantins',
  },
  GB: { ENG: 'Inglaterra', SCT: 'Escócia', WLS: 'País de Gales', NIR: 'Irlanda do Norte' },
};

/** Countries whose division code is itself what people write (US state abbreviations). */
const REGION_CODE_IS_NAME = new Set(['US']);

function regionName(country: string, admin: string): string | undefined {
  const named = REGION_NAMES[country]?.[admin];
  if (named) return named;
  return REGION_CODE_IS_NAME.has(country) && /^[A-Z]{2}$/.test(admin) ? admin : undefined;
}

// ---------------------------------------------------------------------------------------
// Country names
// ---------------------------------------------------------------------------------------

/** Where CLDR's pt-PT name reads badly in a label ("Macau, Macau, RAE da China"). */
const COUNTRY_NAME_OVERRIDES: Record<string, string> = {
  HK: 'Hong Kong',
  MO: 'Macau',
  CI: 'Costa do Marfim',
};

let regionNamesPt: Intl.DisplayNames | undefined;
const countryNameCache = new Map<string, string>();

function countryName(country: string): string {
  let name = countryNameCache.get(country);
  if (name === undefined) {
    name = COUNTRY_NAME_OVERRIDES[country];
    if (name === undefined) {
      try {
        regionNamesPt ??= new Intl.DisplayNames(['pt-PT'], { type: 'region' });
        name = regionNamesPt.of(country) ?? country;
      } catch {
        name = country;
      }
    }
    countryNameCache.set(country, name);
  }
  return name;
}

// ---------------------------------------------------------------------------------------
// Text matching
// ---------------------------------------------------------------------------------------

const PLAIN = /^[a-z0-9]+(?: [a-z0-9]+)*$/;
const COMBINING_MARKS = /[\u0300-\u036f]/g;
const QUOTES = /['’‘`´ʻʼ"“”]/g;
const NOT_WORD = /[^\p{L}\p{N}]+/gu;
const SPECIAL_LETTERS = /[ßæœøđðłıħþə]/g;
const SPECIAL_LETTER_FOLDS: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  đ: 'd',
  ð: 'd',
  ł: 'l',
  ı: 'i',
  ħ: 'h',
  þ: 'th',
  ə: 'e',
};

/** Lower case, no accents, no punctuation, single spaces: "São João d'Aliança" -> "sao joao dalianca". */
function normalise(text: string): string {
  const lower = text.toLowerCase();
  if (PLAIN.test(lower)) return lower;
  return lower
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(SPECIAL_LETTERS, (letter) => SPECIAL_LETTER_FOLDS[letter] ?? letter)
    .replace(QUOTES, '')
    .replace(NOT_WORD, ' ')
    .trim();
}

// ---------------------------------------------------------------------------------------
// The index
// ---------------------------------------------------------------------------------------

/** One record of all-the-cities (only the fields used here). */
interface RawCity {
  cityId: number;
  name: string;
  country: string;
  adminCode?: string;
  population?: number;
  loc: { coordinates: [lon: number, lat: number] };
}

interface City {
  id: number;
  name: string;
  country: string;
  admin: string;
  lat: number;
  lon: number;
  population: number;
  tz: string;
  /** Normalised names (the one shown and the one in the data), each between line breaks: "\nlisboa\nlisbon\n". */
  keys: string;
  /** Normalised other spellings in the same layout, or "". These only match from their first letter. */
  also: string;
  /** Another place of the same country has the same name: the label then carries the region. */
  homonym: boolean;
}

interface CityIndex {
  /** Most populous first, so that every scan meets the best candidates of each rank first. */
  cities: City[];
  /** Corrected zones of the cities where tz-lookup disagrees with the country, by coordinate. */
  zoneByCoordinate: Map<string, string>;
}

let cityIndex: CityIndex | undefined;
let lookupZone: ((lat: number, lon: number) => string) | undefined;

function rawZone(lat: number, lon: number): string {
  // The module exports the lookup function itself (module.exports = tzlookup).
  lookupZone ??= nodeRequire('@photostructure/tz-lookup') as (lat: number, lon: number) => string;
  return lookupZone(lat, lon);
}

/** Coordinates to about 100 m, so that a client that rounds them a little still finds its city. */
function coordinateKey(lat: number, lon: number): string {
  return `${Math.round(lat * 1000)}:${Math.round(lon * 1000)}`;
}

const lines = (names: string[]): string => (names.length > 0 ? `\n${names.join('\n')}\n` : '');

function loadIndex(): CityIndex {
  if (cityIndex) return cityIndex;

  const datasetPath = nodeRequire.resolve('all-the-cities');
  const loadedByOthers = datasetPath in nodeRequire.cache;
  const rawCities = nodeRequire('all-the-cities') as RawCity[];

  // Each row of the name table goes to the most populous place with that name in that country.
  const wanted = new Map<string, { row: NameRow; best: RawCity | null }>();
  for (const row of PORTUGUESE_NAMES) wanted.set(`${row[2]}|${row[1]}`, { row, best: null });
  for (const raw of rawCities) {
    const slot = wanted.get(`${raw.country}|${raw.name}`);
    if (slot && (!slot.best || (raw.population ?? 0) > (slot.best.population ?? 0))) slot.best = raw;
  }
  const rowByCityId = new Map<number, NameRow>();
  for (const { row, best } of wanted.values()) if (best) rowByCityId.set(best.cityId, row);

  // The decoder hands out a fresh string per record: share the few hundred distinct ones.
  const shared = new Map<string, string>();
  const share = (text: string): string => {
    const known = shared.get(text);
    if (known !== undefined) return known;
    shared.set(text, text);
    return text;
  };

  const cities: City[] = rawCities.map((raw) => {
    const row = rowByCityId.get(raw.cityId);
    const name = row ? row[0] : raw.name;
    const keys = [...new Set([name, raw.name].map(normalise).filter(Boolean))];
    const also = row ? [...new Set(row.slice(3).map(normalise))].filter((key) => key && !keys.includes(key)) : [];
    return {
      id: raw.cityId,
      name,
      country: share(raw.country),
      admin: share(raw.adminCode ?? ''),
      lat: raw.loc.coordinates[1],
      lon: raw.loc.coordinates[0],
      population: raw.population ?? 0,
      tz: '',
      keys: lines(keys),
      also: lines(also),
      homonym: false,
    };
  });
  cities.sort((a, b) => b.population - a.population || a.id - b.id);

  // Where regions can be named, find the names that need one ("Lagoa" in Faro and in the Azores).
  const firstOfName = new Map<string, City>();
  for (const city of cities) {
    if (regionName(city.country, city.admin) === undefined) continue;
    const nameKey = `${city.country}|${city.name}`;
    const first = firstOfName.get(nameKey);
    if (first) {
      first.homonym = true;
      city.homonym = true;
    } else {
      firstOfName.set(nameKey, city);
    }
  }

  const zoneByCoordinate = assignTimeZones(cities);

  if (!loadedByOthers) {
    // all-the-cities keeps its decoded array alive from its own module scope, about 45 MB
    // that nothing needs once the index exists. Emptying the array is the only way to give
    // that memory back. Only done when this file was the one that loaded the dataset, and
    // the module is dropped from the cache so that anyone requiring it later gets a fresh copy.
    delete nodeRequire.cache[datasetPath];
    rawCities.length = 0;
  }

  cityIndex = { cities, zoneByCoordinate };
  return cityIndex;
}

// ---------------------------------------------------------------------------------------
// The index, carried as data
// ---------------------------------------------------------------------------------------

/**
 * The index in a compact form, with every time zone already checked. Made once by
 * packCities, on a machine that has the two data packages, for a build of the app that
 * cannot load them: the one that runs in a browser (see browser/).
 */
export interface PackedCities {
  zones: string[];
  /** id, name, country, division, lat, lon, population, zone (a position in `zones`), keys ("" = the name alone), other spellings, has a namesake (0 | 1). */
  rows: Array<[number, string, string, string, number, number, number, number, string, string, 0 | 1]>;
}

/** Packs the cities that `keep` accepts (all of them by default), most populous first. */
export function packCities(keep: (city: { country: string; population: number }) => boolean = () => true): PackedCities {
  const zones: string[] = [];
  const zoneAt = new Map<string, number>();
  const rows: PackedCities['rows'] = [];
  for (const city of loadIndex().cities) {
    if (!keep(city)) continue;
    let zone = zoneAt.get(city.tz);
    if (zone === undefined) {
      zone = zones.push(city.tz) - 1;
      zoneAt.set(city.tz, zone);
    }
    const nameAlone = lines([normalise(city.name)]);
    rows.push([city.id, city.name, city.country, city.admin, city.lat, city.lon, city.population, zone, city.keys === nameAlone ? '' : city.keys, city.also, city.homonym ? 1 : 0]);
  }
  return { zones, rows };
}

/** Uses packed cities as the index, in place of the data packages. Search and tzFor then work as usual. */
export function unpackCities(packed: PackedCities): void {
  const cities: City[] = packed.rows.map(([id, name, country, admin, lat, lon, population, zone, keys, also, homonym]) => ({
    id,
    name,
    country,
    admin,
    lat,
    lon,
    population,
    tz: packed.zones[zone] ?? 'Etc/UTC',
    keys: keys || lines([normalise(name)]),
    also,
    homonym: homonym === 1,
  }));
  // Every city answers for its own coordinates, so tzFor never has to estimate one of them.
  const zoneByCoordinate = new Map<string, string>();
  for (const city of cities) {
    const key = coordinateKey(city.lat, city.lon);
    if (!zoneByCoordinate.has(key)) zoneByCoordinate.set(key, city.tz);
  }
  cityIndex = { cities, zoneByCoordinate };
}

// ---------------------------------------------------------------------------------------
// Time zones
// ---------------------------------------------------------------------------------------

/** Names the runtime's CLDR data may still use for zones that IANA has since renamed. */
const RENAMED_ZONES: Record<string, string> = {
  'Africa/Asmera': 'Africa/Asmara',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Catamarca': 'America/Argentina/Catamarca',
  'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Jujuy': 'America/Argentina/Jujuy',
  'America/Mendoza': 'America/Argentina/Mendoza',
  'America/Coral_Harbour': 'America/Atikokan',
  'America/Godthab': 'America/Nuuk',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Louisville': 'America/Kentucky/Louisville',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Europe/Kiev': 'Europe/Kyiv',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
};

/** Both spellings of the Intl.Locale API for "time zones used in this region". */
interface LocaleWithTimeZones {
  getTimeZones?: () => string[] | undefined;
  timeZones?: string[];
}

/** The zones in use in a country, or an empty list when the runtime cannot tell. */
function zonesOfCountry(country: string): string[] {
  try {
    const locale = new Intl.Locale(`und-${country}`) as unknown as LocaleWithTimeZones;
    const zones = typeof locale.getTimeZones === 'function' ? locale.getTimeZones() : locale.timeZones;
    return (zones ?? []).map((zone) => RENAMED_ZONES[zone] ?? zone);
  } catch {
    return [];
  }
}

const canonicalZoneCache = new Map<string, string>();

/** The runtime's own canonical spelling of a zone, to recognise two names for the same zone. */
function canonicalZone(zone: string): string {
  let canonical = canonicalZoneCache.get(zone);
  if (canonical === undefined) {
    try {
      canonical = new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
    } catch {
      canonical = zone;
    }
    canonicalZoneCache.set(zone, canonical);
  }
  return canonical;
}

const EASTERN = 'America/New_York';
const CENTRAL = 'America/Chicago';
const MOUNTAIN = 'America/Denver';
const PACIFIC = 'America/Los_Angeles';
const BRASILIA = 'America/Sao_Paulo';
const NORTHEAST_BRAZIL = 'America/Fortaleza';

/**
 * The zones in use in each state (GeoNames first-level division code), main one first, for
 * the countries where the tz database draws its zones along state lines. The lookup is
 * coarse near such lines too, and unlike a foreign zone, a neighbouring state's zone would
 * otherwise go unnoticed. A state is listed with every zone that some part of it really
 * uses, so that nothing right gets "corrected".
 */
const REGION_ZONES: Partial<Record<string, Partial<Record<string, readonly string[]>>>> = {
  // The tz database's own description of the Brazilian zones, state by state.
  BR: {
    '01': ['America/Rio_Branco'], // Acre
    '02': ['America/Maceio'], // Alagoas
    '03': ['America/Belem'], // Amapá
    '04': ['America/Manaus', 'America/Eirunepe'], // Amazonas, east and west
    '05': ['America/Bahia'],
    '06': [NORTHEAST_BRAZIL], // Ceará
    '07': [BRASILIA], // Distrito Federal
    '08': [BRASILIA], // Espírito Santo
    '11': ['America/Campo_Grande'], // Mato Grosso do Sul
    '13': [NORTHEAST_BRAZIL], // Maranhão
    '14': ['America/Cuiaba'], // Mato Grosso
    '15': [BRASILIA], // Minas Gerais
    '16': ['America/Belem', 'America/Santarem'], // Pará, east and west
    '17': [NORTHEAST_BRAZIL], // Paraíba
    '18': [BRASILIA], // Paraná
    '20': [NORTHEAST_BRAZIL], // Piauí
    '21': [BRASILIA], // Rio de Janeiro
    '22': [NORTHEAST_BRAZIL], // Rio Grande do Norte
    '23': [BRASILIA], // Rio Grande do Sul
    '24': ['America/Porto_Velho'], // Rondônia
    '25': ['America/Boa_Vista'], // Roraima
    '26': [BRASILIA], // Santa Catarina
    '27': [BRASILIA], // São Paulo
    '28': ['America/Maceio'], // Sergipe
    '29': [BRASILIA], // Goiás
    '30': ['America/Recife', 'America/Noronha'], // Pernambuco and Fernando de Noronha
    '31': ['America/Araguaina'], // Tocantins
  },
  AU: {
    '01': ['Australia/Sydney'], // Australian Capital Territory
    '02': ['Australia/Sydney', 'Australia/Broken_Hill', 'Australia/Lord_Howe'], // New South Wales
    '03': ['Australia/Darwin'], // Northern Territory
    '04': ['Australia/Brisbane', 'Australia/Lindeman'], // Queensland
    '05': ['Australia/Adelaide'], // South Australia
    '06': ['Australia/Hobart'], // Tasmania
    '07': ['Australia/Melbourne'], // Victoria
    '08': ['Australia/Perth', 'Australia/Eucla'], // Western Australia
  },
  US: {
    AK: [
      'America/Anchorage',
      'America/Juneau',
      'America/Sitka',
      'America/Metlakatla',
      'America/Yakutat',
      'America/Nome',
      'America/Adak',
    ],
    AL: [CENTRAL, EASTERN], // Phenix City and its neighbours keep Georgia's time
    AR: [CENTRAL],
    AZ: ['America/Phoenix', MOUNTAIN], // the Navajo Nation has summer time
    CA: [PACIFIC],
    CO: [MOUNTAIN],
    CT: [EASTERN],
    DC: [EASTERN],
    DE: [EASTERN],
    FL: [EASTERN, CENTRAL],
    GA: [EASTERN],
    HI: ['Pacific/Honolulu'],
    IA: [CENTRAL],
    ID: ['America/Boise', PACIFIC],
    IL: [CENTRAL],
    IN: [
      'America/Indiana/Indianapolis',
      'America/Indiana/Knox',
      'America/Indiana/Marengo',
      'America/Indiana/Petersburg',
      'America/Indiana/Tell_City',
      'America/Indiana/Vevay',
      'America/Indiana/Vincennes',
      'America/Indiana/Winamac',
      CENTRAL,
      'America/Kentucky/Louisville',
      EASTERN, // the counties by Cincinnati kept Ohio's clock: left as the lookup has them
    ],
    KS: [CENTRAL, MOUNTAIN],
    KY: [EASTERN, CENTRAL, 'America/Kentucky/Louisville', 'America/Kentucky/Monticello'],
    LA: [CENTRAL],
    MA: [EASTERN],
    MD: [EASTERN],
    ME: [EASTERN],
    MI: ['America/Detroit', 'America/Menominee'],
    MN: [CENTRAL],
    MO: [CENTRAL],
    MS: [CENTRAL],
    MT: [MOUNTAIN],
    NC: [EASTERN],
    ND: [
      CENTRAL,
      MOUNTAIN,
      'America/North_Dakota/Center',
      'America/North_Dakota/New_Salem',
      'America/North_Dakota/Beulah',
    ],
    NE: [CENTRAL, MOUNTAIN],
    NH: [EASTERN],
    NJ: [EASTERN],
    NM: [MOUNTAIN],
    NV: [PACIFIC, MOUNTAIN], // West Wendover
    NY: [EASTERN],
    OH: [EASTERN],
    OK: [CENTRAL],
    OR: [PACIFIC, 'America/Boise'],
    PA: [EASTERN],
    RI: [EASTERN],
    SC: [EASTERN],
    SD: [CENTRAL, MOUNTAIN],
    TN: [CENTRAL, EASTERN],
    TX: [CENTRAL, MOUNTAIN],
    UT: [MOUNTAIN],
    VA: [EASTERN],
    VT: [EASTERN],
    WA: [PACIFIC],
    WI: [CENTRAL],
    WV: [EASTERN],
    WY: [MOUNTAIN],
  },
};

/** Zones settled by hand, by GeoNames id, where the lookup is wrong and no table above can tell. */
const KNOWN_ZONES: Partial<Record<number, string>> = {
  // Nicosia: the record sits on the buffer zone and the lookup answers Asia/Famagusta, the
  // zone of the north, which kept summer time through the winter of 2016-2017.
  146268: 'Asia/Nicosia',
};

/**
 * Gives every city its time zone and returns the corrections made, by coordinate.
 *
 * tz-lookup's answer is kept whenever it is one of the zones of the city's state (where
 * REGION_ZONES has it) or else of its country. Otherwise the city sits in a cell that the
 * lookup's compression gave to a neighbour: it gets the zone of its state or country if
 * there is just one, else the zone of the nearest city, of the same state if possible,
 * whose own answer is plausible.
 *
 * What this cannot catch is a wrong zone among those a state or country really uses: a
 * town on the wrong side of the line that splits Tennessee, or any mix-up between the
 * provinces of Canada, Mexico, Argentina or Russia. There the lookup is taken at its word.
 */
function assignTimeZones(cities: City[]): Map<string, string> {
  const corrections = new Map<string, string>();
  const zonesByCountry = new Map<string, readonly string[]>();
  const plausible = new Map<string, City[]>(); // per country: cities whose looked-up zone passed the check
  const undecided: Array<{ city: City; allowed: readonly string[] }> = [];

  const correct = (city: City, zone: string): void => {
    city.tz = zone;
    corrections.set(coordinateKey(city.lat, city.lon), zone);
  };
  const zonesOf = (country: string): readonly string[] => {
    let zones = zonesByCountry.get(country);
    if (!zones) {
      zones = zonesOfCountry(country);
      zonesByCountry.set(country, zones);
    }
    return zones;
  };

  for (const city of cities) {
    const looked = rawZone(city.lat, city.lon);
    city.tz = looked;

    const known = KNOWN_ZONES[city.id];
    if (known !== undefined) {
      if (known !== looked) correct(city, known);
      continue;
    }

    const allowed = REGION_ZONES[city.country]?.[city.admin] ?? zonesOf(city.country);
    if (allowed.length === 0) continue; // nothing to check against

    if (allowed.includes(looked) || allowed.some((zone) => canonicalZone(zone) === canonicalZone(looked))) {
      const list = plausible.get(city.country);
      if (list) list.push(city);
      else plausible.set(city.country, [city]);
    } else if (allowed.length === 1) {
      correct(city, allowed[0]);
    } else {
      undecided.push({ city, allowed });
    }
  }

  const RAD = Math.PI / 180;
  for (const { city, allowed } of undecided) {
    const cosLat = Math.cos(city.lat * RAD);
    let nearest: City | undefined;
    let nearestDistance = Infinity;
    let nearestInRegion: City | undefined;
    let nearestInRegionDistance = Infinity;
    for (const other of plausible.get(city.country) ?? []) {
      if (!allowed.includes(other.tz)) continue;
      const dLat = other.lat - city.lat;
      let dLon = Math.abs(other.lon - city.lon);
      if (dLon > 180) dLon = 360 - dLon;
      dLon *= cosLat;
      const distance = dLat * dLat + dLon * dLon;
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = other;
      }
      if (other.admin === city.admin && distance < nearestInRegionDistance) {
        nearestInRegionDistance = distance;
        nearestInRegion = other;
      }
    }
    const model = nearestInRegion ?? nearest;
    if (model) correct(city, model.tz);
  }
  return corrections;
}

/**
 * IANA time zone of a point on Earth (degrees, north and east positive).
 *
 * For the coordinates of a city returned by searchCities this is that city's zone, checked
 * against its state or country. For any other point it is tz-lookup's estimate, which is
 * approximate near borders, and an "Etc/GMT" zone at sea. Throws a RangeError for
 * coordinates that are not on the globe.
 */
export function tzFor(lat: number, lon: number): string {
  if (
    typeof lat !== 'number' ||
    typeof lon !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    throw new RangeError(`Invalid coordinates: ${String(lat)}, ${String(lon)}`);
  }
  return loadIndex().zoneByCoordinate.get(coordinateKey(lat, lon)) ?? rawZone(lat, lon);
}

// ---------------------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------------------

/** What a "city, region, country" query may name after the comma, per country and division. */
const contextCache = new Map<string, string>();
let regionNamesOther: Intl.DisplayNames[] | undefined;

function contextOf(city: City): string {
  const cacheKey = `${city.country}|${city.admin}`;
  let context = contextCache.get(cacheKey);
  if (context === undefined) {
    const parts = [countryName(city.country), city.country, regionName(city.country, city.admin) ?? '', city.admin];
    try {
      // Also understand "Paris, France" and the Brazilian names of countries.
      regionNamesOther ??= [
        new Intl.DisplayNames(['pt-BR'], { type: 'region' }),
        new Intl.DisplayNames(['en'], { type: 'region' }),
      ];
      for (const names of regionNamesOther) parts.push(names.of(city.country) ?? '');
    } catch {
      // Country names in other languages are a convenience only.
    }
    context = ` ${parts.map(normalise).filter(Boolean).join(' ')}`;
    contextCache.set(cacheKey, context);
  }
  return context;
}

const NO_MATCH = 4;

/**
 * Scans the index for a normalised name. Rank: exact name, then a name that starts with the
 * query, then a later word that starts with it, then anywhere inside; most populous first
 * within each rank.
 */
function scan(cities: City[], name: string, qualifiers: string[], limit: number): City[] {
  const exact = `\n${name}\n`;
  const prefix = `\n${name}`;
  const wordPrefix = ` ${name}`;
  const ranked: City[][] = [[], [], [], []];

  for (const city of cities) {
    const { keys, also } = city;
    let rank = NO_MATCH;
    if (keys.includes(name)) {
      rank = keys.includes(exact) ? 0 : keys.includes(prefix) ? 1 : keys.includes(wordPrefix) ? 2 : 3;
    }
    if (rank > 0 && also !== '' && also.includes(prefix)) {
      rank = also.includes(exact) ? 0 : Math.min(rank, 1);
    }
    if (rank === NO_MATCH) continue;

    const bucket = ranked[rank];
    if (bucket.length >= limit) continue;
    if (qualifiers.length > 0) {
      const context = contextOf(city);
      if (!qualifiers.every((qualifier) => context.includes(` ${qualifier}`))) continue;
    }
    bucket.push(city);
    if (rank === 0 && bucket.length >= limit) break; // nothing later can do better
  }
  return ranked.flat().slice(0, limit);
}

/** Thousands separated by a plain space, as in pt-PT: 1234567 -> "1 234 567". */
function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function formatCoordinates(city: City): string {
  const number = (value: number) => Math.abs(value).toFixed(2).replace('.', ',');
  return `${number(city.lat)}° ${city.lat < 0 ? 'S' : 'N'}, ${number(city.lon)}° ${city.lon < 0 ? 'O' : 'E'}`;
}

/** The labels that occur more than once in a list. */
function repeated(labels: string[]): Set<string> {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const label of labels) {
    if (seen.has(label)) twice.add(label);
    else seen.add(label);
  }
  return twice;
}

/** "<name>, <country>" for each city, with detail added wherever two would read the same. */
function labelsFor(found: City[]): string[] {
  // "Lagoa, Faro, Portugal" / "Lagoa, Açores, Portugal": the region is part of the label of
  // every place that has a namesake in its country, whether or not the namesake is in this list.
  const plain = found.map((city) => {
    const region = city.homonym ? regionName(city.country, city.admin) : undefined;
    const country = countryName(city.country);
    return region ? `${city.name}, ${region}, ${country}` : `${city.name}, ${country}`;
  });
  let clash = repeated(plain);
  if (clash.size === 0) return plain;

  // Same region, or a country without region names here: tell them apart by size, or by
  // position where the size is not known...
  let labels = plain.map((label, i) => {
    if (!clash.has(label)) return label;
    const detail = found[i].population > 0 ? `${formatCount(found[i].population)} hab.` : formatCoordinates(found[i]);
    return `${label} (${detail})`;
  });
  // ...by position as well when two are of the same size...
  clash = repeated(labels);
  labels = labels.map((label, i) => (clash.has(label) ? `${plain[i]} (${formatCoordinates(found[i])})` : label));
  // ...and, for two records of the very same spot, by order.
  const times = new Map<string, number>();
  return labels.map((label) => {
    const n = (times.get(label) ?? 0) + 1;
    times.set(label, n);
    return n > 1 ? `${label} (${n})` : label;
  });
}

/**
 * Finds cities by name, ignoring case and accents, for a "where were you born" field.
 *
 * Portuguese names work ("Londres", "Nova Iorque", "Lourenço Marques"), and so does a
 * query that continues with the region or country, as the labels do ("Lagoa, Açores").
 * Queries shorter than two letters return nothing.
 */
export function searchCities(query: string, limit: number = DEFAULT_LIMIT): CityHit[] {
  const max = Number.isFinite(limit) ? Math.min(MAX_LIMIT, Math.floor(limit)) : DEFAULT_LIMIT;
  if (typeof query !== 'string' || max < 1) return [];

  // Parenthesised detail belongs to a label of ours, not to the name.
  const text = query.slice(0, MAX_QUERY_LENGTH).replace(/\([^)]*\)?/g, ' ');
  const whole = normalise(text);
  if (whole.length < 2) return [];

  const { cities } = loadIndex();
  const [first, ...rest] = text.split(',');
  const name = normalise(first);
  const qualifiers = rest.map(normalise).filter(Boolean);

  let found: City[] = [];
  if (rest.length > 0 && name.length >= 2) {
    // "Lisboa, Portugal": a name, then what narrows it down.
    found = scan(cities, name, qualifiers, max);
  }
  if (found.length === 0) {
    // No comma, or a name that has one itself ("Washington, D.C.").
    found = scan(cities, whole, [], max);
  }
  if (found.length === 0 && qualifiers.length > 0 && name.length >= 2) {
    // The part after the comma matched nothing we know: better the name alone than nothing.
    found = scan(cities, name, [], max);
  }

  const labels = labelsFor(found);
  return found.map((city, i) => ({
    id: city.id,
    name: city.name,
    country: city.country,
    countryName: countryName(city.country),
    label: labels[i],
    lat: city.lat,
    lon: city.lon,
    population: city.population,
    tz: city.tz,
  }));
}
