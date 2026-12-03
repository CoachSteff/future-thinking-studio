import { useRef, useState } from 'react';
import { useT } from '../i18n';

type Point = [number, number];

const W = 320;
const H = 160;
const PAD = { left: 34, right: 10, top: 10, bottom: 20 };
/** How close, in screen pixels, a press must be to a point to pick it up rather than add a new one. */
const HIT = 14;

/** A round step for about a hundredth of the range, never finer than the two decimals a formula keeps. */
function stepFor(range: number) {
  const raw = Math.max(range / 100, 0.01);
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw - 1e-12) ?? raw;
}

interface Domain {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** The points with some room around them, so the first and last can be dragged outward a little. */
function domainOf(points: Point[]): Domain {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (x1 === x0) x1 = x0 + 1;
  if (y1 === y0) [y0, y1] = [y0 - 1, y1 + 1];
  const dx = (x1 - x0) * 0.08;
  const dy = (y1 - y0) * 0.15;
  return { x0: x0 - dx, x1: x1 + dx, y0: y0 - dy, y1: y1 + dy };
}

const label = (v: number) => String(Math.round(v * 100) / 100);

/**
 * The points of one `lookup` drawn as a small curve. Drag a point to move it (it stays between its neighbours in
 * x), press beside the line to add a point there, and remove the selected point with the button or Delete.
 * Every change hands back the whole list of points, rising in x.
 */
export function LookupCurve({ points, onChange, name }: { points: Point[]; onChange: (points: Point[]) => void; name: string }) {
  const { t } = useT();
  const svg = useRef<SVGSVGElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  // The scale holds still while a point is dragged, so the point stays under the finger.
  const [frozen, setFrozen] = useState<Domain | null>(null);
  const drag = useRef<number | null>(null);
  const d = frozen ?? domainOf(points);
  const sx = (x: number) => PAD.left + ((x - d.x0) / (d.x1 - d.x0)) * (W - PAD.left - PAD.right);
  const sy = (y: number) => H - PAD.bottom - ((y - d.y0) / (d.y1 - d.y0)) * (H - PAD.top - PAD.bottom);
  const xStep = stepFor(d.x1 - d.x0);
  const yStep = stepFor(d.y1 - d.y0);
  const snap = (v: number, step: number) => Math.round(v / step) * step;

  /** Where a pointer is, in the curve's own numbers, and its distance in screen pixels to each point. */
  const locate = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * H;
    const x = d.x0 + ((px - PAD.left) / (W - PAD.left - PAD.right)) * (d.x1 - d.x0);
    const y = d.y0 + ((H - PAD.bottom - py) / (H - PAD.top - PAD.bottom)) * (d.y1 - d.y0);
    const scale = r.width / W;
    const near = points.map(([a, b]) => Math.hypot(sx(a) - px, sy(b) - py) * scale);
    return { x, y, near };
  };

