import { describe, expect, it } from 'vitest';
import { MANDALA_ORBITS, MANDALA_SIZE, markAngle, mandalaNodes, mandalaSvg, restingAngle, type MandalaInput, type MandalaNode } from './mandala';

const SKY = [
  { id: 'sun', lon: 270.4, retrograde: false },
  { id: 'moon', lon: 75.1, retrograde: false },
  { id: 'mercury', lon: 255, retrograde: true },
  { id: 'venus', lon: 300, retrograde: false },
];

function input(over: Partial<MandalaInput> = {}): MandalaInput {
  return {
    seed: 12345,
    marks: [0, 1, 2, 3, 4].map((p) => ({ status: p === 2 ? 'em_resolucao' : 'ativa', angle: markAngle(p) })),
    sky: SKY,
    ...over,
  };
}

function all(nodes: MandalaNode[]): MandalaNode[] {
  return nodes.flatMap((n) => [n, ...all(n.children ?? [])]);
}

function part(nodes: MandalaNode[], name: string): MandalaNode[] {
  return all(nodes).filter((n) => (n.part ?? '').split(' ').includes(name));
}

/** Distance from the centre of the first point of a path that starts with "M x y". */
function radiusOfStart(d: string): number {
  const [x, y] = d.slice(1).split(/[A-Za-z]/)[0]!.trim().split(' ').map(Number);
  return Math.hypot(x! - MANDALA_SIZE / 2, y! - MANDALA_SIZE / 2);
}

describe('the image of the day', () => {
  it('is the same drawing for the same day and person, and another one for another seed', () => {
    expect(mandalaSvg(input())).toBe(mandalaSvg(input()));
    const figures = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((seed) => JSON.stringify(part(mandalaNodes(input({ seed })), 'figura'))));
    expect(figures.size).toBeGreaterThan(3);
  });

  it('keeps the three orbits in the proportion 1 : 1/√2 : 1/2', () => {
    expect(MANDALA_ORBITS.em_resolucao / MANDALA_ORBITS.ativa).toBeCloseTo(Math.SQRT1_2, 2);
    expect(MANDALA_ORBITS.integrada / MANDALA_ORBITS.ativa).toBeCloseTo(0.5, 2);
  });

  it('puts every shadow on the orbit of its state', () => {
    const nodes = mandalaNodes(input({ marks: [...input().marks, { status: 'integrada', angle: restingAngle(0, 1) }] }));
    const marks = part(nodes, 'marca');
    expect(marks).toHaveLength(6);
    for (const m of marks) {
      const state = (['ativa', 'em_resolucao', 'integrada'] as const).find((s) => m.part!.includes(`marca--${s}`))!;
      // The path starts at the top corner of the diamond, 18 above its centre: the centre is on the orbit.
      const [x, y] = String(m.attrs!.d).slice(1).split('L')[0]!.split(' ').map(Number);
      expect(Math.hypot(x! - 512, y! + 18 - 512)).toBeCloseTo(MANDALA_ORBITS[state], 0);
    }
  });

  it('draws the Sun, the Moon and the planets where they are in the sky', () => {
    const nodes = mandalaNodes(input());
    expect(part(nodes, 'astro--sol')).toHaveLength(1);
    expect(part(nodes, 'astro--lua')).toHaveLength(1);
    expect(part(nodes, 'astro--planeta')).toHaveLength(2);
    // The Sun at 270° of longitude is at the top of the ring; Aries (0°) would be on the left.
    const sun = part(nodes, 'astro--sol')[0]!.children![0]!.attrs!;
    expect(Number(sun.cx)).toBeCloseTo(512, -1);
    expect(Number(sun.cy)).toBeLessThan(100);
    // A retrograde planet is drawn hollow.
    const [mercury, venus] = part(nodes, 'astro--planeta');
    expect(mercury!.attrs!.stroke).toBeDefined();
    expect(venus!.attrs!.stroke).toBeUndefined();
  });

  it('moves the Sun and the Moon apart at a new Moon, so both can be seen', () => {
    const nodes = mandalaNodes(input({ sky: [{ id: 'sun', lon: 100 }, { id: 'moon', lon: 100.5 }] }));
    const sun = part(nodes, 'astro--sol')[0]!.children![0]!.attrs!;
    const moon = part(nodes, 'astro--lua')[0]!.children![0]!.attrs!;
    expect(Math.hypot(Number(sun.cx) - Number(moon.cx), Number(sun.cy) - Number(moon.cy))).toBeGreaterThan(27);
  });

  it('leaves the centre free for the portrait, and keeps the same figure of the day', () => {
    const plain = mandalaNodes(input());
    const withPhoto = mandalaNodes(input({ photo: true }), { background: 'none' });
    expect(part(withPhoto, 'self')).toHaveLength(0);
    expect(part(withPhoto, 'rosacea')).toHaveLength(0);
    expect(part(withPhoto, 'fundo')).toHaveLength(0);
    expect(part(plain, 'self')).toHaveLength(1);
    expect(JSON.stringify(part(withPhoto, 'figura'))).toBe(JSON.stringify(part(plain, 'figura')));
  });

  it('keeps the braid inside the inner orbit', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const strands = part(mandalaNodes(input({ seed })), 'rosacea')[0]!.children!;
      expect(strands.length).toBeGreaterThanOrEqual(2);
      for (const strand of strands) {
        const r = radiusOfStart(String(strand.attrs!.d));
        expect(r).toBeGreaterThan(60);
        expect(r).toBeLessThan(MANDALA_ORBITS.integrada - 30);
      }
    }
  });

  it('is a well-formed, self-contained SVG with no text in it', () => {
    const svg = mandalaSvg(input(), { background: 'square' });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).not.toMatch(/<text|NaN|undefined/);
    expect((svg.match(/</g) ?? []).length).toBe((svg.match(/>/g) ?? []).length);
  });
});
