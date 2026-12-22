// The image of the day, drawn live from the same description the server turns into a
// picture. Being drawn here, it can draw itself the first time it is opened, and the
// braid around the centre can keep turning very slowly afterwards.
import { createElement, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { MANDALA_SIZE, mandalaNodes, type MandalaInput, type MandalaNode } from '../../shared/art/mandala';

function camel(name: string): string {
  return name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

function draw(node: MandalaNode, key: number): ReactNode {
  const props: Record<string, unknown> = { key };
  for (const [k, v] of Object.entries(node.attrs ?? {})) props[camel(k)] = v;
  if (node.part) {
    props.className = node.part
      .split(' ')
      .map((p) => `md-${p}`)
      .join(' ');
  }
  return createElement(node.tag, props, ...(node.children ?? []).map(draw));
}

export function DayMandala({ art, label }: { art: MandalaInput; label?: string }) {
  const id = `md${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const nodes = useMemo(() => mandalaNodes(art, { background: 'disc', idPrefix: id }), [art, id]);
  const ref = useRef<SVGSVGElement>(null);
  // Nothing turns while the image is off the screen.
  const [away, setAway] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  return (
    <svg
      ref={ref}
      className={away ? 'md md--longe' : 'md'}
      viewBox={`0 0 ${MANDALA_SIZE} ${MANDALA_SIZE}`}
      role="img"
      aria-label={label ?? 'Imagem do dia: o teu mapa sob o céu de hoje'}
    >
      {nodes.map(draw)}
    </svg>
  );
}
