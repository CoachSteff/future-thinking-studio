import { engineFor } from './engine';
import { heldSpans } from './limits';
import { isIndex, lower, paceOf, upper } from './stockflow';
import type { LiveNudge, ScenarioModel, SimulationResult } from './types';

/** A variable that reaches its limit within this share of the run hits it early: the loop outruns the chart. */
export const EARLY_SHARE = 0.4;
/** "Slow down time" aims for the first variable to reach its limit at this share of the run. */
export const TARGET_SHARE = 0.6;
/** The slowest pace "Slow down time" offers: this many times slower than the constants as written. */
export const MAX_SLOWDOWN = 20;

export interface LimitHit {
  factorId: string;
  side: 'lower' | 'upper';
  /** When it gets there, in time units. */
  time: number;
}

/**
 * The first index variable (0 to 100, or its own finite range) that a run carries to one of its limits, and when.
 * A variable that starts at its limit is not counted: nothing carried it there.
 */
export function firstLimitHit(model: ScenarioModel, result: SimulationResult): LimitHit | null {
  let best: LimitHit | null = null;
  for (const f of model.factors) {
    if (!isIndex(f)) continue;
    const lo = lower(f);
    const hi = upper(f);
    const series = result.values[f.id];
    if (!series || !Number.isFinite(lo) || !Number.isFinite(hi)) continue;
    const span = heldSpans(series, lo, hi).find((s) => s.start > 0);
    if (!span) continue;
    const time = result.times[span.start];
    if (!best || time < best.time) best = { factorId: f.id, side: span.side, time };
  }
  return best;
}

/** The first limit hit, when it comes within `EARLY_SHARE` of the run. */
export function earlyLimitHit(model: ScenarioModel, result: SimulationResult): LimitHit | null {
  const hit = firstLimitHit(model, result);
  return hit && hit.time <= EARLY_SHARE * model.meta.horizon ? hit : null;
}

/** How many times slower than written a model's clock runs: 1 for a model that states no pace. */
export const slowdownOf = (meta: ScenarioModel['meta']): number => paceOf(meta);

/** The model at `slowdown` times the written pace, for its current horizon. */
export const withSlowdown = (model: ScenarioModel, slowdown: number): ScenarioModel => {
  const { paceHorizon: _old, ...meta } = model.meta;
  return { ...model, meta: slowdown === 1 ? meta : { ...meta, paceHorizon: model.meta.horizon / slowdown } };
};

/**
 * The slowdown at which the first variable reaches its limit at about `TARGET_SHARE` of the run, with the same
 * nudges, rounded to a tenth; `MAX_SLOWDOWN` when even that is too fast. Slowing the clock moves every limit hit
 * later, so a bisection on the slowdown finds it.
 */
export function slowdownToFit(model: ScenarioModel, nudges: LiveNudge[] = []): number {
  const target = TARGET_SHARE * model.meta.horizon;
  const hitAt = (slowdown: number) => {
    const m = withSlowdown(model, slowdown);
    return firstLimitHit(m, engineFor(m).run(m, { nudges }))?.time ?? Infinity;
  };
  if (hitAt(MAX_SLOWDOWN) <= target) return MAX_SLOWDOWN;
  let lo = 1;
  let hi = MAX_SLOWDOWN;
  for (let i = 0; i < 24 && hi - lo > 0.05; i++) {
    const mid = Math.sqrt(lo * hi);
    if (hitAt(mid) < target) lo = mid;
    else hi = mid;
  }
  return Math.round(hi * 10) / 10;
}
