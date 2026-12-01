import { describe, expect, it } from 'vitest';
import { bindFormula, evaluate, insertFormulaName, isFormulaError, parseFormula, renameInFormula } from './formula';
import { detectLoops } from './loops';
import { runStockFlow } from './stockflow';
import type { CausalLink, Factor, ScenarioModel } from './types';

const calc = (text: string, values: Record<string, number> = {}) => {
  const p = parseFormula(text);
  if (isFormulaError(p)) throw new Error(`${p.kind} at ${p.at}`);
  return evaluate(p.ast, (i) => values[p.names[i].toLowerCase()] ?? NaN);
};

describe('formulas', () => {
  it('computes arithmetic with the usual precedence', () => {
    expect(calc('1 + 2 * 3')).toBe(7);
    expect(calc('(1 + 2) * 3')).toBe(9);
    expect(calc('2 ^ 3 ^ 2')).toBe(512);
    expect(calc('-2 ^ 2')).toBe(-4);
    expect(calc('10 / 4 - .5')).toBe(2);
    expect(calc('1.5e2')).toBe(150);
  });

  it('reads names with and without brackets, ignoring case', () => {
    expect(calc('[Active clients] * churn', { 'active clients': 200, churn: 0.05 })).toBe(10);
    const p = parseFormula('Klanten + [klanten] + KLANTEN');
    expect(!isFormulaError(p) && p.names).toEqual(['Klanten']);
  });

  it('has min, max, if and comparisons, with a comma or a semicolon between arguments', () => {
    expect(calc('max(0, 80 - 100)')).toBe(0);
    expect(calc('min(3; 1; 2)')).toBe(1);
    expect(calc('if(Quality < 40, 0.2, 0.05)', { quality: 30 })).toBe(0.2);
    expect(calc('if(Quality < 40, 0.2, 0.05)', { quality: 50 })).toBe(0.05);
    expect(calc('abs(-3) + round(2.6) + sqrt(9) + ln(1) + exp(0)')).toBe(10);
  });

  it('never returns NaN or infinity: an impossible result is 0', () => {
    expect(calc('1 / 0')).toBe(0);
    expect(calc('sqrt(-4)')).toBe(0);
    expect(calc('ln(0)')).toBe(0);
  });

  it('says what is wrong and where', () => {
    expect(parseFormula('')).toMatchObject({ kind: 'empty' });
    expect(parseFormula('2 +')).toMatchObject({ kind: 'syntax', at: 3 });
    expect(parseFormula('(2')).toMatchObject({ kind: 'syntax' });
    expect(parseFormula('foo(2)')).toMatchObject({ kind: 'unknownFunction', name: 'foo', at: 0 });
    expect(parseFormula('abs(1, 2)')).toMatchObject({ kind: 'arguments', name: 'abs' });
    expect(parseFormula('[Klanten')).toMatchObject({ kind: 'syntax' });
  });

  it('renames a variable everywhere a formula uses it, adding brackets where the new name needs them', () => {
    const to = (from: string, next: string) => (name: string) => (name.toLowerCase() === from.toLowerCase() ? next : null);
    expect(renameInFormula('Klanten * 0.2 + [klanten]', to('Klanten', 'Actieve klanten'))).toBe('[Actieve klanten] * 0.2 + [Actieve klanten]');
    expect(renameInFormula('max(0, [Team workload] - 50)', to('Team workload', 'Werkdruk'))).toBe('max(0, Werkdruk - 50)');
    expect(renameInFormula('Other + 1', to('Klanten', 'X'))).toBe('Other + 1');
    expect(renameInFormula('broken +', to('broken', 'X'))).toBe('broken +');
  });

  it('cannot run code: text that is not arithmetic is refused', () => {
    expect(isFormulaError(parseFormula('alert(1)'))).toBe(true);
    expect(isFormulaError(parseFormula('constructor.constructor("x")()'))).toBe(true);
    expect(isFormulaError(parseFormula('a; b'))).toBe(true);
  });
});

const F = (id: string, label: string, initial: number, extra: Partial<Factor> = {}): Factor => ({
  id, label, role: 'dynamic', tint: 'none', initial, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true, ...extra,
});
let n = 0;
const L = (source: string, target: string, extra: Partial<CausalLink> = {}): CausalLink => ({
  id: `l${n++}`, source, target, polarity: 1, strength: 'normal', delay: 'instant', curvature: 0.3, ...extra,
});
const M = (factors: Factor[], links: CausalLink[], horizon = 60): ScenarioModel => ({
  schemaVersion: '2.0.0', meta: { id: 'm', title: '', description: '', timeUnit: 'Months', horizon, dt: 0.1, engine: 'stock-flow' },
  factors, links, loopLabels: {}, scenarios: [], walkthrough: [],
});
const at = (r: ReturnType<typeof runStockFlow>, id: string, t: number) => r.values[id][Math.round(t / 0.1)];

