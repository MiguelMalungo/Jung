// The birth chart as a wheel: gold line work on dark, in the manner of a blueprint.
// With a known birth time the ascendant sits on the left, as charts are usually drawn.
// Without it, the wheel starts at 0° Aries and shows no houses.
import { BODY_NAMES_PT, SIGN_NAMES_PT, formatPosition } from '../../shared/astro/labels';
import type { BodyId, Chart } from '../../shared/astro/types';

const C = 180;
const R_OUT = 168;
const R_SIGNS = 140;
const R_BODIES = 112;
const R_ASPECTS = 86;

// U+FE0E asks for the text form of the symbol, so phones do not swap in a colour emoji.
const TEXT = '\uFE0E';
const SIGN_GLYPHS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'].map((g) => g + TEXT);
const BODY_GLYPHS: Record<BodyId, string> = {
  sun: `☉${TEXT}`,
  moon: `☽${TEXT}`,
  mercury: `☿${TEXT}`,
  venus: `♀${TEXT}`,
  mars: `♂${TEXT}`,
  jupiter: `♃${TEXT}`,
  saturn: `♄${TEXT}`,
  uranus: `♅${TEXT}`,
  neptune: `♆${TEXT}`,
  pluto: `♇${TEXT}`,
  node: `☊${TEXT}`,
};

function norm(d: number): number {
  return ((d % 360) + 360) % 360;
}

/** Keeps the symbols from sitting on top of each other while staying as close as possible to their true place. */
function spread(items: { id: BodyId; lon: number }[], minGap: number): Map<BodyId, number> {
  const sorted = [...items].sort((a, b) => a.lon - b.lon).map((i) => ({ ...i, shown: i.lon }));
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      const b = sorted[(i + 1) % sorted.length];
      const gap = norm(b.shown - a.shown);
      if (sorted.length > 1 && gap < minGap) {
        const push = (minGap - gap) / 2;
        a.shown = norm(a.shown - push);
        b.shown = norm(b.shown + push);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return new Map(sorted.map((s) => [s.id, s.shown]));
}

export function AstroWheel({ chart }: { chart: Chart }) {
  const origin = chart.asc ?? 0;
  const point = (lon: number, r: number): [number, number] => {
    const a = ((180 + (lon - origin)) * Math.PI) / 180;
    return [C + r * Math.cos(a), C - r * Math.sin(a)];
  };
  const line = (lon: number, r1: number, r2: number) => {
    const [x1, y1] = point(lon, r1);
    const [x2, y2] = point(lon, r2);
    return { x1, y1, x2, y2 };
  };
  const shown = spread(
    chart.bodies.map((b) => ({ id: b.id, lon: b.lon })),
    9,
  );
  const lonOf = (id: string): number | null => {
    if (id === 'asc') return chart.asc;
    if (id === 'mc') return chart.mc;
    return chart.bodies.find((b) => b.id === id)?.lon ?? null;
  };
  const summary = chart.bodies.map((b) => `${BODY_NAMES_PT[b.id]} em ${SIGN_NAMES_PT[b.sign]}`).join(', ');

  return (
    <svg className="roda" viewBox="0 0 360 360" role="img" aria-label={`Mapa astral. ${summary}.`}>
      <circle className="roda-anel roda-anel--forte" cx={C} cy={C} r={R_OUT} />
      <circle className="roda-anel" cx={C} cy={C} r={R_SIGNS - 16} />
      <circle className="roda-anel roda-anel--fino" cx={C} cy={C} r={R_ASPECTS} />

      {Array.from({ length: 72 }, (_, i) => (
        <line key={`t${i}`} className="roda-traco" {...line(i * 5, R_OUT, R_OUT - (i % 6 === 0 ? 0 : i % 2 === 0 ? 6 : 3.5))} />
      ))}
      {SIGN_GLYPHS.map((glyph, i) => {
        const [x, y] = point(i * 30 + 15, R_SIGNS + 5);
        return (
          <g key={glyph}>
            <line className="roda-divisao" {...line(i * 30, R_OUT, R_SIGNS - 16)} />
            <text className="roda-signo" x={x} y={y} textAnchor="middle" dominantBaseline="central">
              {glyph}
            </text>
          </g>
        );
      })}

      {chart.cusps
        ? chart.cusps.map((cusp, i) => (
            <line key={`c${i}`} className={i % 3 === 0 ? 'roda-casa roda-casa--angulo' : 'roda-casa'} {...line(cusp, R_SIGNS - 16, i % 3 === 0 ? 0 : R_ASPECTS)} />
          ))
        : null}

      {chart.aspects.slice(0, 14).map((a, i) => {
        const la = lonOf(a.a);
        const lb = lonOf(a.b);
        if (la === null || lb === null || a.a === 'asc' || a.b === 'asc' || a.a === 'mc' || a.b === 'mc') return null;
        const [x1, y1] = point(la, R_ASPECTS);
        const [x2, y2] = point(lb, R_ASPECTS);
        return <line key={`a${i}`} className={`roda-aspeto roda-aspeto--${a.type}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}

      {chart.bodies.map((b) => {
        const where = shown.get(b.id) ?? b.lon;
        const [x, y] = point(where, R_BODIES);
        const [tx, ty] = point(b.lon, R_SIGNS - 16);
        const [ux, uy] = point(b.lon, R_SIGNS - 22);
        return (
          <g key={b.id}>
            <title>{`${BODY_NAMES_PT[b.id]}: ${formatPosition(b.lon)}${b.retrograde && b.id !== 'node' ? ' (retrógrado)' : ''}`}</title>
            <line className="roda-marca" x1={tx} y1={ty} x2={ux} y2={uy} />
            <text className={b.id === 'sun' || b.id === 'moon' ? 'roda-astro roda-astro--luz' : 'roda-astro'} x={x} y={y} textAnchor="middle" dominantBaseline="central">
              {BODY_GLYPHS[b.id]}
            </text>
          </g>
        );
      })}

      {chart.asc !== null ? (
        <text className="roda-angulo" x={C - R_ASPECTS + 6} y={C - 6}>
          Asc
        </text>
      ) : null}
      <circle className="roda-centro" cx={C} cy={C} r="3" />
    </svg>
  );
}

export { BODY_GLYPHS };
