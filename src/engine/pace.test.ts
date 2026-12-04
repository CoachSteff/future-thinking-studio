import { describe, expect, it } from 'vitest';
import { decodeModel, encodeModel } from '../lib/share';
import { normalizeModel } from './model';
import { earlyLimitHit, firstLimitHit, MAX_SLOWDOWN, slowdownOf, slowdownToFit, TARGET_SHARE, withSlowdown } from './pace';
import { runStockFlow } from './stockflow';
import type { CausalLink, Factor, LiveNudge, ScenarioModel } from './types';

const factor = (id: string, initial: number, extra: Partial<Factor> = {}): Factor => ({
  id, label: id, role: 'dynamic', tint: 'none', initial, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true, ...extra,
});
const link = (id: string, source: string, target: string, extra: Partial<CausalLink> = {}): CausalLink => ({
  id, source, target, polarity: 1, strength: 'normal', delay: 'instant', curvature: 0, ...extra,
});
const model = (factors: Factor[], links: CausalLink[], meta: Partial<ScenarioModel['meta']> = {}): ScenarioModel => ({
  schemaVersion: '2.0.0',
  meta: { id: 'm', title: 'm', description: '', timeUnit: 'Months', horizon: 24, dt: 0.1, engine: 'stock-flow', ...meta },
  factors, links, loopLabels: {}, scenarios: [], walkthrough: [],
});
/** The B-090 case: two index variables in a reinforcing loop, normal arrows, no delay, on a new 24-month model. */
const loop = (a: number) => model([factor('A', a), factor('B', 50)], [link('l1', 'A', 'B'), link('l2', 'B', 'A')]);
const push: LiveNudge[] = [{ time: 1, factorId: 'A', delta: 10 }];
const at = (m: ScenarioModel, nudges: LiveNudge[], id: string, t: number) => runStockFlow(m, { nudges }).values[id][Math.round(t / m.meta.dt)];

describe('A model pace (B-090)', () => {
  it('leaves a model that states none exactly as it was', () => {
    const m = loop(75);
    expect(slowdownOf(m.meta)).toBe(1);
    expect(runStockFlow(withSlowdown(m, 1)).values).toEqual(runStockFlow(m).values);
  });

  it('stretches every simple time constant together: k times slower reaches at k·t what pace 1 reaches at t', () => {
    const base = model(
      [factor('A', 60), factor('B', 50), factor('S', 0, { kind: 'stock', unit: 'x', max: null }), factor('D', 50)],
      [link('l1', 'A', 'B'), link('l2', 'B', 'A'), link('l3', 'A', 'S'), link('l4', 'A', 'D', { delay: 'short' })],
      { horizon: 12 },
    );
    const slow = withSlowdown({ ...base, meta: { ...base.meta, horizon: 48 } }, 4);
    for (const id of ['A', 'B', 'S', 'D']) for (const t of [2, 5, 8]) expect(at(slow, [], id, 4 * t)).toBeCloseTo(at(base, [], id, t), 1); // same dt, so only the integration error differs
  });

  it('keeps a delay time and a rate set behind ƒx exact', () => {
    const exact = (meta: Partial<ScenarioModel['meta']>) =>
      model([factor('A', 60), factor('S', 0, { kind: 'stock', unit: 'x', max: null }), factor('D', 50)], [link('l1', 'A', 'S', { rate: 10 }), link('l2', 'A', 'D', { delayTime: 3 })], meta);
    const fast = exact({});
    const slow = exact({ paceHorizon: 6 });
    for (const id of ['S', 'D']) expect(at(slow, [], id, 5)).toBeCloseTo(at(fast, [], id, 5), 9);
  });

  it('is kept by the file check and the share code, and dropped when it is not a number', async () => {
    const m = withSlowdown(loop(75), 4);
    expect(normalizeModel(m)!.meta.paceHorizon).toBe(6);
    expect((await decodeModel(await encodeModel(m)))!.meta.paceHorizon).toBe(6);
    expect(normalizeModel({ ...m, meta: { ...m.meta, paceHorizon: 'fast' as unknown as number } })!.meta.paceHorizon).toBeUndefined();
  });
});

describe('Slow down time (B-090)', () => {
  it('finds the early edge: a variable carried to 100 in the first 40 % of the run, not one that starts there, not a flat run', () => {
    expect(earlyLimitHit(loop(75), runStockFlow(loop(75)))).toMatchObject({ factorId: 'B', side: 'upper' });
    expect(earlyLimitHit(loop(50), runStockFlow(loop(50)))).toBeNull();
    const top = model([factor('A', 100), factor('B', 50)], []);
    expect(firstLimitHit(top, runStockFlow(top))).toBeNull();
  });

  for (const [name, m, nudges] of [
    ['A at 75', loop(75), []],
    ['a +10 push', loop(50), push],
  ] as const)
    it(`moves the first edge to 55-65 % of the run for ${name}, and the curve bends upward before it`, () => {
      const slowdown = slowdownToFit(m, [...nudges]);
      expect(slowdown).toBeGreaterThan(1);
      const slow = withSlowdown(m, slowdown);
      const r = runStockFlow(slow, { nudges: [...nudges] });
      const hit = firstLimitHit(slow, r)!;
      expect(hit.time / 24).toBeGreaterThanOrEqual(TARGET_SHARE - 0.05);
      expect(hit.time / 24).toBeLessThanOrEqual(TARGET_SHARE + 0.05);
      expect(earlyLimitHit(slow, r)).toBeNull();
      // Accelerating: each stretch of 4 months before the edge adds more than the one before it.
      const B = (t: number) => r.values.B[Math.round(t * 10)];
      const steps = [2, 6, 10, 14].filter((t) => t + 4 <= hit.time).map((t) => B(t + 4) - B(t));
      for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
    });

  it('offers no more than MAX_SLOWDOWN', () => {
    const steep = model([factor('A', 90), factor('B', 50)], [link('l1', 'A', 'B', { strength: 'strong' }), link('l2', 'B', 'A', { strength: 'strong' })], { horizon: 4 });
    expect(slowdownToFit(steep)).toBeLessThanOrEqual(MAX_SLOWDOWN);
  });
});
