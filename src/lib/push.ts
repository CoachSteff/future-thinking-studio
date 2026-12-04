import { STEP_POINTS } from '../engine/flat';
import { scaleOf } from '../engine/quantity';
import type { DetectedLoop, Factor, ScenarioModel } from '../engine/types';

/**
 * The variable a flat run offers to push (B-092): one in a reinforcing loop, else in any loop, else the first one
 * that can change. A push on a loop variable sets the loop going; outside a loop it may only shift one line.
 */
export function pushTarget(model: ScenarioModel, loops: DetectedLoop[]): Factor | undefined {
  const loop = loops.find((l) => l.type === 'R') ?? loops[0];
  // The first one drawn, so the offer does not depend on the order of the loop's ids.
  const inLoop = loop && model.factors.find((f) => loop.factorIds.includes(f.id));
  return inLoop ?? model.factors.find((f) => f.role === 'dynamic') ?? model.factors[0];
}

/** How far one push moves a variable: the step test's STEP_POINTS, on the variable's own scale. */
export const pushSize = (f: Factor) => (STEP_POINTS / 100) * scaleOf(f);
