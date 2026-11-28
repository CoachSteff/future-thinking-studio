import { arcGeometry, assignPorts, CARD_H, CARD_W } from '../canvas/geometry';
import type { ScenarioModel } from '../engine/types';
import { tintFill } from '../lib/tints';

/**
 * A small, static sketch of a model's map for preview cards, drawn with the canvas's own geometry: cards as
 * rounded blocks and the same curved arrows, solid (+) or dashed (-).
 */
export function MiniMap({ model, className = '' }: { model: ScenarioModel; className?: string }) {
  const W = 240;
  const H = 120;
  const pad = 8;
  const byId = new Map(model.factors.map((f) => [f.id, f]));
  const ports = assignPorts(model);
  const arcs = model.links.flatMap((l) => {
    const s = byId.get(l.source);
    const t = byId.get(l.target);
    const lp = ports.get(l.id);
    return s && t && lp ? [{ link: l, geo: arcGeometry(l, s, t, lp) }] : [];
  });
  if (model.factors.length === 0) return <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden />;

  const xs = [...model.factors.flatMap((f) => [f.position.x, f.position.x + CARD_W]), ...arcs.map((a) => a.geo.mid.x)];
  const ys = [...model.factors.flatMap((f) => [f.position.y, f.position.y + CARD_H]), ...arcs.map((a) => a.geo.mid.y)];
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(1, Math.max(...xs) - minX);
  const spanY = Math.max(1, Math.max(...ys) - minY);
  const k = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
  const offX = (W - spanX * k) / 2 - minX * k;
  const offY = (H - spanY * k) / 2 - minY * k;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden>
      <g transform={`translate(${offX} ${offY}) scale(${k})`}>
        {arcs.map(({ link, geo }) => (
          <g key={link.id}>
            <path
              d={geo.pathD}
              fill="none"
              stroke="var(--color-ink-faint)"
              strokeWidth={1.3}
              vectorEffect="non-scaling-stroke"
              strokeDasharray={link.polarity === -1 ? '4 3' : undefined}
            />
            <polygon
              points="0,0 -16,-8 -16,8"
              fill="var(--color-ink-faint)"
              transform={`translate(${geo.end.x} ${geo.end.y}) rotate(${(geo.arrowAngleRad * 180) / Math.PI})`}
            />
          </g>
        ))}
        {model.factors.map((f) => (
          <rect
            key={f.id}
            x={f.position.x}
            y={f.position.y}
            width={CARD_W}
            height={CARD_H}
            rx={14}
            style={{ fill: tintFill(f.tint) ?? 'var(--color-surface)' }}
            stroke={f.role === 'dynamic' ? 'var(--color-ink-soft)' : 'var(--color-signature)'}
            strokeWidth={1.4}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
    </svg>
  );
}
