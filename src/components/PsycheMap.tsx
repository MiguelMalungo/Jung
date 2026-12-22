// The map of the psyche used across the app: the Self at the centre, three orbits
// around it. A shadow sits further out while it is active, moves inward while it is
// being resolved, and rests near the centre once integrated. The orbits keep the same
// proportion as the image of the day (1 : 1/√2 : 1/2), and each shadow in work has its
// name written along its orbit, the way the rim of an instrument is inscribed.
import { useId } from 'react';
import { markAngle, restingAngle } from '../../shared/art/mandala';
import type { Shadow } from '../../shared/types';

const SIZE = 340;
const C = SIZE / 2;
const R = { ativa: 130, em_resolucao: 92, integrada: 65 } as const;
const MARK = 8.5;

function at(radius: number, degrees: number): [number, number] {
  const a = ((degrees - 90) * Math.PI) / 180;
  return [C + radius * Math.cos(a), C + radius * Math.sin(a)];
}

const DIAMOND = `M0 ${-MARK}L${MARK} 0L0 ${MARK}L${-MARK} 0Z`;

/**
 * The arc a name is written on, centred on its mark. On the lower half of the map the
 * arc runs the other way, so the name still reads from left to right.
 */
function nameArc(radius: number, degrees: number): { d: string; room: number } {
  const deg = ((degrees % 360) + 360) % 360;
  const below = deg > 90 && deg < 270;
  const r = radius + (below ? 21.5 : 15);
  const [x0, y0] = at(r, below ? deg + 62 : deg - 62);
  const [x1, y1] = at(r, below ? deg - 62 : deg + 62);
  return {
    d: `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 ${below ? 0 : 1} ${x1.toFixed(1)} ${y1.toFixed(1)}`,
    // Letters that fit in a fifth of the circle, leaving air between neighbours.
    room: Math.floor((((2 * Math.PI * r) / 5) * 0.86) / 5.6),
  };
}

function fitted(name: string, room: number): string {
  return name.length <= room ? name : `${name.slice(0, Math.max(1, room - 1)).trimEnd()}…`;
}

interface Props {
  current: Shadow[];
  integrated?: Shadow[];
  candidates?: Shadow[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Slow drawing motion, for the moments when something is being prepared. */
  working?: boolean;
  label?: string;
}

export function PsycheMap({ current, integrated = [], candidates = [], selectedId, onSelect, working, label }: Props) {
  const uid = `mapa${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const marks: { s: Shadow; x: number; y: number; cls: string; radius: number; deg: number; named: boolean }[] = [];
  for (const s of current) {
    const radius = s.status === 'em_resolucao' ? R.em_resolucao : R.ativa;
    const deg = markAngle(s.position);
    const [x, y] = at(radius, deg);
    marks.push({ s, x, y, cls: s.status, radius, deg, named: true });
  }
  integrated.slice(0, 8).forEach((s, i, all) => {
    const deg = restingAngle(i, all.length);
    const [x, y] = at(R.integrada, deg);
    marks.push({ s, x, y, cls: 'integrada', radius: R.integrada, deg, named: false });
  });
  candidates.slice(0, 3).forEach((s, i) => {
    const deg = 200 + i * 26;
    const [x, y] = at(160, deg);
    marks.push({ s, x, y, cls: 'candidata', radius: 160, deg, named: false });
  });
  const names = marks.filter((m) => m.named).map((m) => ({ ...m, arc: nameArc(m.radius, m.deg) }));

  return (
    <svg
      className={working ? 'mapa mapa--a-trabalhar' : 'mapa'}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={label ?? 'Mapa da psique: o Self ao centro e as sombras nas suas órbitas'}
    >
      <defs>
        {names.map((m) => (
          <path key={m.s.id} id={`${uid}-${m.s.id}`} d={m.arc.d} />
        ))}
      </defs>
      <line className="mapa-eixo" x1={C - 158} y1={C} x2={C + 158} y2={C} />
      <line className="mapa-eixo" x1={C} y1={C - 158} x2={C} y2={C + 158} />
      <circle className="mapa-orbita mapa-orbita--fora" cx={C} cy={C} r={R.ativa} />
      <circle className="mapa-orbita mapa-orbita--meio" cx={C} cy={C} r={R.em_resolucao} />
      <circle className="mapa-orbita mapa-orbita--dentro" cx={C} cy={C} r={R.integrada} />
      <circle className="mapa-self-anel" cx={C} cy={C} r="17" />
      <circle className="mapa-self" cx={C} cy={C} r="5" />
      {names.map((m) => (
        // Keyed by state as well, so a name that changes orbit fades in at its new place.
        <text
          key={`${m.s.id}-${m.cls}`}
          className={`mapa-nome mapa-nome--${m.cls}${m.s.id === selectedId ? ' mapa-nome--escolhido' : ''}`}
          aria-hidden="true"
        >
          <textPath href={`#${uid}-${m.s.id}`} startOffset="50%" textAnchor="middle">
            {fitted(m.s.name, m.arc.room)}
          </textPath>
        </text>
      ))}
      {marks.map(({ s, x, y, cls }) => {
        const selected = s.id === selectedId;
        const interactive = !!onSelect;
        return (
          <g
            key={s.id}
            className={`mapa-marca mapa-marca--${cls}${selected ? ' mapa-marca--escolhida' : ''}`}
            // Placed by a transform, so a shadow that changes state glides to its new orbit.
            style={{ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)` }}
            role={interactive ? 'button' : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-label={interactive ? s.name : undefined}
            aria-pressed={interactive ? selected : undefined}
            onClick={interactive ? () => onSelect(s.id) : undefined}
            onKeyDown={
              interactive
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(s.id);
                    }
                  }
                : undefined
            }
          >
            {selected ? <circle className="mapa-halo" r="13.5" /> : null}
            <circle r="20" fill="transparent" stroke="none" />
            <path d={DIAMOND} />
          </g>
        );
      })}
    </svg>
  );
}

/** The same marker, as a small inline sign next to a shadow's name. */
export function ShadowMark({ status }: { status: string }) {
  return <span className={`losango losango--${status}`} aria-hidden="true" />;
}

export const STATUS_LABEL: Record<string, string> = {
  ativa: 'Ativa',
  em_resolucao: 'Em resolução',
  integrada: 'Integrada',
  candidata: 'A emergir',
};
