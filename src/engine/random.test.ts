import { describe, expect, it } from 'vitest';
import { type Clock, evaluate, FUNCTIONS, isFormulaError, parseFormula, resolveConstants, usesRandom } from './formula';
import { normalizeModel, parseJson } from './model';
import { draw, mulberry32, newSeed } from './random';
import { runStockFlow } from './stockflow';
import type { CausalLink, Factor, ScenarioModel } from './types';

const clock = (stepStart: number, extra: Partial<Clock> = {}): Clock => ({ time: stepStart, stepStart, dt: 0.1, horizon: 24, ...extra });
const calc = (text: string, c: Clock) => {
  const parsed = parseFormula(text);
  if (isFormulaError(parsed)) throw new Error(parsed.kind);
  return evaluate(resolveConstants(parsed, () => false).ast, () => 0, c);
};

describe('the seeded generator', () => {
  it('gives the same numbers for the same seed, and others for another', () => {
    const a = mulberry32(42), b = mulberry32(42), c = mulberry32(43);
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(c()).not.toBe(xs[0]);
    for (const x of xs) expect(x >= 0 && x < 1).toBe(true);
  });

  it('keys a draw by seed, variable, call and time unit', () => {
    expect(draw(1, 2, 3, 4)()).toBe(draw(1, 2, 3, 4)());
    const others = [draw(9, 2, 3, 4)(), draw(1, 9, 3, 4)(), draw(1, 2, 9, 4)(), draw(1, 2, 3, 9)()];
    expect(new Set([draw(1, 2, 3, 4)(), ...others]).size).toBe(5);
  });

  it('makes new seeds that are whole 32-bit numbers', () => {
    const s = newSeed();
    expect(Number.isInteger(s) && s >= 0 && s < 2 ** 32).toBe(true);
  });
});

describe('random and normal in a formula', () => {
  it('are listed functions with two arguments', () => {
    expect(FUNCTIONS).toEqual(expect.arrayContaining(['random', 'normal']));
    expect(isFormulaError(parseFormula('random(1)'))).toBe(true);
    expect(isFormulaError(parseFormula('normal(1, 2, 3)'))).toBe(true);
    expect(isFormulaError(parseFormula('random(1, 2) + normal(0; 1)'))).toBe(false);
  });

  it('draw uniformly between min and max', () => {
    const xs = Array.from({ length: 2000 }, (_, t) => calc('random(2, 5)', clock(t, { seed: 7 })));
    for (const x of xs) expect(x >= 2 && x < 5).toBe(true);
    expect(xs.reduce((a, b) => a + b) / xs.length).toBeCloseTo(3.5, 1);
  });

  it('draw from a bell curve with the given mean and spread', () => {
    const xs = Array.from({ length: 4000 }, (_, t) => calc('normal(10, 2)', clock(t, { seed: 7 })));
    const mean = xs.reduce((a, b) => a + b) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    expect(mean).toBeCloseTo(10, 0);
    expect(sd).toBeGreaterThan(1.85);
    expect(sd).toBeLessThan(2.15);
  });

  it('hold one draw through a whole time unit, Runge-Kutta stages included', () => {
    const first = calc('random(0, 1)', clock(1, { seed: 3 }));
    for (const stepStart of [1, 1.1, 1.5, 1.9]) {
      for (const time of [stepStart, stepStart + 0.05, stepStart + 0.1]) expect(calc('random(0, 1)', clock(stepStart, { time, seed: 3 }))).toBe(first);
    }
    // A step at 0.95 with half the dt still belongs to the unit before; the step nearest to 2 starts the next one.
    expect(calc('random(0, 1)', clock(0.95, { dt: 0.05, seed: 3 }))).not.toBe(first);
    expect(calc('random(0, 1)', clock(2, { seed: 3 }))).not.toBe(first);
  });

  it('gives each call in a formula its own draw', () => {
    expect(calc('random(0, 1) - random(0, 1)', clock(0, { seed: 1 }))).not.toBe(0);
  });

  it('change with the seed', () => {
    expect(calc('random(0, 1)', clock(0, { seed: 1 }))).not.toBe(calc('random(0, 1)', clock(0, { seed: 2 })));
  });
});

