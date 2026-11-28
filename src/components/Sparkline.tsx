/** A tiny behaviour-over-time line on the 0..1 scale, with a faint line at the starting value. */
export function Sparkline({ series, color = 'var(--color-ink-soft)', className = '' }: { series: number[]; color?: string; className?: string }) {
  if (series.length < 2) return null;
  const W = 100;
  const H = 28;
  const y = (v: number) => 2 + (1 - v) * (H - 4);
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
