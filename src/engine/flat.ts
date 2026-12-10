import { detectLoops } from './loops';
import { scaleOf } from './quantity';
import type { DetectedLoop, Factor, ScenarioModel, SimulationResult } from './types';

/** A variable that changes by no more than this many points (hundredths of its scale) over a run has not moved. */
export const FLAT_POINTS = 0.5;

/** How far a variable moves over a run, in points: hundredths of its scale, so an index reads in its own 0..100. */
export function movedPoints(f: Factor, series: number[] | undefined): number {
  if (!series?.length) return 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of series) (lo = Math.min(lo, x)), (hi = Math.max(hi, x));
  if (!Number.isFinite(hi - lo)) return Infinity;
  return ((hi - lo) / scaleOf(f)) * 100;
}

/**
 * Whether nothing in the run moves: every variable stays within FLAT_POINTS of where it started. A freshly drawn
 * diagram does this, because every variable starts at 50, the middle of its index, where it pushes nothing.
 */
export function isFlatRun(model: ScenarioModel, result: SimulationResult): boolean {
  return model.factors.length > 0 && model.factors.every((f) => movedPoints(f, result.values[f.id]) <= FLAT_POINTS);
}

/** The default disturbance test: a step of 10 points at time 1. */
export const STEP_POINTS = 10;
export const STEP_TIME = 1;

/**
 * The loops that rest while the rest of the run moves (B-108): every variable of the loop stays within FLAT_POINTS,
 * and at least one other variable moves. None in a flat run, which the flat hint covers. A balancing loop at rest may
 * simply sit at its goal, so this is no fault, only a loop the run does not show at work.
 */
export function restingLoops(model: ScenarioModel, result: SimulationResult, loops: DetectedLoop[] = detectLoops(model)): DetectedLoop[] {
  const byId = new Map(model.factors.map((f) => [f.id, f]));
  const still = new Set(model.factors.filter((f) => movedPoints(f, result.values[f.id]) <= FLAT_POINTS).map((f) => f.id));
  if (still.size === model.factors.length) return [];
  return loops.filter((l) => l.factorIds.every((id) => byId.has(id) && still.has(id)));
}
