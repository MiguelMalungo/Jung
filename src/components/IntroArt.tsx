// The eight scenes of the opening sequence. Each is an inline SVG without text: the words
// of the scene are shown below it by the page. The markup always describes the finished
// drawing; the animations in styles/art.css only say where each part comes from, so a
// scene shown without motion is complete.
import type { CSSProperties, JSX, ReactNode } from 'react';
import type { IntroArt as IntroArtId } from '../../shared/content/intro';

const OURO = 'var(--ouro)';
const AGUA = 'var(--agua)';
const SOMBRA = 'var(--sombra)';
const PAPEL = 'var(--papel)';
const NEVOA = 'var(--nevoa)';
const LINHA = 'var(--linha)';

/* ---------- geometry ---------- */

const n = (v: number): number => Math.round(v * 100) / 100;
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Point at a distance and an angle from a centre. 0° points right, 90° points down. */
function at(cx: number, cy: number, r: number, deg: number): [number, number] {
  return [n(cx + r * Math.cos(rad(deg))), n(cy + r * Math.sin(rad(deg)))];
}

/** Diamond marker: a square standing on one corner. */
function diamond(cx: number, cy: number, h: number): string {
  return `M${n(cx)} ${n(cy - h)}L${n(cx + h)} ${n(cy)}L${n(cx)} ${n(cy + h)}L${n(cx - h)} ${n(cy)}Z`;
}

/** A full circle as a path, so that it can be drawn from a chosen starting angle. */
function ring(cx: number, cy: number, r: number, start = -90, clockwise = true): string {
  const [x0, y0] = at(cx, cy, r, start);
  const [x1, y1] = at(cx, cy, r, start + 180);
  const sweep = clockwise ? 1 : 0;
  return `M${x0} ${y0}A${r} ${r} 0 1 ${sweep} ${x1} ${y1}A${r} ${r} 0 1 ${sweep} ${x0} ${y0}`;
}

/** Point of a tilted ellipse at a parameter angle. */
function ovalPoint(cx: number, cy: number, rx: number, ry: number, tilt: number, deg: number): [number, number] {
  const x = rx * Math.cos(rad(deg));
  const y = ry * Math.sin(rad(deg));
  return [n(cx + x * Math.cos(rad(tilt)) - y * Math.sin(rad(tilt))), n(cy + x * Math.sin(rad(tilt)) + y * Math.cos(rad(tilt)))];
}

/** A tilted ellipse as a path. */
function oval(cx: number, cy: number, rx: number, ry: number, tilt: number, start = 0): string {
  const [x0, y0] = ovalPoint(cx, cy, rx, ry, tilt, start);
  const [x1, y1] = ovalPoint(cx, cy, rx, ry, tilt, start + 180);
  return `M${x0} ${y0}A${rx} ${ry} ${tilt} 1 1 ${x1} ${y1}A${rx} ${ry} ${tilt} 1 1 ${x0} ${y0}`;
}

/** Open arrowhead whose tip sits at (x, y) and points along the given angle. */
function arrow(x: number, y: number, deg: number, size = 6): string {
  const [ax, ay] = at(x, y, size, deg + 152);
  const [bx, by] = at(x, y, size, deg - 152);
  return `M${ax} ${ay}L${n(x)} ${n(y)}L${bx} ${by}`;
}

/** Piece of a spiral around the origin, turning clockwise from (r0, startDeg) to (r1, startDeg + sweepDeg). */
function spiral(r0: number, r1: number, startDeg: number, sweepDeg: number): string {
  const slope = (r1 - r0) / rad(sweepDeg);
  const point = (d: number): [number, number] => {
    const r = r0 + (r1 - r0) * (d / sweepDeg);
    const a = rad(startDeg + d);
    return [r * Math.cos(a), r * Math.sin(a)];
  };
  const tangent = (d: number): [number, number] => {
    const r = r0 + (r1 - r0) * (d / sweepDeg);
    const a = rad(startDeg + d);
    return [slope * Math.cos(a) - r * Math.sin(a), slope * Math.sin(a) + r * Math.cos(a)];
  };
  const step = 25;
  const [sx, sy] = point(0);
  let d = `M${n(sx)} ${n(sy)}`;
  for (let s = 0; s < sweepDeg - 0.001; s += step) {
    const e = Math.min(s + step, sweepDeg);
    const k = rad(e - s) / 3;
    const [x0, y0] = point(s);
    const [tx0, ty0] = tangent(s);
    const [x1, y1] = point(e);
    const [tx1, ty1] = tangent(e);
    d += `C${n(x0 + tx0 * k)} ${n(y0 + ty0 * k)} ${n(x1 - tx1 * k)} ${n(y1 - ty1 * k)} ${n(x1)} ${n(y1)}`;
  }
  return d;
}

