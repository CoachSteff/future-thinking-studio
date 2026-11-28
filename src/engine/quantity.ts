import type { Factor } from './types';

/** Five plain-language bands for a tendency without a unit. Thresholds split 0..1 evenly. */
export type LevelBand = 'very-low' | 'low' | 'medium' | 'high' | 'very-high';

export function levelBand(x: number): LevelBand {
  if (x < 0.2) return 'very-low';
  if (x < 0.4) return 'low';
  if (x < 0.6) return 'medium';
  if (x < 0.8) return 'high';
  return 'very-high';
}

export type FactorReading =
  | { kind: 'tendency'; ratio: number; band: LevelBand }
  | { kind: 'quantity'; ratio: number; band: LevelBand; value: number; unit: string; decimals: number };

/**
 * What a 0..1 engine value means for one factor. Screens render this; they never read `x` directly, so
 * adding a unit to a factor changes the display everywhere without touching the engine.
 */
export function readFactor(factor: Factor, x: number): FactorReading {
  const ratio = Math.max(0, Math.min(1, x));
  const band = levelBand(ratio);
  const q = factor.quantity;
  if (!q) return { kind: 'tendency', ratio, band };
  return {
    kind: 'quantity',
    ratio,
    band,
    value: q.low + ratio * (q.high - q.low),
    unit: q.unit,
    decimals: q.decimals ?? 0,
  };
}

/** The inverse: a real value typed by a user back to the engine's 0..1 scale, clamped. */
export function toRatio(factor: Factor, value: number): number {
  const q = factor.quantity;
  if (!q || q.high === q.low) return Math.max(0, Math.min(1, value));
  return Math.max(0, Math.min(1, (value - q.low) / (q.high - q.low)));
}
