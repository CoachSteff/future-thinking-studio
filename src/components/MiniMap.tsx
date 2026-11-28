import type { ScenarioModel } from '../engine/types';

/** A small, static sketch of a model's map for preview cards: nodes as dots, links solid (+) or dashed (-). */
export function MiniMap({ model, className = '' }: { model: ScenarioModel; className?: string }) {
  const W = 240;
  const H = 120;
  const pad = 14;
  const xs = model.factors.map((f) => f.position.x);
  const ys = model.factors.map((f) => f.position.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(1, Math.max(...xs) - minX);
  const spanY = Math.max(1, Math.max(...ys) - minY);
  const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
  const offX = (W - spanX * scale) / 2;
  const offY = (H - spanY * scale) / 2;
  const pos = new Map(
    model.factors.map((f) => [f.id, { x: offX + (f.position.x - minX) * scale, y: offY + (f.position.y - minY) * scale }]),
  );

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden>
      {model.links.map((l) => {
        const a = pos.get(l.source);
        const b = pos.get(l.target);
        if (!a || !b) return null;
        return (
          <line
            key={l.id}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="var(--color-ink-faint)"
            strokeWidth={1.4}
            strokeDasharray={l.polarity === -1 ? '4 3' : undefined}
          />
        );
      })}
      {model.factors.map((f) => {
        const p = pos.get(f.id);
        if (!p) return null;
        return (
          <circle
            key={f.id}
            cx={p.x}
            cy={p.y}
            r={6}
            fill="var(--color-surface)"
            stroke={f.role === 'dynamic' ? 'var(--color-ink-soft)' : 'var(--color-signature)'}
            strokeWidth={1.6}
          />
        );
      })}
    </svg>
  );
}
