import { describe, expect, it } from 'vitest';
import { buildModel, simulate } from './conformance';
import { scaleOf } from './quantity';
import { REFERENCE_CASES } from './referenceModes';
import { classifyShape, type Shape } from './shape';

/** The shape a participant should see on each basic mode's carrier, in its expert (style c) version. */
const EXPECTED: Record<string, Shape> = {
  'exponential-growth': 'exponential-rise',
  'goal-seeking': 'rise',
  's-shaped-growth': 's-curve',
  'overshoot-and-collapse': 'rise-fall',
  oscillation: 'oscillation',
};

describe('Prediction shapes on the five basic modes (B-062, style c)', () => {
  for (const [id, shape] of Object.entries(EXPECTED)) {
    it(`reads ${id} as ${shape}`, () => {
      const c = REFERENCE_CASES.find((x) => x.id === id)!;
      const { model, nudges } = buildModel(c, 'c');
      const r = simulate(model, nudges);
      const f = model.factors.find((x) => x.id === c.carriers[0])!;
      // Read on the share of the variable's scale, as the simulation panel does.
      expect(classifyShape(r.values[f.id].map((v) => v / scaleOf(f)))).toBe(shape);
    });
  }
});