describe('formulas in a model', () => {
  it('only uses variables that have an arrow into the formula’s variable', () => {
    const m = M([F('a', 'Klanten', 10, { kind: 'stock' }), F('b', 'Verloop', 0, { formula: '[Klanten] * Graad' }), F('c', 'Graad', 0.1)], [L('a', 'b')]);
    expect(bindFormula(m, 'b')).toMatchObject({ kind: 'notLinked', name: 'Graad' });
    expect(bindFormula({ ...m, factors: m.factors.map((f) => (f.id === 'b' ? { ...f, formula: 'Kalnten' } : f)) }, 'b')).toMatchObject({
      kind: 'unknownName',
      name: 'Kalnten',
    });
    expect(bindFormula({ ...m, links: [...m.links, L('c', 'b')] }, 'b')).toMatchObject({ sources: ['a', 'c'] });
  });

  it('models churn as clients times a churn rate: a stock that drains in proportion to itself', () => {
    const m = M(
      [F('k', 'Klanten', 100, { kind: 'stock' }), F('v', 'Verloop', 0, { formula: '[Klanten] * Graad' }), F('g', 'Graad', 0.05, { role: 'external' })],
      [L('k', 'v'), L('g', 'v'), L('v', 'k', { polarity: -1, rate: 100 })],
      24,
    );
    const r = runStockFlow(m);
    // Exponential decay at 5 % a month.
    expect(at(r, 'k', 24)).toBeCloseTo(100 * Math.exp(-0.05 * 24), 1);
    // The formula's outcome is the auxiliary's starting value, whatever its own start field says.
    expect(at(r, 'v', 0)).toBeCloseTo(5, 6);
  });

  it('gives limits to growth its S-curve when the brake only bites above the capacity', () => {
    const m = M(
      [
        F('k', 'Klanten', 10, { kind: 'stock' }),
        F('w', 'Mond-tot-mond', 0, { formula: '[Klanten] * 0.2' }),
        F('cap', 'Capaciteit', 100, { role: 'external' }),
        F('d', 'Drukte', 0, { formula: 'max(0, Klanten - Capaciteit * 0.5)' }),
        F('c', 'Verloop', 0, { formula: 'Drukte * 0.4' }),
      ],
      [L('k', 'w'), L('w', 'k', { rate: 100 }), L('k', 'd'), L('cap', 'd'), L('d', 'c'), L('c', 'k', { polarity: -1, rate: 100 })],
      60,
    );
    const r = runStockFlow(m);
    const k = (t: number) => at(r, 'k', t);
    // Slow, then fast, then levelling off: the steepest stretch lies in the middle.
    const rise = (t: number) => k(t + 5) - k(t);
    expect(rise(10)).toBeGreaterThan(rise(0));
    expect(rise(10)).toBeGreaterThan(rise(40));
    expect(k(60)).toBeGreaterThan(90);
    expect(k(60) - k(50)).toBeLessThan(1);
    // Growth leads first; once the brake bites, it takes over.
    const loops = detectLoops(m);
    const growth = loops.find((l) => l.type === 'R')!.key;
    const brake = loops.find((l) => l.type === 'B')!.key;
    const d = runStockFlow(m, { loops }).dominantLoopByStep;
    expect(d[Math.round(3 / 0.1)]).toBe(growth);
    expect(d[Math.round(30 / 0.1)]).toBe(brake);
  });

  it('ignores a formula that does not hold up, and falls back to the arrows', () => {
    const m = M([F('p', 'Push', 70, { role: 'external' }), F('x', 'X', 50, { formula: 'Push +' })], [L('p', 'x')], 10);
    expect(at(runStockFlow(m), 'x', 0)).toBeCloseTo(50, 6);
  });
});

describe('inserting a name', () => {
  it('always writes the name in square brackets, one-word names included', () => {
    expect(insertFormulaName('', 0, 0, 'Price')).toEqual({ text: '[Price]', cursor: 7 });
    expect(insertFormulaName('', 0, 0, 'Active clients')).toEqual({ text: '[Active clients]', cursor: 16 });
  });

  it('inserts at the cursor and puts the cursor right after the bracket', () => {
    const r = insertFormulaName('2 *  + 1', 4, 4, 'Price');
    expect(r).toEqual({ text: '2 * [Price] + 1', cursor: 11 });
    expect(r.text[r.cursor - 1]).toBe(']');
  });

  it('replaces a selection', () => {
    expect(insertFormulaName('2 * Cost + 1', 4, 8, 'Price')).toEqual({ text: '2 * [Price] + 1', cursor: 11 });
  });

  it('reads [Price] exactly like Price', () => {
    expect(calc('[Price] * 2', { price: 21 })).toBe(calc('Price * 2', { price: 21 }));
    expect(calc('[Price] * 2', { price: 21 })).toBe(42);
  });
});
