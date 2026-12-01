import { runStockFlow } from './stockflow';
import { scaleOf } from './quantity';
import { QUADRANTS, type Quadrant, type ScenarioModel, type ScenarioOverride, type SimulationResult } from './types';

/** The standard qualitative scale of wind tunnelling: ++, +, 0, -, --. */
export type Rating = -2 | -1 | 0 | 1 | 2;
export type Robustness = 'robust' | 'fragile' | 'not-robust';

export interface TunnelCell {
  quadrant: Quadrant;
  strategyId: string;
  rating: Rating;
  /**
   * Change of the performance indicators (aligned so higher is better), end minus start, as a share of each
   * indicator's scale (see `scaleOf`), averaged.
   */
  delta: number;
  /** The aligned indicator average over time, sampled for a small chart. */
  series: number[];
  /** Each performance indicator's own value over time, in its unit, sampled at `TunnelResult.times`. */
  values: Record<string, number[]>;
}

export interface TunnelResult {
  cells: TunnelCell[];
  robustness: Record<string, Robustness>;
  indicatorIds: string[];
  /** The moments the series and values are sampled at. */
  times: number[];
}

/** The lowest and highest value one indicator reaches in any cell, so its small charts can share one y-scale. */
export function indicatorRanges(cells: TunnelCell[], ids: string[]): Record<string, [number, number]> {
  const ranges: Record<string, [number, number]> = {};
  for (const id of ids) {
    let min = Infinity;
    let max = -Infinity;
    for (const c of cells) for (const v of c.values[id] ?? []) (min = Math.min(min, v)), (max = Math.max(max, v));
    if (min <= max) ranges[id] = [min, max];
  }
  return ranges;
}

/** Changes smaller than this count as neutral; twice this is a strong change. */
const STEP = 0.04;
const STRONG = 0.12;

export function rate(delta: number): Rating {
  if (delta >= STRONG) return 2;
  if (delta >= STEP) return 1;
  if (delta > -STEP) return 0;
  if (delta > -STRONG) return -1;
  return -2;
}

/** A strategy is robust when it is unfavourable in no scenario, fragile in one or two, not robust in three or four. */
export function robustness(ratings: Rating[]): Robustness {
  const bad = ratings.filter((r) => r < 0).length;
  return bad === 0 ? 'robust' : bad <= 2 ? 'fragile' : 'not-robust';
}

/** The values of the two exogenous variables in one quadrant of the matrix. */
export function scenarioOverrides(model: ScenarioModel, q: Quadrant): Record<string, ScenarioOverride> {
  const m = model.scenarioMatrix;
  if (!m) return {};
  const xHigh = q === 'q2' || q === 'q4';
  const yHigh = q === 'q1' || q === 'q2';
  return {
    [m.x.factorId]: { initial: xHigh ? m.x.high : m.x.low },
    [m.y.factorId]: { initial: yHigh ? m.y.high : m.y.low },
  };
}

/** The performance indicators: variables marked "higher is better" or "lower is better". */
export const indicatorIds = (model: ScenarioModel) => model.factors.filter((f) => f.desirability === 1 || f.desirability === -1).map((f) => f.id);

const SAMPLES = 40;
const sampleSteps = (n: number) => Array.from({ length: SAMPLES + 1 }, (_, i) => Math.round((i / SAMPLES) * (n - 1)));

function alignedSeries(model: ScenarioModel, result: SimulationResult, ids: string[]): number[] {
  return sampleSteps(result.times.length).map((step) => {
    const vals = ids.map((id) => {
      const f = model.factors.find((x) => x.id === id)!;
      const v = result.values[id][step] / scaleOf(f);
      return f.desirability === -1 ? -v : v;
    });
    return vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
  });
}

/**
 * Wind tunnelling: every strategy simulated in every scenario. The scenario sets the exogenous variables,
 * the strategy sets the policy variables; the scenario wins where both name the same variable.
 * Null when there is no scenario matrix or no performance indicator to judge by.
 */
export function windTunnel(model: ScenarioModel, run = runStockFlow): TunnelResult | null {
  const ids = indicatorIds(model);
  if (!model.scenarioMatrix || ids.length === 0) return null;
  const cells: TunnelCell[] = [];
  let times: number[] = [];
  for (const strategy of model.scenarios) {
    for (const q of QUADRANTS) {
      const result = run(model, { overrides: { ...strategy.overrides, ...scenarioOverrides(model, q) } });
      const series = alignedSeries(model, result, ids);
      const delta = series[series.length - 1] - series[0];
      const steps = sampleSteps(result.times.length);
      times = steps.map((i) => result.times[i]);
      const values = Object.fromEntries(ids.map((id) => [id, steps.map((i) => result.values[id][i])]));
      cells.push({ quadrant: q, strategyId: strategy.id, rating: rate(delta), delta, series, values });
    }
  }
  const verdicts: Record<string, Robustness> = {};
  for (const s of model.scenarios) verdicts[s.id] = robustness(cells.filter((c) => c.strategyId === s.id).map((c) => c.rating));
  return { cells, robustness: verdicts, indicatorIds: ids, times };
}
