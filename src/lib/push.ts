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

const HINT_KEY = 'fts-flat-hint-closed';

function closedIds(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(HINT_KEY) ?? '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** Whether the "nothing moves" hint was closed for this model (B-104). Remembered in this browser. */
export const flatHintClosed = (modelId: string) => closedIds().includes(modelId);

export function closeFlatHint(modelId: string) {
  try {
    localStorage.setItem(HINT_KEY, JSON.stringify([...closedIds().filter((id) => id !== modelId), modelId].slice(-200)));
  } catch {
    // Storage full or blocked: the hint simply comes back next time.
  }
}
