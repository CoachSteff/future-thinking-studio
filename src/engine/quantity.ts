import type { Factor } from './types';

/** Five plain-language bands, read against a variable's scale. */
export type LevelBand = 'very-low' | 'low' | 'medium' | 'high' | 'very-high';

export function levelBand(ratio: number): LevelBand {
  if (ratio < 0.2) return 'very-low';
  if (ratio < 0.4) return 'low';
  if (ratio < 0.6) return 'medium';
  if (ratio < 0.8) return 'high';
  return 'very-high';
}

/** "High" for a variable without a unit: its values are an index where 50 is average. */
export const INDEX_HIGH = 100;

/**
 * The value at which a variable's bar is full and its band reads "very high": its upper limit, or 100 for an
 * index without a unit, or twice its starting value for one with a unit. Values may go beyond it; that is
 * shown, never cut off.
 */
export function scaleOf(f: Factor): number {
  if (typeof f.max === 'number' && f.max > 0) return f.max;
  if (!f.unit) return INDEX_HIGH;
  return Math.max(1, Math.abs(f.initial) * 2);
}

export interface FactorReading {
  /** Share of the scale, cut to 0..1 for a bar. */
  ratio: number;
  /** How many times the scale the value is, when it is beyond it; otherwise null. */
  beyond: number | null;
  band: LevelBand;
  value: number;
  unit?: string;
}

/** What a value means for one variable. Screens render this, so a unit changes the display everywhere. */
export function readFactor(factor: Factor, x: number): FactorReading {
  const share = x / scaleOf(factor);
  return {
    ratio: Math.max(0, Math.min(1, share)),
    beyond: share > 1.005 ? share : null,
    band: levelBand(share),
    value: x,
    unit: factor.unit,
  };
}