const F = (id: string, label: string, initial: number, extra: Partial<Factor> = {}): Factor => ({
  id, label, role: 'dynamic', tint: 'none', initial, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true, ...extra,
});
const L = (id: string, source: string, target: string, extra: Partial<CausalLink> = {}): CausalLink => ({
  id, source, target, polarity: 1, strength: 'normal', delay: 'instant', curvature: 0.3, ...extra,
});
/** Demand drawn at random each month flows into a stock of orders. */
const M = (dt = 0.1, seed?: number): ScenarioModel => ({
  schemaVersion: '2.0.0',
  meta: { id: 'm', title: '', description: '', timeUnit: 'Months', horizon: 24, dt, engine: 'stock-flow', ...(seed === undefined ? {} : { seed }) },
  factors: [F('d', 'Demand', 0, { formula: 'max(0, normal(50, 10)) + random(0, 5)', unit: 'x' }), F('o', 'Orders', 0, { kind: 'stock', unit: 'x' })],
  links: [L('l1', 'd', 'o', { rate: 100 })],
  loopLabels: {}, scenarios: [], walkthrough: [],
});
const at = (r: ReturnType<typeof runStockFlow>, id: string, t: number, dt = 0.1) => r.values[id][Math.round(t / dt)];

describe('a model with random draws', () => {
  it('replays the identical run', () => {
    expect(runStockFlow(M(0.1, 5)).values).toEqual(runStockFlow(M(0.1, 5)).values);
    expect(runStockFlow(M()).values).toEqual(runStockFlow(M()).values);
  });

  it('runs differently with a new seed', () => {
    expect(runStockFlow(M(0.1, 5)).values.o).not.toEqual(runStockFlow(M(0.1, 6)).values.o);
  });

  it('keeps the same draws at half the dt', () => {
    const a = runStockFlow(M(0.1, 5));
    const b = runStockFlow(M(0.05, 5));
    for (let t = 0; t <= 24; t++) {
      expect(at(b, 'd', t, 0.05)).toBe(at(a, 'd', t));
      expect(at(b, 'o', t, 0.05)).toBeCloseTo(at(a, 'o', t), 6);
    }
    // Held for a whole month.
    expect(at(a, 'd', 3.9)).toBe(at(a, 'd', 3));
    expect(at(a, 'd', 4)).not.toBe(at(a, 'd', 3));
  });

  it('is recognised as one that draws', () => {
    expect(usesRandom(M())).toBe(true);
    const plain = M();
    plain.factors[0].formula = 'random * 2';
    expect(usesRandom(plain)).toBe(false);
  });

  it('keeps its seed through the model file, and drops a seed that is not one', () => {
    const file = JSON.parse(JSON.stringify(M(0.1, 123456)));
    expect(normalizeModel(file)!.meta.seed).toBe(123456);
    // Read as a file is read, through the reviver that drops unsafe keys.
    expect(normalizeModel(parseJson(JSON.stringify(M(0.1, 123456))))!.meta.seed).toBe(123456);
    for (const bad of [-1, 1.5, 2 ** 32, 'x']) expect(normalizeModel({ ...file, meta: { ...file.meta, seed: bad } })!.meta).not.toHaveProperty('seed');
    expect(normalizeModel(JSON.parse(JSON.stringify(M())))!.meta).not.toHaveProperty('seed');
  });
});

describe('variables called random or normal', () => {
  const named = (formula: string): ScenarioModel => ({
    schemaVersion: '2.0.0',
    meta: { id: 'm', title: '', description: '', timeUnit: 'Months', horizon: 12, dt: 0.1, engine: 'stock-flow' },
    factors: [F('r', 'random', 4, { unit: 'x' }), F('n', 'normal', 3, { unit: 'x' }), F('y', 'Result', 0, { formula, unit: 'x' })],
    links: [L('l1', 'r', 'y'), L('l2', 'n', 'y')],
    loopLabels: {}, scenarios: [], walkthrough: [],
  });

  it('still read as the variables', () => {
    for (const formula of ['random * 2 + normal', '[random] * 2 + [normal]']) {
      const r = runStockFlow(named(formula));
      expect(r.values.y.every((v) => v === 11)).toBe(true);
    }
  });
});