  /** Point k moved to (x, y): kept strictly between its neighbours in x and inside the drawn area. */
  const moved = (list: Point[], k: number, x: number, y: number): Point[] => {
    const lo = k > 0 ? list[k - 1][0] + xStep : d.x0;
    const hi = k < list.length - 1 ? list[k + 1][0] - xStep : d.x1;
    const nx = Math.min(hi, Math.max(lo, snap(x, xStep)));
    const ny = Math.min(d.y1, Math.max(d.y0, snap(y, yStep)));
    return list.map((p, i) => (i === k ? [nx, ny] : p));
  };

  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const { x, y, near } = locate(e);
    const best = near.reduce((b, v, i) => (v < near[b] ? i : b), 0);
    let k = best;
    if (near[best] > HIT) {
      // A new point, where no point stands yet in x.
      const nx = snap(x, xStep);
      if (points.some((p) => Math.abs(p[0] - nx) < xStep / 2)) return;
      k = points.filter((p) => p[0] < nx).length;
      const next: Point[] = [...points.slice(0, k), [nx, Math.min(d.y1, Math.max(d.y0, snap(y, yStep)))], ...points.slice(k)];
      onChange(next);
    }
    setSelected(k);
    setFrozen(d);
    drag.current = k;
    e.currentTarget.setPointerCapture(e.pointerId);
    svg.current?.focus({ preventScroll: true });
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag.current === null) return;
    const { x, y } = locate(e);
    onChange(moved(points, drag.current, x, y));
  };
  const up = () => {
    drag.current = null;
    setFrozen(null);
  };
  const remove = () => {
    if (selected === null || points.length <= 2) return;
    onChange(points.filter((_, i) => i !== selected));
    setSelected(null);
  };
  const key = (e: React.KeyboardEvent) => {
    if (selected === null) {
      if (e.key.startsWith('Arrow')) (e.preventDefault(), setSelected(0));
      return;
    }
    const [x, y] = points[selected];
    const by: Record<string, [number, number]> = { ArrowLeft: [-xStep, 0], ArrowRight: [xStep, 0], ArrowUp: [0, yStep], ArrowDown: [0, -yStep] };
    if (e.key in by) {
      e.preventDefault();
      onChange(moved(points, selected, x + by[e.key][0], y + by[e.key][1]));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove();
    } else if (e.key === '[' || e.key === ']') {
      // Brackets step through the points, as the arrows move them.
      e.preventDefault();
      setSelected(Math.min(points.length - 1, Math.max(0, selected + (e.key === ']' ? 1 : -1))));
    }
  };

  const line = points.map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ');
  const first = points[0];
  const last = points[points.length - 1];
  const top = Math.max(...points.map((q) => q[1]));
  const bottom = Math.min(...points.map((q) => q[1]));
  const chosen = selected !== null && selected < points.length ? points[selected] : null;
  return (
    <figure data-lookup-curve className="m-0 flex flex-col gap-1 text-[11px] text-fg-faint">
      <figcaption className="font-semibold text-fg-soft">{t('formula.curve.title', { name })}</figcaption>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        role="application"
        aria-label={t('formula.curve.label', { name, points: points.map(([x, y]) => `${label(x)}, ${label(y)}`).join('; ') })}
        tabIndex={0}
        className="block w-full max-w-[28rem] touch-none select-none rounded border border-line bg-canvas outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand)]"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        <line x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke="var(--color-line)" />
        <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--color-line)" />
        {/* The axes name the points' own range: lowest and highest y, first and last x. */}
        <text x={PAD.left - 4} y={sy(top) + 3} textAnchor="end" fontSize="9" fill="currentColor">{label(top)}</text>
        <text x={PAD.left - 4} y={sy(bottom) + 3} textAnchor="end" fontSize="9" fill="currentColor">{label(bottom)}</text>
        <text x={sx(first[0])} y={H - 6} textAnchor="middle" fontSize="9" fill="currentColor">{label(first[0])}</text>
        <text x={sx(last[0])} y={H - 6} textAnchor="middle" fontSize="9" fill="currentColor">{label(last[0])}</text>
        {/* Flat beyond the first and the last point, as the formula computes. */}
        <line x1={PAD.left} x2={sx(first[0])} y1={sy(first[1])} y2={sy(first[1])} stroke="var(--color-brand)" strokeDasharray="3 3" opacity={0.6} />
        <line x1={sx(last[0])} x2={W - PAD.right} y1={sy(last[1])} y2={sy(last[1])} stroke="var(--color-brand)" strokeDasharray="3 3" opacity={0.6} />
        <polyline points={line} fill="none" stroke="var(--color-brand)" strokeWidth={2} strokeLinejoin="round" />
        {points.map(([x, y], i) => (
          <circle
            key={i}
            data-point={i}
            data-selected={i === selected || undefined}
            cx={sx(x)}
            cy={sy(y)}
            r={i === selected ? 6 : 4.5}
            fill={i === selected ? 'var(--color-brand)' : 'var(--color-canvas)'}
            stroke="var(--color-brand)"
            strokeWidth={2}
            className="cursor-grab"
          />
        ))}
      </svg>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex-1">{chosen ? t('formula.curve.point', { x: label(chosen[0]), y: label(chosen[1]) }) : t('formula.curve.hint')}</span>
        <button
          type="button"
          data-lookup-remove
          disabled={!chosen || points.length <= 2}
          onMouseDown={(e) => e.preventDefault()}
          onClick={remove}
          className="min-h-7 rounded-[var(--radius-sm)] border border-line bg-canvas px-2 text-fg hover:bg-canvas-alt disabled:opacity-40"
        >
          {t('formula.curve.remove')}
        </button>
      </div>
    </figure>
  );
}
