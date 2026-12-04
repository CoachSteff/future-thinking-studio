import { describe, expect, it } from 'vitest';
import { bindFormula, type Clock, evaluate, insertFormulaName, isFormulaError, parseFormula, renameInFormula, resolveConstants, writeLookupPoints } from './formula';
import { detectLoops } from './loops';
import { runStockFlow } from './stockflow';
import type { CausalLink, Factor, ScenarioModel } from './types';

const calc = (text: string, values: Record<string, number> = {}, clock?: Clock) => {
  const p = parseFormula(text);
  if (isFormulaError(p)) throw new Error(`${p.kind} at ${p.at}`);
  const { ast, names } = resolveConstants(p, (name) => name.toLowerCase() in values);
  return evaluate(ast, (i) => values[names[i].toLowerCase()] ?? NaN, clock);
};
/** A clock standing at the start of a step, or inside it when `time` is given. */
const clock = (stepStart: number, dt = 0.1, time = stepStart, horizon = 24): Clock => ({ time, stepStart, dt, horizon });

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

  it('knows pi and e', () => {
    expect(calc('round(pi * 1000)')).toBe(3142);
    expect(calc('round(e * 1000)')).toBe(2718);
    expect(calc('ln(e)')).toBe(1);
    expect(calc('PI / 2')).toBeCloseTo(1.570796, 6);
  });

  it('reads the run’s clock: time, dt and horizon', () => {
    const c = clock(7, 0.25, 7.125, 36);
    expect(calc('time * 2', {}, c)).toBe(14.25);
    expect(calc('horizon / dt', {}, c)).toBe(144);
    expect(calc('horizon - time', {}, c)).toBe(28.875);
    // Without a run the clock stands at 0.
    expect(calc('time + 1')).toBe(1);
  });

  it('has root, log, floor, ceil and mod', () => {
    expect(calc('root(27, 3)')).toBeCloseTo(3, 12);
    expect(calc('root(16, 4)')).toBeCloseTo(2, 12);
    expect(calc('root(-8, 3)')).toBeCloseTo(-2, 12);
    expect(calc('root(-4, 2)')).toBe(0);
    expect(calc('root(5, 0)')).toBe(0);
    expect(calc('log(1000)')).toBeCloseTo(3, 12);
    expect(calc('log(0)')).toBe(0);
    expect(calc('floor(2.7) + floor(-2.1)')).toBe(-1);
    expect(calc('ceil(2.1) + ceil(-2.7)')).toBe(1);
    expect(calc('mod(17, 5)')).toBe(2);
    expect(calc('mod(-1, 12)')).toBe(11);
    expect(calc('mod(5, 0)')).toBe(0);
  });

  it('keeps a value between limits with clamp', () => {
    expect(calc('clamp(120, 0, 100)')).toBe(100);
    expect(calc('clamp(-5, 0, 100)')).toBe(0);
    expect(calc('clamp(42, 0, 100)')).toBe(42);
  });

  it('has and, or and not, which give 1 or 0', () => {
    expect(calc('and(1, 2, -3)')).toBe(1);
    expect(calc('and(1, 0)')).toBe(0);
    expect(calc('or(0, 0)')).toBe(0);
    expect(calc('or(0, 3)')).toBe(1);
    expect(calc('not(0) + not(5)')).toBe(1);
    expect(calc('if(and(Quality > 40, Price < 10), 1, 2)', { quality: 50, price: 8 })).toBe(1);
    expect(calc('if(and(Quality > 40, Price < 10), 1, 2)', { quality: 50, price: 12 })).toBe(2);
  });

  it('picks the nth value with choose, counting from 1, and only computes that one', () => {
    expect(calc('choose(2, 10, 20, 30)')).toBe(20);
    expect(calc('choose(1.6, 10, 20)')).toBe(20);
    expect(calc('choose(4, 10, 20, 30)')).toBe(0);
    expect(calc('choose(0, 10, 20)')).toBe(0);
    expect(parseFormula('choose(1)')).toMatchObject({ kind: 'arguments', name: 'choose' });
  });

  it('has step: height from the step nearest to its moment', () => {
    expect(calc('step(10, 5)', {}, clock(4.9))).toBe(0);
    expect(calc('step(10, 5)', {}, clock(5))).toBe(10);
    // Inside the step from 4.9 to 5.0 it waits for the next step, at every stage.
    expect(calc('step(10, 5)', {}, clock(4.9, 0.1, 5))).toBe(0);
    expect(calc('step(10, 5)', {}, clock(5, 0.1, 5.05))).toBe(10);
    // A moment between two steps switches at the nearest one.
    expect(calc('step(10, 5.04)', {}, clock(5))).toBe(10);
    expect(calc('step(10, 5.06)', {}, clock(5))).toBe(0);
  });

  it('has ramp: a climb of slope per time unit between two moments', () => {
    expect(calc('ramp(2, 3, 8)', {}, clock(2))).toBe(0);
    expect(calc('ramp(2, 3, 8)', {}, clock(5))).toBe(4);
    expect(calc('ramp(2, 3, 8)', {}, clock(10))).toBe(10);
    expect(calc('ramp(2, 3)', {}, clock(10))).toBe(14);
    // It follows the exact time, also inside a step.
    expect(calc('ramp(2, 3, 8)', {}, clock(5, 0.1, 5.05))).toBeCloseTo(4.1, 12);
  });

  it('has pulse: height for a while', () => {
    expect(calc('pulse(4, 5, 2)', {}, clock(4.9))).toBe(0);
    expect(calc('pulse(4, 5, 2)', {}, clock(5))).toBe(4);
    expect(calc('pulse(4, 5, 2)', {}, clock(6.9))).toBe(4);
    expect(calc('pulse(4, 5, 2)', {}, clock(7))).toBe(0);
    // Never narrower than one step.
    expect(calc('pulse(4, 5, 0)', {}, clock(5))).toBe(4);
    expect(calc('pulse(4, 5, 0)', {}, clock(5.1))).toBe(0);
  });

  it('reads a bare word as a variable when there is one, and as a constant only otherwise', () => {
    expect(calc('e * 2', { e: 10 })).toBe(20);
    expect(calc('time + 1', { time: 41 }, clock(3))).toBe(42);
    expect(calc('e * 2')).toBeCloseTo(2 * Math.E, 12);
    // In square brackets a name is always a variable, also when the model has none by that name.
    const p = parseFormula('[pi] + pi');
    expect(!isFormulaError(p) && resolveConstants(p, () => false).names).toEqual(['pi']);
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

  describe('decision functions', () => {
    it('weigh gives the weighted average of (weight, value) pairs; weights need not add up to 1', () => {
      // (0.5*80 + 0.3*60 + 0.2*20) / 1 = 40 + 18 + 4 = 62
      expect(calc('weigh(0.5, 80, 0.3, 60, 0.2, 20)')).toBeCloseTo(62, 12);
      // (3*90 + 1*50) / 4 = 320 / 4 = 80
      expect(calc('weigh(3, Cost, 1, Speed)', { cost: 90, speed: 50 })).toBe(80);
      // A zero weight leaves its criterion out: (2*30 + 0*100) / 2 = 30
      expect(calc('weigh(2, 30, 0, 100)')).toBe(30);
      expect(calc('weigh(1, 42)')).toBe(42);
    });

    it('weigh with weights from variables: a negative weight counts as 0, no weight left gives 0', () => {
      // (0*80 + 1*20) / 1 = 20
      expect(calc('weigh(W, 80, 1, 20)', { w: -2 })).toBe(20);
      expect(calc('weigh(W, 80, V, 20)', { w: 0, v: -1 })).toBe(0);
    });

    it('score rescales to 0–100 between worst and best, clamped, reversed when worst is above best', () => {
      // (30 - 10) / (60 - 10) * 100 = 40
      expect(calc('score(30, 10, 60)')).toBe(40);
      expect(calc('score(5, 10, 60)')).toBe(0);
      expect(calc('score(75, 10, 60)')).toBe(100);
      // Lower is better: a cost of 400 between worst 1000 and best 0 scores (400 - 1000) / (0 - 1000) * 100 = 60
      expect(calc('score(Cost, 1000, 0)', { cost: 400 })).toBe(60);
      expect(calc('score(1200, 1000, 0)')).toBe(0);
      expect(calc('score(-5, 1000, 0)')).toBe(100);
      // Bounds from variables that meet during the run: 0
      expect(calc('score(5, Lo, Hi)', { lo: 3, hi: 3 })).toBe(0);
    });

    it('threshold is 1 at or above the limit, else 0', () => {
      expect(calc('threshold(60, 60)')).toBe(1);
      expect(calc('threshold(60.5, 60)')).toBe(1);
      expect(calc('threshold(59.9, 60)')).toBe(0);
      expect(calc('threshold(-1, -2)')).toBe(1);
    });

    it('drives a policy from weighed criteria with if, and, or', () => {
      // Risk 30 (lower is better): score(30, 100, 0) = 70. Benefit 80: score(80, 0, 100) = 80.
      // weigh(2, 70, 3, 80) = (140 + 240) / 5 = 76, at or above 65, and Budget 1 > 0: invest 25.
      const rule = 'if(and(threshold(weigh(2, score(Risk, 100, 0), 3, score(Benefit, 0, 100)), 65), or(Budget > 0, Urgent)), 25, 0)';
      expect(calc(rule, { risk: 30, benefit: 80, budget: 1, urgent: 0 })).toBe(25);
      // Risk 60 gives 40: (80 + 240) / 5 = 64, below 65.
      expect(calc(rule, { risk: 60, benefit: 80, budget: 1, urgent: 0 })).toBe(0);
      // No budget but urgent: still yes.
      expect(calc(rule, { risk: 30, benefit: 80, budget: 0, urgent: 1 })).toBe(25);
      expect(calc(rule, { risk: 30, benefit: 80, budget: 0, urgent: 0 })).toBe(0);
    });

    it('computes the user guide\'s worked decision rule', () => {
      const readiness = 'weigh(2, score([Cost per user], 200, 50), 3, score(Adoption, 0, 100), 1, score(Incidents, 10, 0))';
      // score 60, 70, 80: (120 + 210 + 80) / 6 = 68.33
      expect(calc(readiness, { 'cost per user': 110, adoption: 70, incidents: 2 })).toBeCloseTo(68.33, 2);
      // Adoption 50: (120 + 150 + 80) / 6 = 58.33
      expect(calc(readiness, { 'cost per user': 110, adoption: 50, incidents: 2 })).toBeCloseTo(58.33, 2);
      const rollout = 'if(and(threshold([Readiness score], 65), or([Budget left] > 0, [Board approval])), 20000, 0)';
      expect(calc(rollout, { 'readiness score': 68.33, 'budget left': 5000, 'board approval': 0 })).toBe(20000);
      expect(calc(rollout, { 'readiness score': 58.33, 'budget left': 5000, 'board approval': 0 })).toBe(0);
      expect(calc(rollout, { 'readiness score': 68.33, 'budget left': 0, 'board approval': 1 })).toBe(20000);
    });

    it('names what is wrong with weights and bounds written as numbers, and where', () => {
      expect(parseFormula('weigh(0.5, 80, 0.3)')).toMatchObject({ kind: 'weighPairs', name: 'weigh', at: 0 });
      expect(parseFormula('weigh(0.5, 80, -0.3, 60)')).toMatchObject({ kind: 'negativeWeight', name: 'weigh', at: 15 });
      expect(parseFormula('weigh(0, 80, 0, 60)')).toMatchObject({ kind: 'zeroWeights', name: 'weigh', at: 0 });
      expect(parseFormula('score(X, 50, 50)')).toMatchObject({ kind: 'sameBounds', name: 'score', at: 9 });
      expect(parseFormula('score(X, -5, -5)')).toMatchObject({ kind: 'sameBounds' });
      expect(parseFormula('weigh()')).toMatchObject({ kind: 'arguments', name: 'weigh' });
      expect(parseFormula('score(1, 2)')).toMatchObject({ kind: 'arguments', name: 'score' });
      expect(parseFormula('threshold(1)')).toMatchObject({ kind: 'arguments', name: 'threshold' });
      // Weights or bounds from variables are checked during the run instead.
      expect(isFormulaError(parseFormula('weigh(W, 80, 0, 60)'))).toBe(false);
      expect(isFormulaError(parseFormula('score(X, Lo, 50)'))).toBe(false);
    });
  });

  describe('lookup (table function)', () => {
    const table = 'lookup(X; 0,0; 50,40; 100,100)';
    it('interpolates in a straight line between the points', () => {
      // Between (0,0) and (50,40): 25 is halfway, 20.
      expect(calc(table, { x: 25 })).toBe(20);
      // Between (50,40) and (100,100): 75 is halfway, 40 + 60/2 = 70.
      expect(calc(table, { x: 75 })).toBe(70);
      // 10 is a fifth of the way to 50: 8.
      expect(calc(table, { x: 10 })).toBeCloseTo(8, 12);
    });

    it('gives the point itself exactly on a point', () => {
      expect(calc(table, { x: 0 })).toBe(0);
      expect(calc(table, { x: 50 })).toBe(40);
      expect(calc(table, { x: 100 })).toBe(100);
    });

    it('stays flat below the first point and above the last', () => {
      expect(calc(table, { x: -20 })).toBe(0);
      expect(calc(table, { x: 130 })).toBe(100);
      expect(calc('lookup(X, 10, 5, 20, -5)', { x: 0 })).toBe(5);
      expect(calc('lookup(X, 10, 5, 20, -5)', { x: 99 })).toBe(-5);
    });

    it('reads a comma or a semicolon anywhere, and negative and decimal points', () => {
      expect(calc('lookup(X, 0, 0, 50, 40, 100, 100)', { x: 25 })).toBe(20);
      expect(calc('lookup(X; -1,2.5; 1,0.5)', { x: 0 })).toBeCloseTo(1.5, 12);
      expect(calc('lookup(time; 0,10; 10,20)', {}, clock(5))).toBe(15);
    });

    it('lists where its points stand, so the editor can rewrite them', () => {
      const p = parseFormula(`2 * ${table}`);
      if (isFormulaError(p)) throw new Error(p.kind);
      expect(p.lookups).toEqual([{ from: 14, to: 33, points: [[0, 0], [50, 40], [100, 100]] }]);
      expect(`2 * ${table}`.slice(14, 33)).toBe('0,0; 50,40; 100,100');
      expect(writeLookupPoints(`2 * ${table} + 1`, p.lookups[0], [[0, 10], [60.123, 40], [100, 100]])).toBe(
        '2 * lookup(X; 0,10; 60.12,40; 100,100) + 1',
      );
    });

    it('names what is wrong with the points', () => {
      expect(parseFormula('lookup(X; 0,0; 50)')).toMatchObject({ kind: 'lookupPairs', name: 'lookup', at: 0 });
      expect(parseFormula('lookup(X; 0,0)')).toMatchObject({ kind: 'lookupTooFew', name: 'lookup' });
      expect(parseFormula('lookup(X)')).toMatchObject({ kind: 'lookupTooFew', name: 'lookup' });
      // The second point's x is not above the first: points rise strictly in x. `at` points at it.
      expect(parseFormula('lookup(X; 0,0; 0,40)')).toMatchObject({ kind: 'lookupOrder', name: 'lookup', at: 15 });
      expect(parseFormula('lookup(X; 0,0; 50,40; 30,100)')).toMatchObject({ kind: 'lookupOrder', at: 22 });
      expect(parseFormula('lookup(X; 0,0; Y,40)')).toMatchObject({ kind: 'lookupNumbers', name: 'lookup', at: 15 });
      expect(parseFormula('lookup()')).toMatchObject({ kind: 'arguments', name: 'lookup' });
    });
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

  it('lets a variable named like a constant win, with or without brackets, so older models keep their results', () => {
    const m = M([F('t', 'time', 5, { role: 'external' }), F('x', 'X', 0, { formula: 'time * 2 + [e]' }), F('e', 'e', 1, { role: 'external' })], [L('t', 'x'), L('e', 'x')], 10);
    expect(bindFormula(m, 'x')).toMatchObject({ sources: ['t', 'e'], builtins: [] });
    expect(at(runStockFlow(m), 'x', 6)).toBeCloseTo(11, 9);
    // Without such variables the same words are the clock and e; a bracketed name stays a variable.
    const bare = M([F('x', 'X', 0, { formula: 'time * 2 + e' })], [], 10);
    expect(bindFormula(bare, 'x')).toMatchObject({ sources: [], builtins: ['time', 'e'] });
    expect(at(runStockFlow(bare), 'x', 6)).toBeCloseTo(12 + Math.E, 9);
    expect(bindFormula(M([F('x', 'X', 0, { formula: '[e] * 2' })], [], 10), 'x')).toMatchObject({ kind: 'unknownName', name: 'e' });
    // An unlinked variable by that name still asks for its arrow, as before.
    expect(bindFormula(M([F('e', 'e', 1), F('x', 'X', 0, { formula: 'e * 2' })], [], 10), 'x')).toMatchObject({ kind: 'notLinked', name: 'e' });
  });

  it('runs the test inputs the same at the default dt and at half of it', () => {
    const run = (dt: number, formula: string) => {
      const m = M([F('a', 'Input', 0, { formula }), F('s', 'Total', 0, { kind: 'stock', unit: 'units' })], [L('a', 's', { rate: 100 })], 24);
      const r = runStockFlow({ ...m, meta: { ...m.meta, dt } });
      return (t: number) => r.values.s[Math.round(t / dt)];
    };
    // By hand, over 24 time units: step 10 * (24 - 5) = 190; ramp 2 * 5² / 2 + 10 * 16 = 185; pulse 4 * 3 = 12.
    const cases: [string, number][] = [
      ['step(10, 5)', 190],
      ['ramp(2, 3, 8)', 185],
      ['pulse(4, 12, 3)', 12],
      ['step(10, 5) + ramp(2, 3, 8) + pulse(4, 12, 3)', 387],
      ['time', 288],
    ];
    for (const [formula, total] of cases) {
      const full = run(0.1, formula);
      const half = run(0.05, formula);
      expect(full(24)).toBeCloseTo(total, 6);
      expect(half(24)).toBeCloseTo(total, 6);
      for (let t = 1; t <= 24; t++) expect(Math.abs(full(t) - half(t))).toBeLessThanOrEqual(0.01 * Math.max(Math.abs(half(t)), 1e-9));
    }
  });

  it('ignores a formula that does not hold up, and falls back to the arrows', () => {
    const m = M([F('p', 'Push', 70, { role: 'external' }), F('x', 'X', 50, { formula: 'Push +' })], [L('p', 'x')], 10);
    expect(at(runStockFlow(m), 'x', 0)).toBeCloseTo(50, 6);
  });

  it('starts a loop of formulas where every formula equals its outcome on its causes, not from the stored starts (B-074)', () => {
    // A = 0.5 C + E, B = A + 5, C = 0.8 B, with E = 10: the only consistent state is A 20, B 25, C 20.
    const m = M(
      [
        F('e', 'E', 10, { role: 'external' }),
        F('a', 'A', 70, { formula: '[C] * 0.5 + E' }),
        F('b', 'B', 10, { formula: 'A + 5' }),
        F('c', 'C', 90, { formula: 'B * 0.8' }),
      ],
      [L('e', 'a'), L('c', 'a'), L('a', 'b'), L('b', 'c')],
      12,
    );
    const r = runStockFlow(m);
    const v = (id: string) => at(r, id, 0);
    expect(v('a')).toBeCloseTo(0.5 * v('c') + 10, 9);
    expect(v('b')).toBeCloseTo(v('a') + 5, 9);
    expect(v('c')).toBeCloseTo(0.8 * v('b'), 9);
    expect([v('a'), v('b'), v('c')].map((x) => Number(x.toFixed(6)))).toEqual([20, 25, 20]);
    // Nothing pushes it, so it stays there.
    for (const id of ['a', 'b', 'c']) expect(at(r, id, 12)).toBeCloseTo(v(id), 9);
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
