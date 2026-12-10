import { describe, expect, it } from 'vitest';
import { buildModel, simulate } from './conformance';
import { FLAT_POINTS, isFlatRun, movedPoints, restingLoops } from './flat';
import { detectLoops } from './loops';
import type { CausalLink, Factor, ScenarioModel, SimulationResult } from './types';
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

describe('A loop at rest in a run that moves (B-108)', () => {
  const factor = (id: string): Factor => ({ id, label: id, role: 'dynamic', tint: 'none', initial: 50, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true });
  const link = (source: string, target: string, polarity: 1 | -1 = 1): CausalLink => ({
    id: `${source}-${target}`,
    source,
    target,
    polarity,
    strength: 'normal',
    delay: 'instant',
    curvature: 0.2,
  });
  // R: a > b > a, B: c > d > c (opposite back), and e outside every loop.
  const model = (links: CausalLink[], ids = ['a', 'b', 'c', 'd', 'e']) =>
    ({ factors: ids.map(factor), links, loopLabels: {} }) as unknown as ScenarioModel;
  const run = (moving: string[], ids = ['a', 'b', 'c', 'd', 'e']): SimulationResult => ({
    times: [0, 1, 2],
    values: Object.fromEntries(ids.map((id) => [id, moving.includes(id) ? [50, 55, 60] : [50, 50.2, 50.1]])),
    linkSignals: {},
    dominantLoopByStep: [],
  });
  const two = model([link('a', 'b'), link('b', 'a'), link('c', 'd'), link('d', 'c', -1)]);
  const codes = (m: ScenarioModel, r: SimulationResult) => restingLoops(m, r).map((l) => l.code);

  it('finds the loop that rests beside one that moves', () => {
    expect(codes(two, run(['a', 'b']))).toEqual(['B1']);
    expect(codes(two, run(['c', 'd']))).toEqual(['R1']);
  });

  it('finds one when only a variable outside every loop moves', () => {
    expect(codes(two, run(['e']))).toEqual(['R1', 'B1']);
  });

  it('finds none in a run in which nothing moves: the flat hint covers that', () => {
    const r = run([]);
    expect(isFlatRun(two, r)).toBe(true);
    expect(restingLoops(two, r)).toEqual([]);
  });

  it('finds none when every loop moves', () => {
    expect(restingLoops(two, run(['a', 'b', 'c', 'd']))).toEqual([]);
  });

  it('does not count a loop as resting when it shares a moving variable with a moving loop', () => {
    // R: a > b > a; B: b > c > b. Only a and b move, so c is still, but the B loop runs through b.
    const shared = model([link('a', 'b'), link('b', 'a'), link('b', 'c'), link('c', 'b', -1)], ['a', 'b', 'c']);
    const r = run(['a', 'b'], ['a', 'b', 'c']);
    expect(restingLoops(shared, r)).toEqual([]);
  });

  it('takes the loops it is given, so the panel can pass the engine\'s own', () => {
    const loops = detectLoops(two).filter((l) => l.type === 'R');
    expect(restingLoops(two, run(['e']), loops).map((l) => l.code)).toEqual(['R1']);
  });

  it('finds a loop at rest in a real run: a goal-seeking loop sits at its goal while a free variable is pushed', () => {
    const c = REFERENCE_CASES.find((x) => x.id === 'goal-seeking')!;
    const { model: m } = buildModel(c, 'a');
    const free = { ...factor('free'), position: { x: 0, y: 300 } };
    const withFree = { ...m, factors: [...m.factors, free] };
    const r = simulate(withFree, [{ time: 1, factorId: 'free', delta: 10 }]);
    expect(isFlatRun(withFree, r)).toBe(false);
    expect(restingLoops(withFree, r).length).toBe(detectLoops(withFree).length);
    expect(restingLoops(withFree, r).length).toBeGreaterThan(0);
  });
});
