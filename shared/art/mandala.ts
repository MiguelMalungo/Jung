// The image of the day, as geometry. One description, drawn twice: the server renders it
// to a picture (earlier days, the version with the person's photo) and the app draws it
// live, so it can move.
//
// What it shows: the person's own map (the Self, three orbits, each shadow on the orbit of
// its state) under the real sky of that day: the Sun, the Moon with its phase and the
// planets, at their ecliptic positions on the outer ring. The figure between the orbits
// and the braid around the centre change with the day.
//
// The three orbits are in the old masons' proportion 1 : 1/√2 : 1/2. A square drawn in one
// orbit touches the next one, and a triangle drawn in the outer orbit touches the inner
// one, so every figure of the day is an exact construction and not an ornament.

export const MANDALA_SIZE = 1024;
const C = MANDALA_SIZE / 2;

/** Radius of the orbit where a shadow sits, by its state. */
export const MANDALA_ORBITS = { ativa: 372, em_resolucao: 263, integrada: 186 } as const;

const SKY_INNER = 446;
const SKY_OUTER = 488;
const SKY_MIDDLE = (SKY_INNER + SKY_OUTER) / 2;
/** With a portrait at the centre, this is its radius: just inside the inner orbit. */
export const MANDALA_PORTRAIT_RADIUS = MANDALA_ORBITS.integrada - 7;

const GOLD = '#CDAE6B';
const TEAL = '#9DCDD3';
const GRAPHITE = '#7B8490';
const NIGHT = '#171A1F';
const PAPER = '#ECE9E2';

export interface MandalaMark {
  status: string;
  /** Degrees, clockwise from the top: the same angle the shadow has on the person's map. */
  angle: number;
}

export interface MandalaBody {
  id: string;
  /** Tropical ecliptic longitude, in degrees. */
  lon: number;
  retrograde?: boolean;
}

export interface MandalaInput {
  seed: number;
  marks: MandalaMark[];
  /** The sky at local noon. The Sun and the Moon are drawn as themselves; the rest as small beads. */
  sky: MandalaBody[];
  /** True when the person's portrait sits at the centre. */
  photo?: boolean;
}

export interface MandalaNode {
  tag: string;
  /** Names the app's styles hang on, each prefixed with "md-" when drawn. */
  part?: string;
  attrs?: Record<string, string | number>;
  children?: MandalaNode[];
}

export interface MandalaOptions {
  /** 'square' for a picture, 'disc' on a page, 'none' over a photo. */
  background?: 'square' | 'disc' | 'none';
  /** Keeps gradient names apart when several are on one page. */
  idPrefix?: string;
}

/** Where a shadow in work sits: five places, 72 degrees apart. */
export function markAngle(position: number): number {
  return position * 72 + 18;
}

