import { describe, expect, it } from 'vitest';
import { buildModel, simulate } from './conformance';
import { FLAT_POINTS, isFlatRun, movedPoints } from './flat';
import { REFERENCE_CASES } from './referenceModes';

describe('A run in which nothing moves', () => {
  it('is flat for a freshly drawn diagram: every variable at 50, no disturbance', () => {
    const c = REFERENCE_CASES.find((x) => x.id === 'goal-seeking')!;
    const { model } = buildModel(c, 'a');
    expect(isFlatRun(model, simulate(model))).toBe(true);
  });

  it('is not flat once a step test disturbs it', () => {
    const c = REFERENCE_CASES.find((x) => x.id === 'goal-seeking')!;
    const { model } = buildModel(c, 'a');
    expect(isFlatRun(model, simulate(model, [{ time: 1, factorId: 'goal', delta: 10 }]))).toBe(false);
  });

  it('counts points on the variable\'s own scale, and a change of more than half a point as movement', () => {
    const index = { id: 'a', label: 'A', role: 'dynamic', tint: 'none', initial: 50, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true } as const;
    expect(movedPoints(index, [50, 50.4, 50.5])).toBeCloseTo(0.5);
    expect(movedPoints(index, [50, 50.6])).toBeGreaterThan(FLAT_POINTS);
    const euros = { ...index, unit: '€', initial: 1000, max: 2000 };
    expect(movedPoints(euros, [1000, 1009])).toBeCloseTo(0.45);
    expect(movedPoints(euros, [1000, 1011])).toBeGreaterThan(FLAT_POINTS);
  });

  it('is never claimed for an empty model', () => {
    const c = REFERENCE_CASES[0];
    const { model } = buildModel(c, 'a');
    expect(isFlatRun({ ...model, factors: [] }, simulate(model))).toBe(false);
  });
});
