import { describe, expect, it } from 'vitest';
import { heldSpans, limitsOf } from './limits';
import { runStockFlow } from './stockflow';
import type { CausalLink, Factor, ScenarioModel } from './types';

const F = (id: string, initial: number, extra: Partial<Factor> = {}): Factor => ({
  id, label: id, role: 'dynamic', tint: 'none', initial, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true, ...extra,
});
const L = (id: string, source: string, target: string): CausalLink => ({
  id, source, target, polarity: 1, strength: 'normal', delay: 'instant', curvature: 0.3,
});

describe('heldSpans', () => {
  it('marks a J-curve that hits 100 from the first sample that touches it', () => {
    const j = Array.from({ length: 40 }, (_, i) => Math.min(100, 50 * Math.exp(0.05 * i)));
    const first = j.findIndex((v) => v >= 100);
    expect(heldSpans(j, 0, 100)).toEqual([{ side: 'upper', bound: 100, start: first, end: 39 }]);
  });

  it('uses a variable\'s own min and max', () => {
    const f = F('x', 20, { unit: 'k', min: 10, max: 30 });
    const { lo, hi } = limitsOf(f);
    expect([lo, hi]).toEqual([10, 30]);
    const s = [20, 15, 10.004, 10, 10, 12, 25, 30, 30, 29];
    expect(heldSpans(s, lo, hi)).toEqual([
      { side: 'lower', bound: 10, start: 2, end: 4 },
      { side: 'upper', bound: 30, start: 7, end: 8 },
    ]);
  });

  it('does not mark a curve that passes 99.5 and turns back', () => {
    const s = Array.from({ length: 41 }, (_, i) => 99.5 - ((i - 20) / 20) ** 2 * 30);
    expect(Math.max(...s)).toBe(99.5);
    expect(heldSpans(s, 0, 100)).toEqual([]);
    expect(heldSpans(s, 0, 100, { near: 1 })).toEqual([]);
  });

  it('needs two samples in a row and never reaches a missing limit', () => {
    expect(heldSpans([50, 100, 90, 0, 40], 0, 100)).toEqual([]);
    expect(heldSpans([0, 0, -5, -5], -Infinity, Infinity)).toEqual([]);
    expect(limitsOf(F('u', 1, { unit: 'k' })).hi).toBe(Infinity);
    expect(limitsOf(F('i', 1)).hi).toBe(100);
    expect(limitsOf(F('n', 1, { min: null })).lo).toBe(-Infinity);
  });

  it('with near, marks a curve closing in on its limit from where it comes within near', () => {
    // Creeps up to 100 and stops 0.06 short when the run ends: a plateau to the eye, held back by the limit.
    const s = Array.from({ length: 30 }, (_, i) => 100 - 50 * Math.exp(-0.3 * i));
    const from = s.findIndex((v) => v >= 99);
    expect(heldSpans(s, 0, 100)).toEqual([]);
    expect(heldSpans(s, 0, 100, { near: 1 })).toEqual([{ side: 'upper', bound: 100, start: from, end: 29 }]);
    // Reaching the limit, the approach is part of the same stretch.
    const hit = [...s.slice(0, 20), 100, 100, 100];
    expect(heldSpans(hit, 0, 100, { near: 1 })).toEqual([{ side: 'upper', bound: 100, start: from, end: 22 }]);
    // Standing still near the limit is not closing in.
    expect(heldSpans([50, 99.5, 99.5, 99.5], 0, 100, { near: 1 })).toEqual([]);
  });

  it('marks the reinforcing loop of two index variables as it closes in on 100', () => {
    const model: ScenarioModel = {
      schemaVersion: '2.0.0', meta: { id: 'm', title: '', description: '', timeUnit: 'Months', horizon: 24, dt: 0.1, engine: 'stock-flow' },
      factors: [F('a', 60), F('b', 50)], links: [L('ab', 'a', 'b'), L('ba', 'b', 'a')], loopLabels: {}, scenarios: [], walkthrough: [],
    };
    const r = runStockFlow(model);
    const spans = heldSpans(r.values.a, 0, 100, { near: 1 });
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ side: 'upper', bound: 100, end: r.times.length - 1 });
    expect(r.values.a[spans[0].start - 1]).toBeLessThan(99);
    expect(r.times[spans[0].start]).toBeLessThan(20);
  });
});
