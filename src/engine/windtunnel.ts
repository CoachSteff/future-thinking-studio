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
}

export interface TunnelResult {
  cells: TunnelCell[];
  robustness: Record<string, Robustness>;
  indicatorIds: string[];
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

function alignedSeries(model: ScenarioModel, result: SimulationResult, ids: string[], samples = 40): number[] {
  const n = result.times.length;
  return Array.from({ length: samples + 1 }, (_, i) => {
    const step = Math.round((i / samples) * (n - 1));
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
  for (const strategy of model.scenarios) {
    for (const q of QUADRANTS) {
      const result = run(model, { overrides: { ...strategy.overrides, ...scenarioOverrides(model, q) } });
      const series = alignedSeries(model, result, ids);
      const delta = series[series.length - 1] - series[0];
      cells.push({ quadrant: q, strategyId: strategy.id, rating: rate(delta), delta, series });
    }
  }
  const verdicts: Record<string, Robustness> = {};
  for (const s of model.scenarios) verdicts[s.id] = robustness(cells.filter((c) => c.strategyId === s.id).map((c) => c.rating));
  return { cells, robustness: verdicts, indicatorIds: ids };
}
