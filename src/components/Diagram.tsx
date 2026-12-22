// The nine explanatory diagrams of the lessons. Each one is a static inline SVG drawn
// with the app's colour tokens: gold for what is conscious or integrated, teal for the
// inner image of the Other and for what is in motion, graphite for what is not seen.
// Styles for the labels live in styles/art.css.
import type { JSX, ReactNode } from 'react';
import { figureWord } from '../../shared/content/lessons';
import type { DiagramId } from '../../shared/content/lessons';

const OURO = 'var(--ouro)';
const AGUA = 'var(--agua)';
const SOMBRA = 'var(--sombra)';
const PAPEL = 'var(--papel)';
const NEVOA = 'var(--nevoa)';
const LINHA = 'var(--linha)';

type Gender = string | null | undefined;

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

/** Circular arc from one angle to another, clockwise when the second is larger. */
function arc(cx: number, cy: number, r: number, from: number, to: number): string {
  const [x0, y0] = at(cx, cy, r, from);
  const [x1, y1] = at(cx, cy, r, to);
  return `M${x0} ${y0}A${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${x1} ${y1}`;
}

/** Open arrowhead whose tip sits at (x, y) and points along the given angle. */
function arrow(x: number, y: number, deg: number, size = 5.5): string {
  const [ax, ay] = at(x, y, size, deg + 152);
  const [bx, by] = at(x, y, size, deg - 152);
  return `M${ax} ${ay}L${n(x)} ${n(y)}L${bx} ${by}`;
}

