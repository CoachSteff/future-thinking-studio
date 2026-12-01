/**
 * A tiny behaviour-over-time line, with a faint line at the starting value. On the 0..1 scale, or on `range` when
 * given, so small charts that share a range can be compared at a glance.
 */
export function Sparkline({
  series,
  range = [0, 1],
  color = 'var(--color-ink-soft)',
  className = '',
}: {
  series: number[];
  range?: [number, number];
  color?: string;
  className?: string;
}) {
  if (series.length < 2) return null;
  const W = 100;
  const H = 28;
  const [lo, hi] = range;
  const span = hi - lo || 1;
  // A flat range draws its line in the middle.
  const y = (v: number) => 2 + (hi === lo ? 0.5 : 1 - (v - lo) / span) * (H - 4);
  const pts = series.map((v, i) => `${((i / (series.length - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} aria-hidden>
      <line x1={0} x2={W} y1={y(series[0])} y2={y(series[0])} stroke="var(--color-border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

const SYMBOL: Record<number, string> = { 2: '++', 1: '+', 0: '0', [-1]: '−', [-2]: '−−' };
export const ratingSymbol = (r: number) => SYMBOL[r] ?? '0';
export const ratingColor = (r: number) =>
  r > 0 ? 'var(--rating-good)' : r < 0 ? 'var(--rating-bad)' : 'var(--color-ink-faint)';