/* ---------- timing ---------- */

type Style = CSSProperties & { [K in `--art-${string}`]?: string };

/** Start and length of an animation, in seconds. */
function anim(delay: number, duration: number): Style {
  return { animationDelay: `${delay}s`, animationDuration: `${duration}s` };
}

/**
 * Timing for "art-from", plus where the part starts: an offset, a turn and a size that the
 * animation undoes. All four values are always set, because custom properties are inherited
 * and a part nested inside another moving part must not pick up its parent's offset.
 */
function from(delay: number, duration: number, start: { x?: number; y?: number; r?: number; s?: number }): Style {
  return {
    ...anim(delay, duration),
    '--art-x': `${start.x ?? 0}px`,
    '--art-y': `${start.y ?? 0}px`,
    '--art-r': `${start.r ?? 0}deg`,
    '--art-s': `${start.s ?? 1}`,
  };
}

/* ---------- shared pieces ---------- */

function Scene({ id, children }: { id: IntroArtId; children: ReactNode }): JSX.Element {
  return (
    <svg
      className={`art-intro art-intro--${id}`}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 320 320"
      width="100%"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

function Glow({ id, x, y, r, opacity = 0.42 }: { id: string; x: number; y: number; r: number; opacity?: number }): JSX.Element {
  return (
    <>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={OURO} stopOpacity={opacity} />
          <stop offset="1" stopColor={OURO} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r} fill={`url(#${id})`} />
    </>
  );
}

/** The limbs of one side of the round being: two arms above, two longer legs below. */
const LIMBS: { deg: number; reach: number }[] = [
  { deg: -60, reach: 1.27 },
  { deg: -35, reach: 1.27 },
  { deg: 50, reach: 1.33 },
  { deg: 75, reach: 1.33 },
];

/** One arm or leg: a short stroke outside the outline, on the right (1) or the left (-1). */
function limb(R: number, side: -1 | 1, { deg, reach }: { deg: number; reach: number }): string {
  const a = side > 0 ? deg : 180 - deg;
  const [x0, y0] = at(0, 0, R * 1.09, a);
  const [x1, y1] = at(0, 0, R * reach, a);
  return `M${x0} ${y0}L${x1} ${y1}`;
}

/**
 * One half of Plato's round being, drawn around the being's centre: half of the outline
 * and of the inner ring, half of the diamond at the centre, two arms and two legs.
 */
function Half({ side, R, color, dashed, cut = true }: {
  side: -1 | 1;
  R: number;
  color: string;
  dashed?: boolean;
  cut?: boolean;
}): JSX.Element {
  const flag = side > 0 ? 1 : 0;
  const r = n(R * 0.58);
  const h = n(R * 0.1);
  const dash = dashed ? '3 4' : undefined;
  return (
    <g stroke={color}>
      <path d={`M0 ${-R}A${R} ${R} 0 0 ${flag} 0 ${R}`} strokeWidth="1.5" strokeDasharray={dash} />
      <path d={`M0 ${-r}A${r} ${r} 0 0 ${flag} 0 ${r}`} strokeWidth="1.1" strokeDasharray={dash} />
      {cut ? <path d={`M0 ${-R}V${R}`} strokeWidth="1" opacity="0.7" strokeDasharray={dash} /> : null}
      <path d={`M0 ${-h}L${side * h} 0L0 ${h}Z`} fill={color} stroke="none" />
      <path d={LIMBS.map((l) => limb(R, side, l)).join('')} strokeWidth="1.25" strokeDasharray={dash} />
    </g>
  );
}

/* ---------- 1. inteiros: the round double being, drawn stroke by stroke ---------- */

function Inteiros(): JSX.Element {
  const R = 86;
  const r = n(R * 0.58);
  const h = n(R * 0.1);
  return (
    <Scene id="inteiros">
      <path className="art-draw" pathLength={1} d="M160 28V292" stroke={LINHA} strokeWidth="1" style={anim(0, 0.9)} />
      <path className="art-draw" pathLength={1} d="M28 160H292" stroke={LINHA} strokeWidth="1" style={anim(0.1, 0.9)} />
      <g className="art-fade" style={anim(3.5, 1.3)}>
        <g className="art-loop-breathe">
          <Glow id="art-inteiros-brilho" x={160} y={160} r={52} opacity={0.32} />
        </g>
      </g>
      <g transform="translate(160 160)">
        <g className="art-loop-sway">
          {/* the outline, in one continuous movement: down the left in gold, up the right in teal */}
          <path className="art-draw" pathLength={1} d={`M0 ${-R}A${R} ${R} 0 0 0 0 ${R}`} stroke={OURO} strokeWidth="1.5" style={anim(0.3, 0.95)} />
          <path className="art-draw" pathLength={1} d={`M0 ${R}A${R} ${R} 0 0 0 0 ${-R}`} stroke={AGUA} strokeWidth="1.5" style={anim(1.2, 0.95)} />
          {/* the inner ring, both sides at once, closing at the bottom */}
          <path className="art-draw" pathLength={1} d={`M0 ${-r}A${r} ${r} 0 0 0 0 ${r}`} stroke={OURO} strokeWidth="1.1" style={anim(2, 0.9)} />
          <path className="art-draw" pathLength={1} d={`M0 ${-r}A${r} ${r} 0 0 1 0 ${r}`} stroke={AGUA} strokeWidth="1.1" style={anim(2, 0.9)} />
          {/* one centre, two sides */}
          <g className="art-pop" style={anim(2.8, 0.6)}>
            <path d={`M0 ${-h}L${-h} 0L0 ${h}Z`} fill={OURO} />
            <path d={`M0 ${-h}L${h} 0L0 ${h}Z`} fill={AGUA} />
          </g>
          {/* four arms and four legs */}
          {LIMBS.map((l, i) => (
            <path key={l.deg} className="art-draw" pathLength={1} d={limb(R, -1, l)} stroke={OURO} strokeWidth="1.25" style={anim(3.15 + i * 0.1, 0.45)} />
          ))}
          {LIMBS.map((l, i) => (
            <path key={l.deg} className="art-draw" pathLength={1} d={limb(R, 1, l)} stroke={AGUA} strokeWidth="1.25" style={anim(3.55 + i * 0.1, 0.45)} />
          ))}
        </g>
      </g>
    </Scene>
  );
}

/* ---------- 2. corte: the cut, and the two halves drifting apart ---------- */

function Corte(): JSX.Element {
  const R = 86;
  const halves: { side: -1 | 1; color: string; x: number; y: number; turn: number }[] = [
    { side: -1, color: OURO, x: -27, y: 5, turn: -6 },
    { side: 1, color: AGUA, x: 27, y: -5, turn: 6 },
  ];
  return (
    <Scene id="corte">
      <path d="M30 160H290" stroke={LINHA} strokeWidth="1" />
      <path className="art-corte-raio" pathLength={1} d="M160 12V308" stroke={PAPEL} strokeWidth="1.25" opacity="0.28" />
      {halves.map(({ side, color, x, y, turn }) => (
        <g key={side} transform={`translate(${160 + x} ${160 + y})`}>
          <g className="art-from" style={from(0.8, 2.6, { x: -x, y: -y })}>
            <g transform={`rotate(${turn})`}>
              <g className="art-from" style={from(0.8, 2.6, { r: -turn })}>
                <g className={side < 0 ? 'art-loop-float' : 'art-loop-float art-loop-float--b'}>
                  <Half side={side} R={R} color={color} cut={false} />
                  <path className="art-fade" d={`M0 ${-R}V${R}`} stroke={color} strokeWidth="1" opacity="0.7" style={anim(0.75, 0.5)} />
                </g>
              </g>
            </g>
          </g>
        </g>
      ))}
    </Scene>
  );
}

/* ---------- 3. procura: looking outside, finding the other half inside ---------- */

function Procura(): JSX.Element {
  const R = 58;
  const px = 124;
  const py = 190;
  return (
    <Scene id="procura">
      <g className="art-fade" style={anim(3.5, 1.3)}>
        <g className="art-loop-breathe">
          <Glow id="art-procura-brilho" x={px} y={py} r={40} opacity={0.3} />
        </g>
      </g>

      {/* the half that was looked for outside: far away, and fading */}
      <g transform="translate(238 86) rotate(14)">
        <g className="art-procura-longe" opacity="0.3">
          <g className="art-procura-deriva">
            <Half side={1} R={34} color={AGUA} />
          </g>
        </g>
      </g>

      {/* the search goes out and comes back */}
      <path
        className="art-draw"
        pathLength={1}
        d="M134 172C160 148 178 122 204 112C226 104 238 130 222 148C206 166 180 180 160 188"
        stroke={AGUA}
        strokeWidth="1"
        opacity="0.75"
        style={anim(1.7, 1.5)}
      />
      <path className="art-fade" d={arrow(159, 188.4, 158, 6)} stroke={AGUA} strokeWidth="1" opacity="0.75" style={anim(3.1, 0.3)} />

      <g transform={`translate(${px} ${py})`}>
        {/* the other half, found inside: not lived yet, so still dashed */}
        <g className="art-fade" style={anim(3.1, 1.2)}>
          <g className="art-loop-breathe art-loop-breathe--soft">
            <path d={`M0 ${-R}A${R} ${R} 0 0 1 0 ${R}Z`} fill={AGUA} fillOpacity="0.07" />
            <Half side={1} R={R} color={AGUA} dashed cut={false} />
          </g>
        </g>
        {/* you: the half that went looking */}
        <g className="art-procura-vaguear">
          <Half side={-1} R={R} color={OURO} />
        </g>
      </g>
    </Scene>
  );
}

/* ---------- 4. sombra: the darker twin that stays behind you ---------- */

function Sombra(): JSX.Element {
  const base = 254;
  const x = 142;
  const k = 1.25;
  const shift = 46;
  // the figure in front, and the same figure a quarter larger for the twin
  const head = { y: base - 132, r: 27 };
  const body = (s: number): string => `M${n(-48 * s)} 0V${n(-44 * s)}a${n(48 * s)} ${n(48 * s)} 0 0 1 ${n(96 * s)} 0V0`;
  return (
    <Scene id="sombra">
      <defs>
        {/* everything except the figure in front (and a small margin around it) */}
        <clipPath id="art-sombra-atras">
          <path
            clipRule="evenodd"
            d={`M0 0H320V320H0Z${ring(x, head.y, head.r + 5)}ZM${x - 53} ${base + 6}V${base - 44}a53 53 0 0 1 106 0V${base + 6}Z`}
          />
        </clipPath>
      </defs>
      <path className="art-draw" pathLength={1} d={`M36 ${base}H284`} stroke={LINHA} strokeWidth="1" style={anim(0, 0.9)} />

      {/* the twin, behind */}
      <g clipPath="url(#art-sombra-atras)">
        <g transform={`translate(${x + shift} ${base})`}>
          <g className="art-from" style={from(1.5, 2.6, { x: -shift, s: 1 / k })}>
            <g className="art-loop-swell">
              <g stroke={SOMBRA} strokeWidth="1.25" strokeDasharray="4 4" fill={SOMBRA} fillOpacity="0.3">
                <circle cx="0" cy={n(-132 * k)} r={n(head.r * k)} />
                <path d={body(k)} />
              </g>
            </g>
          </g>
        </g>
      </g>

      {/* you, in front */}
      <g stroke={OURO} strokeWidth="1.5">
        <path className="art-draw" pathLength={1} d={ring(x, head.y, head.r)} style={anim(0.2, 1)} />
        <g transform={`translate(${x} ${base})`}>
          <path className="art-draw" pathLength={1} d={body(1)} style={anim(0.6, 1)} />
        </g>
      </g>
    </Scene>
  );
}

/* ---------- 5. outro: the inner image thrown onto a blank screen ---------- */

function Outro(): JSX.Element {
  const base = 264;
  const hx = 64;
  const hy = 158;
  return (
    <Scene id="outro">
      <path className="art-draw" pathLength={1} d={`M16 ${base}H304`} stroke={LINHA} strokeWidth="1" style={anim(0, 0.9)} />

      {/* the blank screen */}
      <path
        className="art-draw"
        pathLength={1}
        d={`M196 ${base - 14}V66H298V${base - 14}Z`}
        stroke={NEVOA}
        strokeWidth="1"
        opacity="0.75"
        style={anim(0.5, 1.2)}
      />
      <path className="art-fade" d={`M208 ${base - 14}V${base}M286 ${base - 14}V${base}`} stroke={NEVOA} strokeWidth="1" opacity="0.75" style={anim(1.2, 0.5)} />

      {/* the beam */}
      <g transform={`translate(${hx} ${hy})`}>
        <g className="art-from-fade" style={from(1.9, 1.3, { s: 0.02 })}>
          <g className="art-loop-flicker">
            <path d={`M0 0L${196 - hx} ${72 - hy}V${base - 20 - hy}Z`} fill={AGUA} fillOpacity="0.07" />
            <path d={`M0 0L${196 - hx} ${72 - hy}M0 0L${196 - hx} ${base - 20 - hy}`} stroke={AGUA} strokeWidth="1" strokeDasharray="4 4" />
          </g>
        </g>
      </g>

      {/* the image on the screen: thrown there, so drawn in dashes, and as unsteady as the beam */}
      <g className="art-fade" style={anim(2.9, 1.5)}>
        <g className="art-loop-flicker">
          <g stroke={AGUA} strokeWidth="1.25" strokeDasharray="3 3.5" fill={AGUA} fillOpacity="0.1">
            <circle cx="247" cy="132" r="21" />
            <path d={`M209 ${base - 14}V206a38 38 0 0 1 76 0V${base - 14}`} />
          </g>
        </g>
      </g>
      <g transform="translate(247 132)">
        <path className="art-pop" d={diamond(0, 0, 5)} fill={AGUA} style={anim(4, 0.5)} />
      </g>

      {/* you, and the image you carry inside */}
      <g stroke={OURO} strokeWidth="1.5">
        <path className="art-draw" pathLength={1} d={ring(hx, hy, 23)} style={anim(0.1, 0.9)} />
        <path className="art-draw" pathLength={1} d={`M${hx - 40} ${base}V${base - 30}a40 40 0 0 1 80 0V${base}`} style={anim(0.4, 1)} />
      </g>
      <g transform={`translate(${hx} ${hy})`}>
        <path className="art-pop" d={diamond(0, 0, 5)} fill={AGUA} style={anim(1.4, 0.5)} />
      </g>
    </Scene>
  );
}

/* ---------- 6. self: the circles assemble around the centre ---------- */

function Self(): JSX.Element {
  const c = 160;
  const ticks = [0, 90, 180, 270].map((deg) => {
    const [x0, y0] = at(c, c, 125, deg);
    const [x1, y1] = at(c, c, 135, deg);
    return `M${x0} ${y0}L${x1} ${y1}`;
  });
  return (
    <Scene id="self">
      <path className="art-draw" pathLength={1} d={`M${c} 16V304`} stroke={LINHA} strokeWidth="1" style={anim(0, 0.9)} />
      <path className="art-draw" pathLength={1} d={`M16 ${c}H304`} stroke={LINHA} strokeWidth="1" style={anim(0.1, 0.9)} />
      <path className="art-fade" d={diamond(c, c, 130)} stroke={LINHA} strokeWidth="1" style={anim(0.5, 1.2)} />

      <g className="art-fade" style={anim(3.3, 1.5)}>
        <g className="art-loop-breathe">
          <Glow id="art-self-brilho" x={c} y={c} r={44} />
        </g>
      </g>

      {/* the whole */}
      <path className="art-draw" pathLength={1} d={ring(c, c, 130)} stroke={OURO} strokeWidth="1.1" opacity="0.9" style={anim(0.3, 1.7)} />
      <path className="art-fade" d={ticks.join('')} stroke={OURO} strokeWidth="1.1" style={anim(1.6, 0.6)} />

      {/* what is not seen, turning very slowly */}
      <g transform={`translate(${c} ${c})`}>
        <g className="art-from-fade" style={from(0.9, 1.6, { r: -70, s: 1.12 })}>
          <g className="art-loop-turn">
            <circle r="92" stroke={SOMBRA} strokeWidth="1.25" strokeDasharray="3 5" />
            <g transform={`translate(${at(0, 0, 92, 152).join(' ')})`}>
              <path d={diamond(0, 0, 6)} fill={SOMBRA} />
            </g>
          </g>
        </g>
      </g>

      {/* the inner image of the Other */}
      <path className="art-draw" pathLength={1} d={ring(c, c, 54, 200)} stroke={AGUA} strokeWidth="1.1" style={anim(1.5, 1.3)} />
      <g transform={`translate(${at(c, c, 54, -58).join(' ')})`}>
        <path className="art-pop" d={diamond(0, 0, 6)} fill={AGUA} style={anim(2.7, 0.5)} />
      </g>

      {/* the centre */}
      <path className="art-draw" pathLength={1} d={ring(c, c, 17, 90)} stroke={OURO} strokeWidth="1.25" style={anim(2.3, 0.9)} />
      <g transform={`translate(${c} ${c})`}>
        <circle className="art-pop" r="5" fill={OURO} style={anim(3, 0.6)} />
      </g>
    </Scene>
  );
}

/* ---------- 7. destino: the same loop, again and again, and one point of light ---------- */

function Destino(): JSX.Element {
  const cx = 160;
  const cy = 166;
  const rx = 122;
  const ry = 78;
  const tilt = -22;
  const [lx, ly] = ovalPoint(cx, cy, rx, ry, tilt, -64);
  const squash = ry / rx;
  return (
    <Scene id="destino">
      {/* what is not seen, at the centre of the repetition */}
      <g className="art-fade" style={anim(0, 1)}>
        <circle cx={cx} cy={cy} r="15" stroke={SOMBRA} strokeWidth="1.25" strokeDasharray="3 4" fill={SOMBRA} fillOpacity="0.22" />
      </g>

      {/* the same loop, traced four times */}
      <path className="art-draw" pathLength={1} d={oval(cx + 2, cy - 2, rx - 5, ry + 5, tilt + 3.5, 150)} stroke={SOMBRA} strokeWidth="1" style={anim(0.3, 1.5)} />
      <path className="art-draw" pathLength={1} d={oval(cx - 2, cy + 2, rx + 3, ry - 4, tilt - 3, 150)} stroke={SOMBRA} strokeWidth="1" style={anim(1.05, 1.5)} />
      <path className="art-draw" pathLength={1} d={oval(cx + 1, cy + 2, rx - 2, ry + 2, tilt + 1.5, 150)} stroke={SOMBRA} strokeWidth="1" style={anim(1.8, 1.5)} />
      <path className="art-draw" pathLength={1} d={oval(cx, cy, rx, ry, tilt, 150)} stroke={NEVOA} strokeWidth="1.1" style={anim(2.55, 1.5)} />

      {/* someone going round it */}
      <g className="art-fade" style={anim(3.2, 0.8)}>
        <g transform={`translate(${cx} ${cy}) rotate(${tilt}) scale(1 ${n(squash)})`}>
          <g className="art-loop-orbit">
            <g transform={`translate(${rx} 0)`}>
              <g className="art-loop-orbit art-loop-orbit--back">
                <g transform={`scale(1 ${n(1 / squash)}) rotate(${-tilt})`}>
                  <path d={diamond(0, 0, 5)} fill={NEVOA} />
                </g>
              </g>
            </g>
          </g>
        </g>
      </g>

      {/* the point where it is seen */}
      <g className="art-fade" style={anim(4, 1.2)}>
        <g className="art-loop-breathe">
          <Glow id="art-destino-brilho" x={lx} y={ly} r={26} />
        </g>
      </g>
      <g transform={`translate(${lx} ${ly})`}>
        <circle className="art-pop" r="4" fill={OURO} style={anim(4, 0.6)} />
      </g>
    </Scene>
  );
}

/* ---------- 8. caminho: five shadows on the outer orbit, one on its way in ---------- */

function Caminho(): JSX.Element {
  const c = 160;
  const outer = 130;
  const inner = 54;
  const startDeg = -72;
  const sweep = 200;
  const endDeg = startDeg + sweep;
  const others = [0, 72, 144, 216];
  const [ox, oy] = at(c, c, outer, startDeg);
  return (
    <Scene id="caminho">
      <path className="art-draw" pathLength={1} d={`M${c} 16V304`} stroke={LINHA} strokeWidth="1" style={anim(0, 0.9)} />
      <path className="art-draw" pathLength={1} d={`M16 ${c}H304`} stroke={LINHA} strokeWidth="1" style={anim(0.1, 0.9)} />

      {/* the three orbits of the map: active, being resolved, integrated */}
      <circle className="art-fade" cx={c} cy={c} r={outer} stroke={SOMBRA} strokeWidth="1" strokeDasharray="1 5" style={anim(0.2, 1.2)} />
      <circle className="art-fade" cx={c} cy={c} r="92" stroke={AGUA} strokeWidth="1" strokeOpacity="0.45" style={anim(0.5, 1.2)} />
      <circle className="art-fade" cx={c} cy={c} r={inner} stroke={OURO} strokeWidth="1" strokeOpacity="0.5" style={anim(0.8, 1.2)} />

      {/* the centre */}
      <g className="art-fade" style={anim(4.1, 1.4)}>
        <g className="art-loop-breathe">
          <Glow id="art-caminho-luz" x={c} y={c} r={40} />
        </g>
      </g>
      <path className="art-draw" pathLength={1} d={ring(c, c, 17, 90)} stroke={OURO} strokeWidth="1" opacity="0.8" style={anim(0.9, 0.9)} />
      <g transform={`translate(${c} ${c})`}>
        <circle className="art-pop" r="5" fill={OURO} style={anim(1.1, 0.6)} />
      </g>

      {/* four shadows that stay where they are, for now */}
      {others.map((deg, i) => (
        <g key={deg} transform={`translate(${at(c, c, outer, deg).join(' ')})`}>
          <path className="art-pop" d={diamond(0, 0, 8.5)} fill={SOMBRA} stroke={NEVOA} strokeWidth="1.25" style={anim(1.45 + i * 0.15, 0.5)} />
        </g>
      ))}

      {/* the fifth: the place it left, the way it took, and where it is now */}
      <path className="art-fade" d={diamond(ox, oy, 8.5)} stroke={SOMBRA} strokeWidth="1" strokeDasharray="2 3" style={anim(2.4, 0.8)} />
      <g transform={`translate(${c} ${c})`}>
        <path className="art-draw art-caminho-rasto" pathLength={1} d={spiral(outer, inner, startDeg, sweep)} stroke={AGUA} strokeWidth="1" opacity="0.8" style={anim(2.3, 2.3)} />
        <g transform={`rotate(${endDeg})`}>
          <g className="art-from art-ease-both" style={from(2.3, 2.3, { r: -sweep })}>
            <g transform={`translate(${inner} 0)`}>
              <g className="art-from art-ease-both" style={from(2.3, 2.3, { x: outer - inner })}>
                <g transform={`rotate(${-endDeg})`}>
                  <g className="art-from art-ease-both" style={from(2.3, 2.3, { r: sweep })}>
                    <g className="art-pop" style={anim(1.3, 0.5)}>
                      <path className="art-caminho-ouro" d={diamond(0, 0, 8.5)} fill={OURO} stroke={OURO} strokeWidth="1.25" style={anim(3.9, 0.9)} />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>
        </g>
      </g>
    </Scene>
  );
}

/* ---------- entry ---------- */

export function IntroArt({ id }: { id: IntroArtId }): JSX.Element {
  switch (id) {
    case 'inteiros':
      return <Inteiros />;
    case 'corte':
      return <Corte />;
    case 'procura':
      return <Procura />;
    case 'sombra':
      return <Sombra />;
    case 'outro':
      return <Outro />;
    case 'self':
      return <Self />;
    case 'destino':
      return <Destino />;
    case 'caminho':
      return <Caminho />;
  }
}