/** Where an integrated shadow rests, among `count` of them. */
export function restingAngle(index: number, count: number): number {
  return 54 + (360 / Math.max(count, 1)) * index;
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function f(n: number): string {
  return String(Math.round(n * 10) / 10);
}

/** Point at `deg` degrees clockwise from the top. */
function polar(r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

/** Point at an ecliptic longitude: 0° Aries on the left, counter-clockwise, as in a chart. */
function skyPoint(r: number, lon: number): [number, number] {
  const a = ((180 + lon) * Math.PI) / 180;
  return [C + r * Math.cos(a), C - r * Math.sin(a)];
}

function wrap180(deg: number): number {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

function el(tag: string, attrs: Record<string, string | number>, part?: string, children?: MandalaNode[]): MandalaNode {
  const node: MandalaNode = { tag, attrs };
  if (part) node.part = part;
  if (children) node.children = children;
  return node;
}

function polygonPoints(sides: number, r: number, rot: number): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const [x, y] = polar(r, rot + (360 / sides) * i);
    pts.push(`${f(x)},${f(y)}`);
  }
  return pts.join(' ');
}

interface Stroke {
  sides: number;
  r: number;
  rot: number;
}

/** One of six exact constructions. The rotations keep every corner clear of the five places. */
function figureOfTheDay(rand: () => number): Stroke[] {
  const outer = MANDALA_ORBITS.ativa;
  const middle = MANDALA_ORBITS.em_resolucao;
  const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const square = pick([0, 30, 45]);
  const pair = pick([0, 45]);
  const triangle = pick([0, 30, 60, 90]);
  switch (Math.floor(rand() * 6)) {
    case 0:
      return [{ sides: 4, r: outer, rot: square }];
    case 1:
      return [
        { sides: 4, r: outer, rot: pair },
        { sides: 4, r: middle, rot: pair + 45 },
      ];
    case 2:
      return [
        { sides: 4, r: outer, rot: 0 },
        { sides: 4, r: outer, rot: 45 },
      ];
    case 3:
      return [{ sides: 3, r: outer, rot: triangle }];
    case 4:
      return [
        { sides: 3, r: outer, rot: triangle },
        { sides: 3, r: outer, rot: triangle + 180 },
      ];
    default:
      return [
        { sides: 3, r: outer, rot: triangle },
        { sides: 4, r: middle, rot: square },
      ];
  }
}

/** A braid of sine strands around the centre, the way a watch dial or a banknote is engraved. */
function rosette(rand: () => number): MandalaNode[] {
  const lobes = [6, 8, 9, 10, 12][Math.floor(rand() * 5)]!;
  const strands = rand() < 0.5 ? 2 : 3;
  const middle = 110;
  const swing = 38;
  const out: MandalaNode[] = [];
  for (let k = 0; k < strands; k++) {
    const phase = (2 * Math.PI * k) / strands;
    let d = '';
    for (let deg = 0; deg < 360; deg += 1.5) {
      const r = middle + swing * Math.sin((lobes * deg * Math.PI) / 180 + phase);
      const [x, y] = polar(r, deg);
      d += `${deg === 0 ? 'M' : 'L'}${f(x)} ${f(y)}`;
    }
    out.push(
      el('path', {
        d: `${d}Z`,
        fill: 'none',
        stroke: k === 1 ? TEAL : GOLD,
        'stroke-opacity': k === 1 ? 0.42 : 0.5,
        'stroke-width': 1.5,
        'stroke-linejoin': 'round',
      }),
    );
  }
  return out;
}

function moonGlyph(x: number, y: number, r: number, phase: number): MandalaNode[] {
  const a = ((phase % 360) + 360) % 360;
  const waxing = a <= 180;
  const k = Math.abs(Math.cos((a * Math.PI) / 180)) * r;
  const gibbous = a > 90 && a < 270;
  // The lit half-disc is on the right while the Moon waxes, closed by the terminator ellipse.
  const outerSweep = waxing ? 1 : 0;
  const innerSweep = waxing ? (gibbous ? 1 : 0) : gibbous ? 0 : 1;
  const lit = `M${f(x)} ${f(y - r)}A${f(r)} ${f(r)} 0 0 ${outerSweep} ${f(x)} ${f(y + r)}A${f(k)} ${f(r)} 0 0 ${innerSweep} ${f(x)} ${f(y - r)}Z`;
  return [
    el('circle', { cx: f(x), cy: f(y), r: f(r), fill: NIGHT, stroke: GOLD, 'stroke-width': 2, 'stroke-opacity': 0.85 }),
    el('path', { d: lit, fill: GOLD, 'fill-opacity': 0.9 }),
  ];
}

function diamondPath(x: number, y: number, s: number): string {
  return `M${f(x)} ${f(y - s)}L${f(x + s)} ${f(y)}L${f(x)} ${f(y + s)}L${f(x - s)} ${f(y)}Z`;
}

function gradients(prefix: string): MandalaNode {
  const stop = (offset: string, color: string, opacity?: number): MandalaNode =>
    el('stop', opacity === undefined ? { offset, 'stop-color': color } : { offset, 'stop-color': color, 'stop-opacity': opacity });
  return el('defs', {}, undefined, [
    el('radialGradient', { id: `${prefix}-fundo`, cx: '50%', cy: '46%', r: '75%' }, undefined, [
      stop('0%', '#262d36'),
      stop('55%', '#1b2027'),
      stop('100%', '#121519'),
    ]),
    el('radialGradient', { id: `${prefix}-brilho`, cx: '50%', cy: '50%', r: '50%' }, undefined, [
      stop('0%', GOLD, 0.34),
      stop('38%', GOLD, 0.1),
      stop('100%', GOLD, 0),
    ]),
  ]);
}

/** Only the dark ground, for the picture that carries a portrait. */
export function mandalaGroundSvg(): string {
  const nodes = [gradients('m'), el('rect', { width: MANDALA_SIZE, height: MANDALA_SIZE, fill: 'url(#m-fundo)' })];
  return wrap(nodes);
}

/** The drawing, back to front. */
export function mandalaNodes(input: MandalaInput, options: MandalaOptions = {}): MandalaNode[] {
  const rand = rng(input.seed);
  const prefix = options.idPrefix ?? 'm';
  const background = options.background ?? 'square';
  const photo = !!input.photo;
  const out: MandalaNode[] = [gradients(prefix)];

  if (background === 'square') out.push(el('rect', { width: MANDALA_SIZE, height: MANDALA_SIZE, fill: `url(#${prefix}-fundo)` }, 'fundo'));
  if (background === 'disc') {
    out.push(
      el('g', {}, 'fundo', [
        el('circle', { cx: C, cy: C, r: 508, fill: `url(#${prefix}-fundo)` }),
        el('circle', { cx: C, cy: C, r: 508, fill: 'none', stroke: GOLD, 'stroke-opacity': 0.22, 'stroke-width': 1.5 }),
      ]),
    );
  }

  // A little dust, so the dark has depth. The draws happen even when unused, so the
  // figure of the day does not depend on whether there is a portrait.
  const dust: MandalaNode[] = [];
  for (let i = 0; i < 46; i++) {
    const r = 48 + Math.sqrt(rand()) * 382;
    const [x, y] = polar(r, rand() * 360);
    const size = 0.9 + rand() * 1.3;
    const opacity = 0.08 + rand() * 0.24;
    if (photo && r < MANDALA_ORBITS.integrada + 8) continue;
    dust.push(el('circle', { cx: f(x), cy: f(y), r: f(size), fill: PAPER, 'fill-opacity': Math.round(opacity * 100) / 100 }));
  }
  out.push(el('g', {}, 'poeira', dust));

  if (!photo) out.push(el('circle', { cx: C, cy: C, r: 168, fill: `url(#${prefix}-brilho)` }, 'brilho'));

  // The cross of the blueprint.
  const reach = SKY_INNER - 6;
  out.push(
    el('g', { stroke: GOLD, 'stroke-opacity': 0.17, 'stroke-width': 1.5 }, 'eixos', [
      el('line', { x1: C - reach, y1: C, x2: C + reach, y2: C }),
      el('line', { x1: C, y1: C - reach, x2: C, y2: C + reach }),
    ]),
  );

  // The figure of the day.
  const strokes = figureOfTheDay(rand);
  out.push(
    el(
      'g',
      {},
      'figura',
      strokes.map((s, i) =>
        el(
          'polygon',
          {
            points: polygonPoints(s.sides, s.r, s.rot),
            fill: 'none',
            stroke: i === 0 ? GOLD : TEAL,
            'stroke-opacity': i === 0 ? 0.46 : 0.36,
            'stroke-width': 1.8,
            'stroke-linejoin': 'round',
            pathLength: 1,
          },
          'figura-traco',
        ),
      ),
    ),
  );

  // The three orbits of the map.
  out.push(
    el('g', { fill: 'none' }, 'orbitas', [
      el(
        'circle',
        { cx: C, cy: C, r: MANDALA_ORBITS.ativa, stroke: GRAPHITE, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-dasharray': '2 13' },
        'orbita orbita--fora',
      ),
      el('circle', { cx: C, cy: C, r: MANDALA_ORBITS.em_resolucao, stroke: TEAL, 'stroke-opacity': 0.6, 'stroke-width': 2, pathLength: 1 }, 'orbita orbita--meio'),
      el(
        'circle',
        { cx: C, cy: C, r: MANDALA_ORBITS.integrada, stroke: GOLD, 'stroke-opacity': photo ? 0.95 : 0.68, 'stroke-width': photo ? 3 : 2.2, pathLength: 1 },
        'orbita orbita--dentro',
      ),
    ]),
  );

  const braid = rosette(rand);
  if (!photo) out.push(el('g', {}, 'rosacea', braid));

  // The sky of the day: a graduated ring, twelve signs wide.
  let ticks = '';
  for (let deg = 0; deg < 360; deg += 5) {
    if (deg % 30 === 0) continue;
    const [x1, y1] = skyPoint(deg % 10 === 0 ? 474 : 480, deg);
    const [x2, y2] = skyPoint(SKY_OUTER, deg);
    ticks += `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
  }
  let signs = '';
  for (let deg = 0; deg < 360; deg += 30) {
    const [x1, y1] = skyPoint(SKY_INNER, deg);
    const [x2, y2] = skyPoint(SKY_OUTER, deg);
    signs += `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
  }

  const sun = input.sky.find((b) => b.id === 'sun');
  const moon = input.sky.find((b) => b.id === 'moon');
  const bodies: MandalaNode[] = [];
  for (const b of input.sky) {
    if (b.id === 'sun' || b.id === 'moon' || b.id === 'node') continue;
    const [x, y] = skyPoint(SKY_INNER, b.lon);
    bodies.push(
      el(
        'circle',
        b.retrograde
          ? { cx: f(x), cy: f(y), r: 5, fill: NIGHT, stroke: TEAL, 'stroke-width': 1.8 }
          : { cx: f(x), cy: f(y), r: 5, fill: TEAL, 'fill-opacity': 0.9 },
        'astro astro--planeta',
      ),
    );
  }
  // Near a new Moon the two would sit on top of each other: they are moved apart just enough to be seen.
  let sunAt = sun?.lon ?? null;
  let moonAt = moon?.lon ?? null;
  if (sunAt !== null && moonAt !== null) {
    const apart = wrap180(moonAt - sunAt);
    const least = 4.5;
    if (Math.abs(apart) < least) {
      const push = ((least - Math.abs(apart)) / 2) * (apart >= 0 ? 1 : -1);
      sunAt -= push;
      moonAt += push;
    }
  }
  if (sun && sunAt !== null) {
    const [x, y] = skyPoint(SKY_MIDDLE, sunAt);
    bodies.push(
      el('g', {}, 'astro astro--sol', [
        el('circle', { cx: f(x), cy: f(y), r: 13, fill: NIGHT, stroke: GOLD, 'stroke-width': 2.5 }),
        el('circle', { cx: f(x), cy: f(y), r: 3.6, fill: GOLD }),
      ]),
    );
  }
  if (moon && moonAt !== null) {
    const [x, y] = skyPoint(SKY_MIDDLE, moonAt);
    bodies.push(el('g', {}, 'astro astro--lua', moonGlyph(x, y, 14, sun ? moon.lon - sun.lon : 90)));
  }

  out.push(
    el('g', {}, 'ceu', [
      el('g', { fill: 'none', stroke: GOLD }, 'ceu-anel', [
        el('circle', { cx: C, cy: C, r: SKY_OUTER, 'stroke-opacity': 0.72, 'stroke-width': 2.5 }),
        el('circle', { cx: C, cy: C, r: SKY_INNER, 'stroke-opacity': 0.45, 'stroke-width': 1.8 }),
        el('path', { d: signs, 'stroke-opacity': 0.5, 'stroke-width': 1.8 }),
        el('path', { d: ticks, 'stroke-opacity': 0.42, 'stroke-width': 1.5 }),
      ]),
      el('g', {}, 'astros', bodies),
    ]),
  );

  // The Self.
  if (!photo) {
    out.push(el('circle', { cx: C, cy: C, r: 34, fill: 'none', stroke: GOLD, 'stroke-opacity': 0.8, 'stroke-width': 2 }, 'self-anel'));
    out.push(el('circle', { cx: C, cy: C, r: 11, fill: GOLD }, 'self'));
  }

  // The shadows, each on the orbit of its state.
  out.push(
    el(
      'g',
      {},
      'marcas',
      input.marks.slice(0, 13).map((m) => {
        const status = m.status === 'integrada' || m.status === 'em_resolucao' ? m.status : 'ativa';
        const [x, y] = polar(MANDALA_ORBITS[status], m.angle);
        const paint =
          status === 'integrada'
            ? { fill: GOLD, stroke: GOLD, 'stroke-width': 2.5 }
            : status === 'em_resolucao'
              ? { fill: NIGHT, stroke: TEAL, 'stroke-width': 3.2 }
              : { fill: '#5B626B', stroke: '#9AA3AD', 'stroke-width': 2.5 };
        return el('path', { d: diamondPath(x, y, 18), 'stroke-linejoin': 'round', ...paint }, `marca marca--${status}`);
      }),
    ),
  );

  return out;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function nodeToString(node: MandalaNode): string {
  const cls = node.part
    ? ` class="${node.part
        .split(' ')
        .map((p) => `md-${p}`)
        .join(' ')}"`
    : '';
  const attrs = Object.entries(node.attrs ?? {})
    .map(([k, v]) => ` ${k}="${escapeAttr(String(v))}"`)
    .join('');
  const kids = (node.children ?? []).map(nodeToString).join('');
  return kids ? `<${node.tag}${cls}${attrs}>${kids}</${node.tag}>` : `<${node.tag}${cls}${attrs}/>`;
}

function wrap(nodes: MandalaNode[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${MANDALA_SIZE}" height="${MANDALA_SIZE}" viewBox="0 0 ${MANDALA_SIZE} ${MANDALA_SIZE}">${nodes
    .map(nodeToString)
    .join('')}</svg>`;
}

/** The same drawing as a self-contained SVG document. */
export function mandalaSvg(input: MandalaInput, options: MandalaOptions = {}): string {
  return wrap(mandalaNodes(input, options));
}