/** Archimedean spiral that turns clockwise from radius r0 to r1, as smooth curve segments. */
function spiral(cx: number, cy: number, r0: number, r1: number, startDeg: number, sweepDeg: number): string {
  const slope = (r1 - r0) / rad(sweepDeg);
  const point = (d: number): [number, number] => {
    const r = r0 + (r1 - r0) * (d / sweepDeg);
    const a = rad(startDeg + d);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };
  const tangent = (d: number): [number, number] => {
    const r = r0 + (r1 - r0) * (d / sweepDeg);
    const a = rad(startDeg + d);
    return [slope * Math.cos(a) - r * Math.sin(a), slope * Math.sin(a) + r * Math.cos(a)];
  };
  const step = 30;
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

const capitalise = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- shared pieces ---------- */

function Frame({ height, label, children }: { height: number; label: string; children: ReactNode }): JSX.Element {
  return (
    <svg
      className="art-diagram"
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 320 ${height}`}
      width="100%"
      role="img"
      aria-label={label}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

interface LabelProps {
  x: number;
  y: number;
  quiet?: boolean;
  anchor?: 'start' | 'middle' | 'end';
  children: ReactNode;
}

/** A line of text. The attributes repeat what art.css sets, so the drawing also reads without the stylesheet. */
function Label({ x, y, quiet, anchor = 'start', children }: LabelProps): JSX.Element {
  return (
    <text
      className={quiet ? 'art-label art-label--quiet' : 'art-label'}
      x={x}
      y={y}
      textAnchor={anchor}
      fill={quiet ? NEVOA : PAPEL}
      fontSize={quiet ? 11 : 12}
      stroke="none"
    >
      {children}
    </text>
  );
}

/** Head and shoulders, standing on the line y = base. */
function Bust({ x, base, scale = 1, stroke, width = 1.25, dash, fill, fillOpacity }: {
  x: number;
  base: number;
  scale?: number;
  stroke: string;
  width?: number;
  dash?: string;
  fill?: string;
  fillOpacity?: number;
}): JSX.Element {
  const s = scale;
  const body = `M${n(x - 17 * s)} ${n(base)}V${n(base - 14 * s)}a${n(17 * s)} ${n(17 * s)} 0 0 1 ${n(34 * s)} 0V${n(base)}`;
  return (
    <g stroke={stroke} strokeWidth={width} strokeDasharray={dash} fill={fill ?? 'none'} fillOpacity={fillOpacity}>
      <circle cx={n(x)} cy={n(base - 47 * s)} r={n(10 * s)} />
      <path d={body} />
    </g>
  );
}

/* ---------- 1. camadas: the two storeys of attraction ---------- */

function Camadas(): JSX.Element {
  const ground: string[] = [];
  for (let x = 18; x <= 306; x += 12) ground.push(`M${x} 206l-6 8`);
  return (
    <Frame
      height={224}
      label="Casa em corte com dois andares. Em baixo, a biologia: o que te faz olhar. Em cima, a psicologia: o que te prende."
    >
      <rect x="20" y="22" width="280" height="90" fill={AGUA} fillOpacity="0.05" />
      <path d={ground.join('')} stroke={LINHA} strokeWidth="1" />
      <path d="M12 22H308M20 22V206M300 22V206M20 112H300M20 116H300" stroke={NEVOA} strokeWidth="1" opacity="0.5" />
      <path d="M8 206H312" stroke={NEVOA} strokeWidth="1.25" opacity="0.8" />
      {/* stairs from the lower storey to the upper one */}
      <path d="M228 206v-15h11v-15h11v-15h11v-15h11v-15h11v-15h9" stroke={NEVOA} strokeWidth="1" opacity="0.5" />

      {/* upper storey: the psyche, something that keeps turning */}
      <path d={spiral(56, 67, 2.5, 19, 200, 810)} stroke={AGUA} strokeWidth="1.25" />
      <Label x={96} y={56}>Psicologia</Label>
      <Label x={96} y={72} quiet>o que te prende</Label>
      <Label x={96} y={87} quiet>idealizar, repetir, não esquecer</Label>

      {/* lower storey: the body, the look */}
      <path d="M32 160Q56 139 80 160Q56 181 32 160Z" stroke={OURO} strokeWidth="1.25" />
      <circle cx="56" cy="160" r="8" stroke={OURO} strokeWidth="1.25" />
      <path d={diamond(56, 160, 2.8)} fill={OURO} />
      <Label x={96} y={150}>Biologia</Label>
      <Label x={96} y={166} quiet>o que te faz olhar</Label>
      <Label x={96} y={181} quiet>saúde, energia, sinais</Label>
    </Frame>
  );
}

/* ---------- 2. psique: the map of the regions ---------- */

function Psique({ gender }: { gender: Gender }): JSX.Element {
  const cx = 160;
  const cy = 166;
  const R = 106;
  const limiar = 128;
  const half = Math.sqrt(R * R - (cy - limiar) * (cy - limiar));
  const figura = capitalise(figureWord(gender));
  return (
    <Frame
      height={306}
      label={`Mapa da psique. O círculo inteiro é o Self, com o centro a ouro. Por fora, em cima, a persona. Na parte consciente, o ego. Abaixo do limiar, no inconsciente, a sombra e, mais fundo, a imagem interior do Outro: ${figureWord(gender)}.`}
    >
      <defs>
        <radialGradient id="art-psique-brilho">
          <stop offset="0" stopColor={OURO} stopOpacity="0.45" />
          <stop offset="1" stopColor={OURO} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* construction */}
      <path d={`M${cx} 44V276`} stroke={LINHA} strokeWidth="1" />
      <path d={`M${cx - 14} ${cy}H${cx + 14}`} stroke={LINHA} strokeWidth="1" />

      {/* the whole */}
      <circle cx={cx} cy={cy} r={R} stroke={OURO} strokeWidth="1.1" opacity="0.85" />

      {/* persona: the face turned to the world */}
      <path d={arc(cx, cy, R + 8, -124, -56)} stroke={OURO} strokeWidth="1.5" />
      <Label x={cx} y={30} anchor="middle">Persona</Label>

      {/* threshold of consciousness */}
      <path d={`M${n(cx - half)} ${limiar}H${n(cx + half)}`} stroke={NEVOA} strokeWidth="1" strokeDasharray="2 5" opacity="0.8" />
      <Label x={244} y={121} anchor="end" quiet>Consciente</Label>
      <Label x={244} y={143} anchor="end" quiet>Inconsciente</Label>

      {/* ego */}
      <circle cx={cx} cy={98} r={12} stroke={OURO} strokeWidth="1.25" fill={OURO} fillOpacity="0.1" />
      <path d={diamond(cx, 98, 3)} fill={OURO} />
      <Label x={180} y={102}>Ego</Label>

      {/* shadow: just under the threshold, behind the ego */}
      <path d={`M${cx - 6} 108L132 144`} stroke={SOMBRA} strokeWidth="1" strokeDasharray="2 4" />
      <circle cx={126} cy={154} r={12} stroke={SOMBRA} strokeWidth="1.25" strokeDasharray="3 3.5" fill={SOMBRA} fillOpacity="0.25" />
      <Label x={106} y={158} anchor="end">Sombra</Label>

      {/* Self: the centre */}
      <circle cx={cx} cy={cy} r={17} fill="url(#art-psique-brilho)" />
      <circle cx={cx} cy={cy} r={3.5} fill={OURO} />
      <Label x={178} y={170}>Self</Label>
      <Label x={178} y={184} quiet>centro e todo</Label>

      {/* anima or animus: the face turned inward */}
      <path d={arc(cx, cy, R - 10, 56, 124)} stroke={AGUA} strokeWidth="1.25" strokeDasharray="3 3.5" />
      <path d={diamond(cx, cy + R - 10, 4.5)} fill={AGUA} />
      <Label x={cx} y={294} anchor="middle">{figura}</Label>
    </Frame>
  );
}

/* ---------- 3. projecao: the cinema ---------- */

function Projecao(): JSX.Element {
  const base = 160;
  const lens: [number, number] = [50, 71];
  return (
    <Frame
      height={204}
      label="Uma sala de cinema vista de lado. Atrás de ti, o projetor: o teu inconsciente. O feixe passa por cima da tua cabeça e cai sobre a outra pessoa, que serve de ecrã. O que vês nela é a tua imagem."
    >
      <path d={`M12 ${base}H308`} stroke={LINHA} strokeWidth="1" />

      {/* the beam */}
      <path d={`M${lens[0]} ${lens[1]}L246 100V${base}Z`} fill={AGUA} fillOpacity="0.06" />
      <path d={`M${lens[0]} ${lens[1]}L246 100M${lens[0]} ${lens[1]}L246 ${base}`} stroke={AGUA} strokeWidth="1" strokeDasharray="4 4" />

      {/* the projector, behind and out of sight */}
      <g stroke={SOMBRA} strokeWidth="1.25">
        <rect x="14" y="62" width="29" height="18" rx="2" fill={SOMBRA} fillOpacity="0.2" />
        <path d="M43 66h7v10h-7" />
        <circle cx="21.5" cy="55" r="6" />
        <circle cx="35.5" cy="55" r="6" />
        <path d={`M28.5 80V${base}`} strokeDasharray="2 4" />
      </g>
      <Label x={14} y={18}>Projetor</Label>
      <Label x={14} y={32} quiet>o teu inconsciente</Label>

      {/* you, looking ahead */}
      <Bust x={112} base={base} stroke={OURO} />
      <path d="M124 112H236" stroke={OURO} strokeWidth="1" opacity="0.9" />
      <path d={arrow(237, 112, 0, 5)} stroke={OURO} strokeWidth="1" />
      <Label x={112} y={178} anchor="middle">Tu</Label>

      {/* the other person, and the image you lay over them */}
      <Bust x={262} base={base} stroke={NEVOA} width={1} />
      <path
        d={`M238 ${base}V146A24 24 0 0 1 250.11 125.15A17 17 0 1 1 273.89 125.15A24 24 0 0 1 286 146V${base}`}
        stroke={AGUA}
        strokeWidth="1.25"
        strokeDasharray="3 3.5"
        fill={AGUA}
        fillOpacity="0.08"
      />
      <Label x={262} y={84} anchor="middle">A tua imagem</Label>
      <Label x={262} y={178} anchor="middle">Ecrã</Label>
      <Label x={262} y={192} anchor="middle" quiet>a outra pessoa</Label>

      {/* how far behind */}
      <path d="M16 174H92M16 170v8M92 170v8" stroke={NEVOA} strokeWidth="1" opacity="0.6" />
      <Label x={54} y={192} anchor="middle" quiet>Atrás de ti</Label>
    </Frame>
  );
}

/* ---------- 4. polaridade: the refused half comes back from outside ---------- */

function Polaridade(): JSX.Element {
  const y = 98;
  const [ax, ay] = at(80, y, 40, -45);
  const [bx, by] = at(240, y, 34, -135);
  const [cx, cy] = at(240, y, 34, 135);
  const [dx, dy] = at(80, y, 40, 45);
  return (
    <Frame
      height={206}
      label="Dois círculos. O teu só tem uma metade vivida; a outra, recusada, está em falta. Essa metade aparece no círculo do outro e volta para ti por fora, como fascínio ou irritação."
    >
      <path d={`M24 ${y}H296`} stroke={LINHA} strokeWidth="1" />

      {/* you: the lived half and the empty place of the refused one */}
      <path d={`M80 ${y - 40}A40 40 0 0 0 80 ${y + 40}Z`} stroke={OURO} strokeWidth="1.5" fill={OURO} fillOpacity="0.1" />
      <path d={`M80 ${y - 40}A40 40 0 0 1 80 ${y + 40}`} stroke={SOMBRA} strokeWidth="1.25" strokeDasharray="3 4" />
      <Label x={80} y={y + 60} anchor="middle">Tu</Label>

      {/* the other, carrying your half */}
      <circle cx="240" cy={y} r="40" stroke={NEVOA} strokeWidth="1" opacity="0.8" />
      <path d={`M240 ${y - 34}A34 34 0 0 0 240 ${y + 34}Z`} stroke={AGUA} strokeWidth="1.25" strokeDasharray="3 3.5" fill={AGUA} fillOpacity="0.12" />
      <Label x={240} y={y + 60} anchor="middle">O outro</Label>

      {/* out: what you refuse */}
      <path d={`M${ax} ${ay}Q161 ${y - 76} ${bx} ${by}`} stroke={AGUA} strokeWidth="1.1" strokeDasharray="4 4" />
      <path d={arrow(bx, by, 41, 6)} stroke={AGUA} strokeWidth="1.1" />
      <Label x={161} y={y - 72} anchor="middle">O que recusas</Label>

      {/* back: it governs you from outside */}
      <path d={`M${cx} ${cy}Q161 ${y + 80} ${dx} ${dy}`} stroke={AGUA} strokeWidth="1.25" />
      <path d={arrow(dx, dy, 224, 6)} stroke={AGUA} strokeWidth="1.25" />
      <Label x={161} y={y + 80} anchor="middle">Governa-te por fora</Label>
      <Label x={161} y={y + 94} anchor="middle" quiet>fascínio ou irritação</Label>
    </Frame>
  );
}

/* ---------- 5. caminho: three encounters on a spiral ---------- */

function Caminho({ gender }: { gender: Gender }): JSX.Element {
  const cx = 98;
  const cy = 112;
  const r0 = 84;
  const r1 = 10;
  const start = 150;
  const sweep = 990;
  /** Point of the spiral after turning d degrees from its start. */
  const on = (d: number): [number, number] => at(cx, cy, r0 + (r1 - r0) * (d / sweep), start + d);
  const eixo = -45;
  const s1 = on(165);
  const s2 = on(525);
  const s3 = on(885);
  const a2 = on(564.5);
  const [ex, ey] = at(cx, cy, 93.34, eixo);
  const figura = capitalise(figureWord(gender));
  return (
    <Frame
      height={208}
      label={`Uma espiral que entra até ao centro. Passa três vezes pela sombra, cada vez mais perto do centro. A meio do caminho está a imagem interior do Outro (${figureWord(gender)}) e, no centro, o Self.`}
    >
      <defs>
        <radialGradient id="art-caminho-brilho">
          <stop offset="0" stopColor={OURO} stopOpacity="0.45" />
          <stop offset="1" stopColor={OURO} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* callout lines */}
      <path d={`M${cx} ${cy}L${ex} ${ey}H190`} stroke={SOMBRA} strokeWidth="1" strokeDasharray="2 4" />
      <path d={`M${a2[0]} ${a2[1]}H190`} stroke={LINHA} strokeWidth="1" />
      <path d={`M${cx} ${cy}L146.7 170H190`} stroke={LINHA} strokeWidth="1" />

      {/* the way in */}
      <path d={spiral(cx, cy, r0, r1, start, sweep)} stroke={NEVOA} strokeWidth="1.25" />
      <path d={arrow(...on(72), start + 72 + 90 + 4, 6)} stroke={NEVOA} strokeWidth="1.25" />

      {/* shadow: met again on every turn */}
      <path d={diamond(s1[0], s1[1], 5.5)} fill={SOMBRA} stroke={NEVOA} strokeWidth="1" />
      <path d={diamond(s2[0], s2[1], 4)} stroke={NEVOA} strokeWidth="1" />
      <path d={diamond(s3[0], s3[1], 3)} stroke={NEVOA} strokeWidth="1" />

      {/* anima or animus */}
      <path d={diamond(a2[0], a2[1], 5.5)} fill={AGUA} />

      {/* Self */}
      <circle cx={cx} cy={cy} r="16" fill="url(#art-caminho-brilho)" />
      <circle cx={cx} cy={cy} r="3.5" fill={OURO} />

      <Label x={196} y={50}>Sombra</Label>
      <Label x={196} y={64} quiet>a peça de aprendiz</Label>
      <Label x={196} y={112}>{figura}</Label>
      <Label x={196} y={126} quiet>a obra-prima</Label>
      <Label x={196} y={174}>Self</Label>
      <Label x={196} y={188} quiet>imagem da totalidade</Label>
    </Frame>
  );
}

/* ---------- 6. protocolo: the four steps around a day ---------- */

function Protocolo(): JSX.Element {
  const cx = 160;
  const cy = 122;
  const r = 62;
  const gap = 17;
  const nodes: { deg: number; numero: string; color: string }[] = [
    { deg: 90, numero: '1', color: AGUA },
    { deg: 180, numero: '2', color: OURO },
    { deg: 270, numero: '3', color: OURO },
    { deg: 0, numero: '4', color: OURO },
  ];
  const rays: string[] = [];
  for (let d = 0; d < 360; d += 45) {
    const [x0, y0] = at(cx, cy - 22, 8.5, d);
    const [x1, y1] = at(cx, cy - 22, 11.5, d);
    rays.push(`M${x0} ${y0}L${x1} ${y1}`);
  }
  return (
    <Frame
      height={240}
      label="Um ciclo de quatro passos à volta de um dia. Um: viver o sonho, de noite. Dois: registar ao acordar. Três: descodificar com as tuas associações. Quatro: integrar com um gesto, antes da noite seguinte."
    >
      {/* horizon between night and day */}
      <path d={`M${cx - r + 20} ${cy}H${cx + r - 20}`} stroke={NEVOA} strokeWidth="1" strokeDasharray="2 5" opacity="0.7" />

      {/* day: sun */}
      <circle cx={cx} cy={cy - 22} r="5" stroke={OURO} strokeWidth="1.1" />
      <path d={rays.join('')} stroke={OURO} strokeWidth="1.1" />
      {/* night: moon */}
      <path d={`M${cx + 3} ${cy + 14}a9 9 0 1 0 5 13a7 7 0 0 1 -5 -13Z`} stroke={AGUA} strokeWidth="1.1" />

      {/* the round: dashed through the night, solid through the day */}
      <path d={arc(cx, cy, r, 90 + gap, 180 - gap)} stroke={AGUA} strokeWidth="1.25" strokeDasharray="3 4" />
      <path d={arc(cx, cy, r, 180 + gap, 270 - gap)} stroke={OURO} strokeWidth="1.25" />
      <path d={arc(cx, cy, r, 270 + gap, 360 - gap)} stroke={OURO} strokeWidth="1.25" />
      <path d={arc(cx, cy, r, gap, 90 - gap)} stroke={AGUA} strokeWidth="1.25" strokeDasharray="3 4" />
      <path d={arrow(...at(cx, cy, r, 180 - gap), 270 - gap, 5.5)} stroke={AGUA} strokeWidth="1.25" />
      <path d={arrow(...at(cx, cy, r, 270 - gap), 360 - gap, 5.5)} stroke={OURO} strokeWidth="1.25" />
      <path d={arrow(...at(cx, cy, r, 360 - gap), 90 - gap, 5.5)} stroke={OURO} strokeWidth="1.25" />
      <path d={arrow(...at(cx, cy, r, 90 - gap), 180 - gap, 5.5)} stroke={AGUA} strokeWidth="1.25" />

      {nodes.map(({ deg, numero, color }) => {
        const [x, y] = at(cx, cy, r, deg);
        return (
          <g key={numero}>
            <path d={diamond(x, y, 12)} stroke={color} strokeWidth="1.25" fill={color} fillOpacity="0.1" />
            <Label x={x} y={y + 4.2} anchor="middle">{numero}</Label>
          </g>
        );
      })}

      <Label x={cx} y={24} anchor="middle">Descodificar</Label>
      <Label x={cx} y={38} anchor="middle" quiet>as tuas associações</Label>
      <Label x={cx - r - 20} y={cy - 3} anchor="end">Registar</Label>
      <Label x={cx - r - 20} y={cy + 11} anchor="end" quiet>ao acordar</Label>
      <Label x={cx + r + 20} y={cy - 3}>Integrar</Label>
      <Label x={cx + r + 20} y={cy + 11} quiet>um gesto</Label>
      <Label x={cx} y={214} anchor="middle">Viver</Label>
      <Label x={cx} y={228} anchor="middle" quiet>o sonho, de noite</Label>
    </Frame>
  );
}

/* ---------- 7. figuras: three families of dream figures ---------- */

function Figuras({ gender }: { gender: Gender }): JSX.Element {
  const rows = [62, 122, 182];
  const mx = 34; // centre of the small round pictures
  const tx = 64; // what appears in the dream
  const rx = 206; // what it often is
  const figura = capitalise(figureWord(gender));
  const mini = (y: number): string => `M${mx - 9.5} ${y + 13}v-3.5a9.5 9.5 0 0 1 19 0v3.5`;
  const s = rows[2];
  return (
    <Frame
      height={214}
      label={`Três famílias de figuras dos sonhos e o que muitas vezes são. Figuras hostis do teu sexo: a sombra. Figuras fascinantes do sexo que te atrai: ${figureWord(gender)}. Serpentes e outros animais: o instinto.`}
    >
      <Label x={14} y={18} quiet>No sonho</Label>
      <Label x={rx} y={18} quiet>Muitas vezes é</Label>
      <path d="M14 28H306" stroke={LINHA} strokeWidth="1" />

      {rows.map((y) => (
        <g key={y}>
          <circle cx={mx} cy={y} r="20" stroke={LINHA} strokeWidth="1" />
          <path d={`M180 ${y}H196`} stroke={NEVOA} strokeWidth="1" strokeDasharray="2 4" />
          <path d={arrow(198, y, 0, 5)} stroke={NEVOA} strokeWidth="1" />
        </g>
      ))}

      {/* hostile figure: dark */}
      <g stroke={SOMBRA} strokeWidth="1.25" fill={SOMBRA} fillOpacity="0.35">
        <circle cx={mx} cy={rows[0] - 7} r="5.5" />
        <path d={mini(rows[0])} />
      </g>
      <Label x={tx} y={rows[0] - 3}>Figuras hostis</Label>
      <Label x={tx} y={rows[0] + 11} quiet>do teu sexo</Label>
      <Label x={rx} y={rows[0] + 4}>Sombra</Label>

      {/* fascinating figure: luminous */}
      <g stroke={AGUA} strokeWidth="1.25" fill={AGUA} fillOpacity="0.1">
        <circle cx={mx} cy={rows[1] - 7} r="5.5" />
        <path d={mini(rows[1])} />
      </g>
      <path d={arc(mx, rows[1] - 7, 10, -160, -20)} stroke={AGUA} strokeWidth="1" strokeDasharray="1.5 3" />
      <Label x={tx} y={rows[1] - 3}>Figuras fascinantes</Label>
      <Label x={tx} y={rows[1] + 11} quiet>do sexo que te atrai</Label>
      <Label x={rx} y={rows[1] + 4}>{figura}</Label>

      {/* serpent: energy that has no human form yet */}
      <path d={`M16.5 ${s + 1}q3.2 8.5 6.4 0t6.4 0t6.4 0Q37.2 ${s - 3} 41 ${s - 3.5}`} stroke={NEVOA} strokeWidth="1.5" />
      <path d={diamond(43.6, s - 3.7, 3.1)} fill={NEVOA} />
      <path d={`M46.7 ${s - 3.7}h1.3l1.9 -1.5m-1.9 1.5l1.9 1.5`} stroke={NEVOA} strokeWidth="1" />
      <Label x={tx} y={s - 3}>Serpentes</Label>
      <Label x={tx} y={s + 11} quiet>e outros animais</Label>
      <Label x={rx} y={s + 4}>Instinto</Label>
    </Frame>
  );
}

/* ---------- 8. imaginacao: you and the figure, in four steps ---------- */

function Imaginacao(): JSX.Element {
  const rows = [58, 116, 174, 232];
  const tu = 178;
  const fig = 282;
  const steps: { titulo: string; nota: string }[] = [
    { titulo: 'Indução', nota: 'ficas com a imagem' },
    { titulo: 'Observação', nota: 'deixas que se mexa' },
    { titulo: 'Invocação', nota: 'perguntas quem é' },
    { titulo: 'Diálogo', nota: 'falam à vez' },
  ];
  return (
    <Frame
      height={264}
      label="Quatro passos, de cima para baixo. Indução: ficas com uma imagem ainda sem forma. Observação: a figura ganha forma e mexe-se sozinha. Invocação: diriges-te a ela. Diálogo: falam à vez e aparece entre os dois uma coisa nova."
    >
      <Label x={tu} y={22} anchor="middle" quiet>Tu</Label>
      <Label x={fig} y={22} anchor="middle" quiet>A figura</Label>
      <path d={`M26 ${rows[0]}V${rows[3]}`} stroke={LINHA} strokeWidth="1" />

      {steps.map(({ titulo, nota }, i) => (
        <g key={titulo}>
          <path d={diamond(26, rows[i], 10)} stroke={NEVOA} strokeWidth="1" fill={LINHA} />
          <Label x={26} y={rows[i] + 4} anchor="middle" quiet>{String(i + 1)}</Label>
          <Label x={46} y={rows[i] - 3}>{titulo}</Label>
          <Label x={46} y={rows[i] + 11} quiet>{nota}</Label>
          <circle cx={tu} cy={rows[i]} r="11" stroke={OURO} strokeWidth="1.25" fill={OURO} fillOpacity="0.08" />
        </g>
      ))}

      {/* 1. an image that has not taken shape yet */}
      <path d={arc(fig, rows[0], 11, 20, 150)} stroke={AGUA} strokeWidth="1.1" strokeDasharray="2 4" opacity="0.8" />
      <path d={arc(fig, rows[0], 6, 190, 330)} stroke={AGUA} strokeWidth="1.1" strokeDasharray="2 4" opacity="0.8" />
      <path d={arc(fig, rows[0], 16, 230, 300)} stroke={AGUA} strokeWidth="1.1" strokeDasharray="2 4" opacity="0.5" />

      {/* 2. the figure moves by itself; you only watch */}
      <path d={`M${tu + 16} ${rows[1]}H${fig - 26}`} stroke={OURO} strokeWidth="1" strokeDasharray="1 5" />
      <circle cx={fig - 6} cy={rows[1] + 3} r="11" stroke={AGUA} strokeWidth="1.1" strokeDasharray="2 4" opacity="0.5" />
      <circle cx={fig + 6} cy={rows[1] - 3} r="11" stroke={AGUA} strokeWidth="1.25" fill={AGUA} fillOpacity="0.1" />

      {/* 3. you address it */}
      <circle cx={fig} cy={rows[2]} r="11" stroke={AGUA} strokeWidth="1.25" fill={AGUA} fillOpacity="0.1" />
      <path d={`M${tu + 16} ${rows[2]}H${fig - 18}`} stroke={OURO} strokeWidth="1.25" />
      <path d={arrow(fig - 17, rows[2], 0, 6)} stroke={OURO} strokeWidth="1.25" />

      {/* 4. each speaks in turn, and something new appears between you */}
      <circle cx={fig} cy={rows[3]} r="11" stroke={AGUA} strokeWidth="1.25" fill={AGUA} fillOpacity="0.1" />
      <path d={`M${tu + 16} ${rows[3] - 7}H${fig - 18}`} stroke={OURO} strokeWidth="1.25" />
      <path d={arrow(fig - 17, rows[3] - 7, 0, 6)} stroke={OURO} strokeWidth="1.25" />
      <path d={`M${fig - 16} ${rows[3] + 7}H${tu + 18}`} stroke={AGUA} strokeWidth="1.25" />
      <path d={arrow(tu + 17, rows[3] + 7, 180, 6)} stroke={AGUA} strokeWidth="1.25" />
      <path d={diamond((tu + fig) / 2, rows[3], 4)} fill={PAPEL} />
    </Frame>
  );
}

/* ---------- 9. rebis: one figure, two heads ---------- */

function Rebis(): JSX.Element {
  const cx = 160;
  const cy = 126;
  const R = 104;
  const top = cy - 38; // the line of the shoulders
  const hem = cy + 66;
  const rays: string[] = [];
  for (let d = 0; d < 360; d += 45) {
    const [x0, y0] = at(104, cy - 20, 10.5, d);
    const [x1, y1] = at(104, cy - 20, 14, d);
    rays.push(`M${x0} ${y0}L${x1} ${y1}`);
  }
  const side = (dir: -1 | 1): string =>
    `M${cx} ${top}H${cx + dir * 14}Q${cx + dir * 36} ${top + 2} ${cx + dir * 38} ${top + 22}L${cx + dir * 54} ${hem}H${cx}`;
  return (
    <Frame
      height={252}
      label="O Rebis dos alquimistas: uma só figura com duas cabeças, uma a ouro do lado do sol e outra do lado da lua, dentro de um único círculo. As duas faixas cruzam-se no peito e seguram-se uma à outra."
    >
      {/* the square and the circle */}
      <rect x={cx - R} y={cy - R} width={2 * R} height={2 * R} stroke={LINHA} strokeWidth="1" />
      <path d={`M${cx} ${cy - R}V${hem}`} stroke={LINHA} strokeWidth="1" strokeDasharray="2 5" />
      <circle cx={cx} cy={cy} r={R} stroke={OURO} strokeWidth="1.1" opacity="0.85" />

      {/* one body, two sides */}
      <path d={`${side(-1)}Z`} fill={OURO} fillOpacity="0.07" />
      <path d={`${side(1)}Z`} fill={AGUA} fillOpacity="0.07" />
      <path d={side(-1)} stroke={OURO} strokeWidth="1.5" />
      <path d={side(1)} stroke={AGUA} strokeWidth="1.5" />

      {/* the sashes cross and hold each other */}
      <path d={`M${cx - 52} ${hem - 8}L${cx + 30} ${top + 4}`} stroke={OURO} strokeWidth="1" opacity="0.85" />
      <path d={`M${cx + 52} ${hem - 8}L${cx - 30} ${top + 4}`} stroke={AGUA} strokeWidth="1" opacity="0.85" />
      <path d={diamond(cx, top + 37.6, 4)} fill={PAPEL} />

      {/* two heads */}
      <circle cx={cx - 13} cy={top - 18} r="13" stroke={OURO} strokeWidth="1.5" fill={OURO} fillOpacity="0.07" />
      <circle cx={cx + 13} cy={top - 18} r="13" stroke={AGUA} strokeWidth="1.5" fill={AGUA} fillOpacity="0.07" />

      {/* sun and moon */}
      <circle cx="104" cy={cy - 20} r="6.5" stroke={OURO} strokeWidth="1.25" />
      <path d={rays.join('')} stroke={OURO} strokeWidth="1.1" />
      <Label x={104} y={cy + 10} anchor="middle" quiet>Sol</Label>
      <path d={`M219 ${cy - 30}a11 11 0 1 0 6 16a8.6 8.6 0 0 1 -6 -16Z`} stroke={AGUA} strokeWidth="1.25" />
      <Label x={217} y={cy + 10} anchor="middle" quiet>Lua</Label>

      <Label x={cx} y={hem + 22} anchor="middle" quiet>A coisa dupla</Label>
    </Frame>
  );
}

/* ---------- entry ---------- */

export function Diagram({ id, gender }: { id: DiagramId; gender?: string | null }): JSX.Element {
  switch (id) {
    case 'camadas':
      return <Camadas />;
    case 'psique':
      return <Psique gender={gender} />;
    case 'projecao':
      return <Projecao />;
    case 'polaridade':
      return <Polaridade />;
    case 'caminho':
      return <Caminho gender={gender} />;
    case 'protocolo':
      return <Protocolo />;
    case 'figuras':
      return <Figuras gender={gender} />;
    case 'imaginacao':
      return <Imaginacao />;
    case 'rebis':
      return <Rebis />;
  }
}
