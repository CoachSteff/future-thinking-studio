import { describe, expect, it } from 'vitest';
import { dominanceSegments } from './dominance';
import { detectLoops } from './loops';
import { inflection, monotone, overshoot, plateau, turningPoints } from './features';
import { accumulators, DELAY_TIME, dominantLoop, dominantLoops, kindOf, runStockFlow } from './stockflow';
import type { CausalLink, DetectedLoop, Factor, ScenarioModel } from './types';

const F = (id: string, initial: number, extra: Partial<Factor> = {}): Factor => ({
  id, label: id, role: 'dynamic', tint: 'none', initial, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true, ...extra,
});
let n = 0;
const L = (source: string, target: string, extra: Partial<CausalLink> = {}): CausalLink => ({
  id: `l${n++}`, source, target, polarity: 1, strength: 'normal', delay: 'instant', curvature: 0.3, ...extra,
});
const M = (factors: Factor[], links: CausalLink[], horizon = 24): ScenarioModel => ({
  schemaVersion: '2.0.0', meta: { id: 'm', title: '', description: '', timeUnit: 'Months', horizon, dt: 0.1, engine: 'stock-flow' },
  factors, links, loopLabels: {}, scenarios: [], walkthrough: [],
});
const at = (r: ReturnType<typeof runStockFlow>, id: string, t: number) => r.values[id][Math.round(t / 0.1)];

// The pub from the workshop, with units, so it runs on the exact rule: customers accumulate, the rest follow.
const U = { unit: 'x' } as const;
const pubFactors = () => [F('omzet', 45, U), F('promotie', 70, U), F('klanten', 65, { kind: 'stock', ...U }), F('consumptie', 55, U)];
const pubLinks = () => [
  L('omzet', 'promotie', { delay: 'short' }), L('promotie', 'klanten', { delay: 'short' }), L('klanten', 'consumptie'), L('consumptie', 'omzet'),
];

describe('plain variables: levels that fill and drain', () => {
  // Without a unit or formula a variable is an index from 0 to 100, and every arrow reads its cause against the middle.
  const loop = (polarity: 1 | -1, extra: Partial<CausalLink> = {}) =>
    M([F('a', 50), F('b', 50), F('c', 50)], [L('a', 'b'), L('b', 'c', { polarity, ...extra }), L('c', 'a')], 36);
  const pulse = [{ time: 1, factorId: 'a', delta: 15 }];

  it('rests when everything sits at the middle', () => {
    const r = runStockFlow(loop(1));
    for (const id of ['a', 'b', 'c']) expect(r.values[id].every((v) => Math.abs(v - 50) < 1e-9)).toBe(true);
  });

  it('lets a reinforcing loop fill up after a push, faster and faster, and stop at 100', () => {
    const r = runStockFlow(loop(1), { nudges: pulse });
    const a = (t: number) => at(r, 'a', t);
    expect(a(36)).toBeGreaterThan(99.9);
    expect(Math.max(...r.values.a)).toBeLessThanOrEqual(100);
    // B-063: one level of the loop accumulates and the others follow at once, so it grows faster and faster
    // until it reaches 100 (by month 4), instead of the old lagging S-curve. Growth is measured before the limit.
    expect(a(3) - a(2)).toBeGreaterThan(a(2) - a(1));
    expect(a(36) - a(30)).toBeLessThan(a(3) - a(2));
  });

  it('runs past 100 and below 0 without limits, and leaves the model as it was', () => {
    const r = runStockFlow(loop(1), { nudges: pulse, noLimits: true });
    expect(Math.max(...r.values.a)).toBeGreaterThan(150);
    const drain = runStockFlow(loop(1), { nudges: [{ time: 1, factorId: 'a', delta: -15 }], noLimits: true });
    expect(Math.min(...drain.values.a)).toBeLessThan(-50);
    expect(Math.max(...runStockFlow(loop(1), { nudges: pulse }).values.a)).toBeLessThanOrEqual(100);
    const stock = M([F('s', 90, { kind: 'stock' }), F('in', 80, U)], [L('in', 's')]);
    expect(at(runStockFlow(stock, { noLimits: true }), 's', 24)).toBeGreaterThan(100);
  });

  it('lets a balancing loop pull a push back to the middle without overshoot, and swing only when it holds a delay', () => {
    const swing = (r: ReturnType<typeof runStockFlow>) => Math.max(...r.values.a.slice(100).map((v) => Math.abs(v - 50)));
    const fast = runStockFlow(loop(-1), { nudges: pulse });
    expect(Math.abs(at(fast, 'a', 36) - 50)).toBeLessThan(1);
    // B-063: without a // it no longer overshoots (it used to dip a little below 50); it returns monotonically.
    expect(Math.min(...fast.values.a)).toBeGreaterThanOrEqual(50 - 1e-6);
    expect(monotone(fast.values.a.slice(10), 'down')).toBe(true);
    const slow = runStockFlow(loop(-1, { delay: 'long' }), { nudges: pulse });
    expect(Math.min(...slow.values.a)).toBeLessThan(48); // with a // it swings past the middle
    expect(swing(slow)).toBeGreaterThan(2 * swing(fast));
  });

  it('lets a setting above or below the middle push its effects from the start', () => {
    const m = (lever: number) => M([F('prijs', lever, { role: 'lever' }), F('vraag', 50), F('omzet', 50)], [L('prijs', 'vraag', { polarity: -1 }), L('vraag', 'omzet')]);
    expect(at(runStockFlow(m(50)), 'omzet', 24)).toBeCloseTo(50, 6);
    const high = runStockFlow(m(70));
    expect(at(high, 'vraag', 24)).toBeCloseTo(50 - 1.3 * 20, 0);
    expect(at(high, 'omzet', 24)).toBeLessThan(at(high, 'vraag', 24));
    const low = runStockFlow(m(30));
    expect(at(low, 'vraag', 24)).toBeCloseTo(50 + 1.3 * 20, 0);
    // A strategy does the same.
    expect(at(runStockFlow(m(50), { overrides: { prijs: { initial: 70 } } }), 'vraag', 24)).toBeCloseTo(at(high, 'vraag', 24), 6);
  });

  it('stops an index stock at 100, unless it may grow above', () => {
    const plainPub = (max?: null) => [F('omzet', 50), F('promotie', 50), F('klanten', 50, { kind: 'stock', ...(max === null ? { max } : {}) }), F('consumptie', 50)];
    // At rest nothing pours in; a push sets the reinforcing loop going.
    expect(at(runStockFlow(M(plainPub(), pubLinks(), 60)), 'klanten', 60)).toBeCloseTo(50, 9);
    const push = { nudges: [{ time: 1, factorId: 'klanten', delta: 10 }] };
    const capped = runStockFlow(M(plainPub(), pubLinks(), 60), push);
    expect(Math.max(...capped.values.klanten)).toBeLessThanOrEqual(100);
    expect(at(capped, 'klanten', 60)).toBeCloseTo(100, 3);
    const free = runStockFlow(M(plainPub(null), pubLinks(), 60), push);
    expect(at(free, 'klanten', 60)).toBeGreaterThan(200);
  });
});

describe('the stock-flow engine, with units', () => {
  it('lets a reinforcing loop without a brake keep growing, faster and faster', () => {
    const r = runStockFlow(M(pubFactors(), pubLinks(), 36));
    const omzet = (t: number) => at(r, 'omzet', t);
    expect(omzet(36)).toBeGreaterThan(5 * omzet(0));
    // No plateau: the last year adds more than the first.
    expect(omzet(36) - omzet(24)).toBeGreaterThan(omzet(12) - omzet(0));
  });

  it('stops growth only at a limit the model sets', () => {
    const r = runStockFlow(M([...pubFactors().map((f) => (f.id === 'klanten' ? { ...f, max: 120 } : f))], pubLinks(), 36));
    expect(Math.max(...r.values.klanten)).toBeLessThanOrEqual(120);
    expect(at(r, 'klanten', 36)).toBeCloseTo(120, 5);
  });

  it('levels off only through a balancing loop drawn in the model', () => {
    const factors = [...pubFactors(), F('capaciteit', 100, { role: 'external', ...U }), F('drukte', 0, { kind: 'auxiliary', min: null, ...U })];
    const links = [
      ...pubLinks(),
      L('klanten', 'drukte'),
      L('capaciteit', 'drukte', { polarity: -1 }),
      L('drukte', 'klanten', { polarity: -1, strength: 'strong' }),
    ];
    const free = runStockFlow(M(pubFactors(), pubLinks(), 60));
    const braked = runStockFlow(M(factors, links, 60));
    expect(at(free, 'klanten', 60)).toBeGreaterThan(1000);
    expect(at(braked, 'klanten', 60)).toBeLessThan(140);
    expect(at(braked, 'klanten', 60) - at(braked, 'klanten', 48)).toBeLessThan(3);
  });

  it('lets a goal-seeking loop reach its goal, without overshoot when there is no delay', () => {
    const factors = [
      F('doel', 80, { role: 'lever', ...U }),
      F('kloof', 50, { kind: 'auxiliary', ...U }),
      F('actie', 50, { kind: 'auxiliary', ...U }),
      F('toestand', 30, { kind: 'stock', ...U }),
    ];
    const links = [L('doel', 'kloof'), L('toestand', 'kloof', { polarity: -1 }), L('kloof', 'actie'), L('actie', 'toestand')];
    const r = runStockFlow(M(factors, links, 60));
    expect(at(r, 'toestand', 60)).toBeCloseTo(80, 0);
    expect(Math.max(...r.values.toestand)).toBeLessThanOrEqual(80.01);
  });

  it('overshoots and comes back when the action works with a delay', () => {
    const factors = [
      F('doel', 80, { role: 'lever', ...U }),
      F('kloof', 50, { kind: 'auxiliary', min: null, ...U }),
      F('actie', 50, { kind: 'auxiliary', min: null, ...U }),
      F('toestand', 30, { kind: 'stock', ...U }),
    ];
    const links = [
      L('doel', 'kloof'), L('toestand', 'kloof', { polarity: -1 }), L('kloof', 'actie'), L('actie', 'toestand', { delay: 'long', strength: 'strong' }),
    ];
    const r = runStockFlow(M(factors, links, 120));
    expect(Math.max(...r.values.toestand)).toBeGreaterThan(85);
    expect(at(r, 'toestand', 120)).toBeCloseTo(80, -1);
  });

  it('keeps a stock at 0 by default, and lets it go below 0 when the model allows it', () => {
    const drain = (min?: null) =>
      runStockFlow(M([F('uitgaven', 50, { role: 'external', ...U }), F('kas', 100, min === null ? { kind: 'stock', min: null } : { kind: 'stock' })], [L('uitgaven', 'kas', { polarity: -1 })]));
    expect(Math.min(...drain().values.kas)).toBe(0);
    expect(at(drain(null), 'kas', 24)).toBeCloseTo(100 - 0.1 * 50 * 24, 6);
  });

  it('treats variables with a unit as auxiliaries unless marked as a stock, so a loop without a stock does not grow', () => {
    const plain = pubFactors().map(({ kind, ...f }) => f);
    const r = runStockFlow(M(plain, pubLinks(), 36));
    expect(at(r, 'klanten', 36)).toBeCloseTo(65, 6);
    expect(r.values.omzet.every(Number.isFinite)).toBe(true);
  });

  it('gives a loop of auxiliaries a delay where it closes, and keeps a runaway one finite', () => {
    const plain = pubFactors().map(({ kind, ...f }) => f);
    const instant = pubLinks().map((l) => ({ ...l, delay: 'instant' as const }));
    const pushed = (strength: CausalLink['strength']) =>
      runStockFlow(M(plain, instant.map((l) => ({ ...l, strength })), 24), { nudges: [{ time: 1, factorId: 'klanten', delta: 5 }] });
    // A pulse shifts an auxiliary's level for good. Gentle: the loop adds a little to that shift and settles.
    expect(at(pushed('gentle'), 'klanten', 24)).toBeCloseTo(65 + 5 / (1 - 0.5 ** 4), 1);
    // Normal: the shift goes round at full size and adds up, so the loop grows at a steady pace.
    const normal = pushed('normal');
    const pace = (t: number) => at(normal, 'klanten', t) - at(normal, 'klanten', t - 6);
    expect(pace(24)).toBeCloseTo(pace(18), 0);
    expect(pace(24)).toBeGreaterThan(20);
    // Strong: it runs away, up to the cap, without breaking the numbers.
    const strong = pushed('strong');
    expect(strong.values.omzet.every(Number.isFinite)).toBe(true);
    expect(at(strong, 'omzet', 24)).toBeGreaterThan(1e6);
  });

  it('survives a loop of auxiliaries without a stock', () => {
    const factors = [F('a', 50, { kind: 'auxiliary', ...U }), F('b', 50, { kind: 'auxiliary', ...U }), F('push', 60, { role: 'external' })];
    const links = [L('a', 'b'), L('b', 'a', { strength: 'gentle' }), L('push', 'a')];
    const r = runStockFlow(M(factors, links));
    expect(r.values.a.every(Number.isFinite)).toBe(true);
    expect(r.values.b.every(Number.isFinite)).toBe(true);
  });

  it('lets a strategy move the auxiliaries a policy variable feeds, from the start', () => {
    const m = M([F('prijs', 50, { role: 'lever', ...U }), F('vraag', 50, U)], [L('prijs', 'vraag', { polarity: -1 })]);
    expect(at(runStockFlow(m), 'vraag', 0)).toBeCloseTo(50, 6);
    const r = runStockFlow(m, { overrides: { prijs: { initial: 70 } } });
    expect(at(r, 'vraag', 0)).toBeCloseTo(30, 6);
  });

  it('uses the exact rate and delay set behind ƒx in place of the simple choices', () => {
    const run = (extra: Partial<CausalLink>) =>
      runStockFlow(M([F('instroom', 10, { role: 'external', ...U }), F('voorraad', 0, { kind: 'stock' })], [L('instroom', 'voorraad', extra)], 10));
    expect(at(run({}), 'voorraad', 10)).toBeCloseTo(10, 6); // normal: 10 % of 10 per month, 10 months
    expect(at(run({ rate: 50 }), 'voorraad', 10)).toBeCloseTo(50, 6);
    expect(at(run({ delay: 'long', delayTime: 0 }), 'voorraad', 10)).toBeCloseTo(10, 6);
  });
});

describe('a stock fed by an index rests at the middle', () => {
  // Without a unit a cause is an index: what it pours into a stock counts from 50, so 50 pours nothing.
  const fed = (cause: number, extra: Partial<Factor> = {}, link: Partial<CausalLink> = {}) =>
    runStockFlow(M([F('cause', cause, { role: 'external', ...extra }), F('s', 50, { kind: 'stock', max: null })], [L('cause', 's', { id: 'in', ...link })], 10));
  const flow = (cause: number) => fed(cause).linkSignals.in[0];

  it('stays flat when its causes sit at 50, also through a delayed arrow', () => {
    for (const r of [fed(50), fed(50, {}, { delay: 'long' })]) {
      expect(r.values.s.every((v) => Math.abs(v - 50) < 1e-9)).toBe(true);
      expect(r.linkSignals.in.every((v) => Math.abs(v) < 1e-9)).toBe(true);
    }
    // A diagram at its start values, with a stock in a loop, stays where it is.
    const m = M(
      [F('a', 50), F('b', 50), F('s', 50, { kind: 'stock' })],
      [L('s', 'a'), L('a', 'b'), L('b', 's'), L('a', 's', { polarity: -1, delay: 'short' })],
      36,
    );
    const r = runStockFlow(m);
    for (const id of ['a', 'b', 's']) expect(r.values[id].every((v) => Math.abs(v - 50) < 1e-9)).toBe(true);
  });

  it('fills above 50 and drains below, in proportion to the distance from 50', () => {
    expect(flow(60)).toBeCloseTo(1, 9); // normal: 10 % of 10 points
    expect(flow(70)).toBeCloseTo(2 * flow(60), 9);
    expect(flow(40)).toBeCloseTo(-flow(60), 9);
    expect(at(fed(70), 's', 10)).toBeCloseTo(50 + 2 * 10, 6);
    expect(at(fed(40), 's', 10)).toBeCloseTo(50 - 10, 6);
  });

  it('reads an index without a ceiling from its own start, which it has instead of a middle (B-079)', () => {
    const open = (start: number, delta: number, link: Partial<CausalLink> = {}) =>
      runStockFlow(M([F('cause', start, { role: 'external', max: null }), F('s', 50, { kind: 'stock' })], [L('cause', 's', { id: 'in', ...link })], 10), {
        nudges: delta ? [{ time: 0, factorId: 'cause', delta }] : [],
      });
    // At its start it pours nothing, even far above 50 and through a delayed arrow.
    for (const r of [open(120, 0), open(120, 0, { delay: 'long' })]) expect(r.values.s.every((v) => Math.abs(v - 50) < 1e-9)).toBe(true);
    // Above its start it fills, below it drains: 10 % of 10 points per time unit.
    expect(at(open(120, 10), 's', 10)).toBeCloseTo(50 + 10, 6);
    expect(at(open(120, -10), 's', 10)).toBeCloseTo(50 - 10, 6);
  });

  it('never drains a stock that a limit arrow leaves: a used-up resource does not refill (B-077)', () => {
    const used = (cause: number, extra: Partial<CausalLink> = {}) =>
      runStockFlow(
        M(
          [F('cause', cause, { role: 'external' }), F('s', 50, { kind: 'stock' }), F('act', 50)],
          [L('cause', 's', { id: 'in', ...extra }), L('s', 'act', { polarity: -1, limit: true })],
          10,
        ),
      );
    expect(at(used(50), 's', 10)).toBeCloseTo(50, 9);
    expect(at(used(70), 's', 10)).toBeCloseTo(50 + 2 * 10, 6);
    expect(at(used(40), 's', 10)).toBeCloseTo(50, 9);
    expect(used(40).linkSignals.in.every((v) => v === 0)).toBe(true);
    // A drawn regrowth arrow still drains it while regrowth sits above the middle.
    expect(at(used(60, { polarity: -1 }), 's', 10)).toBeCloseTo(50 - 10, 6);
    expect(at(used(40, { polarity: -1 }), 's', 10)).toBeCloseTo(50, 9);
  });

  it('keeps the absolute rule for a cause with a unit: 10 clients a month add 10', () => {
    const r = runStockFlow(
      M([F('new', 10, { role: 'external', unit: 'clients/month' }), F('clients', 0, { kind: 'stock', unit: 'clients' })], [L('new', 'clients', { rate: 100 })], 10),
    );
    expect(at(r, 'clients', 1)).toBeCloseTo(10, 6);
    expect(at(r, 'clients', 10)).toBeCloseTo(100, 6);
    // And the simple choice, normal, is 10 % of it.
    expect(at(fed(10, { unit: 'clients/month' }), 's', 10)).toBeCloseTo(50 + 10, 6);
  });

  it('seeks its goal and stays there, instead of running to 100', () => {
    const run = (goal: number, actual: number) =>
      runStockFlow(
        M(
          [F('goal', goal, { role: 'lever' }), F('gap', 50), F('action', 50), F('actual', actual, { kind: 'stock' })],
          [L('goal', 'gap'), L('actual', 'gap', { polarity: -1 }), L('gap', 'action'), L('action', 'actual')],
          60,
        ),
      );
    for (const [goal, actual] of [[80, 20], [30, 70]]) {
      const s = run(goal, actual).values.actual;
      expect(Math.abs(s[s.length - 1] - goal)).toBeLessThan(0.05 * goal);
      // From month 36 on it stays within 5 % of the goal.
      expect(s.slice(360).every((v) => Math.abs(v - goal) < 0.05 * goal)).toBe(true);
    }
  });
});

describe('a delayed arrow starts empty', () => {
  it('adds nothing to a stock at the start, and delivers after about the delay', () => {
    const r = runStockFlow(M([F('in', 50, { role: 'external', ...U }), F('s', 0, { kind: 'stock', ...U })], [L('in', 's', { id: 'd', delay: 'short' })], 18));
    expect(r.linkSignals.d[0]).toBe(0);
    // After the delay (short: 3) about two thirds of 10 % of 50 has come through.
    const tau = DELAY_TIME.short;
    expect(r.linkSignals.d[Math.round(tau / 0.1)]).toBeCloseTo(5 * (1 - Math.exp(-1)), 2);
    expect(at(r, 's', tau)).toBeCloseTo(5 * (tau - tau * (1 - Math.exp(-1))), 2);
    expect(r.linkSignals.d[180]).toBeCloseTo(5, 1);
  });

  it('pushes a level nothing at the start, even from a policy at 80', () => {
    const m = M([F('p', 80, { role: 'lever' }), F('x', 50)], [L('p', 'x', { id: 'd', delay: 'long' })], 60);
    const r = runStockFlow(m);
    expect(r.linkSignals.d[0]).toBe(0);
    // B-063: x follows its cause at once, so it moves by exactly the push that has come through the delay so far
    // (it used to add a lag of its own and stay below 51 at month 0.5); without the empty start it would be at 89.
    expect(at(r, 'x', 0)).toBe(50);
    expect(at(r, 'x', 0.5)).toBeCloseTo(50 + r.linkSignals.d[5], 9);
    expect(at(r, 'x', 0.5)).toBeLessThan(54);
    expect(at(r, 'x', 60)).toBeCloseTo(50 + 1.3 * 30, 0);
  });

  it('lets a strategy reach an auxiliary only after the delay', () => {
    const m = M([F('prijs', 50, { role: 'lever', ...U }), F('vraag', 50, U)], [L('prijs', 'vraag', { polarity: -1, delay: 'short' })], 36);
    const r = runStockFlow(m, { overrides: { prijs: { initial: 70 } } });
    expect(at(r, 'vraag', 0)).toBeCloseTo(50, 6);
    expect(at(r, 'vraag', DELAY_TIME.short)).toBeCloseTo(50 - 20 * (1 - Math.exp(-1)), 1);
    expect(at(r, 'vraag', 36)).toBeCloseTo(30, 2);
  });

  it('still starts a formula from its outcome, read through a delayed arrow', () => {
    const m = M([F('s', 10, { kind: 'stock', ...U }), F('f', 0, { unit: 'x', formula: '[s] * 2' })], [L('s', 'f', { delay: 'long' })]);
    const r = runStockFlow(m);
    expect(r.values.f.every((v) => Math.abs(v - 20) < 1e-9)).toBe(true);
  });
});

describe('an empty stock', () => {
  const model = (formula?: string) =>
    M(
      [
        F('planned', 5, { role: 'lever', ...U }),
        F('spend', 5, { unit: 'x', ...(formula ? { formula } : {}) }),
        F('cash', 10, { kind: 'stock', ...U }),
        F('bought', 0, { kind: 'stock', ...U }),
      ],
      [
        L('planned', 'spend'),
        ...(formula ? [L('cash', 'spend')] : []),
        L('spend', 'cash', { polarity: -1, rate: 100 }),
        L('spend', 'bought', { rate: 100 }),
      ],
    );

  it('creates nothing when the flow that drains it reads it in a formula', () => {
    const r = runStockFlow(model('min([planned], [cash])'));
    for (let k = 0; k < r.times.length; k++) expect(r.values.cash[k] + r.values.bought[k]).toBeCloseTo(10, 3);
    expect(at(r, 'cash', 24)).toBeLessThan(0.01);
  });

  it('keeps paying out through a plain arrow, as documented', () => {
    const r = runStockFlow(model());
    expect(at(r, 'cash', 24)).toBe(0);
    expect(at(r, 'bought', 24)).toBeCloseTo(5 * 24, 3);
  });
});

describe('the dominance band', () => {
  const result = (keys: (string | null)[]) => ({
    times: keys.map((_, i) => Number((i * 0.1).toFixed(4))), values: {}, linkSignals: {}, dominantLoopByStep: keys,
  });

  it('merges a short first period into the next one, and short periods into the one before', () => {
    const keys = [...Array(10).fill('R'), ...Array(50).fill('B'), ...Array(10).fill('R'), ...Array(50).fill('B')];
    expect(dominanceSegments(result(keys))).toEqual([{ key: 'B', keys: ['B'], from: 0, to: 11.9 }]);
  });

  it('keeps periods of 1.5 time units or more', () => {
    const keys = [...Array(20).fill('R'), ...Array(50).fill('B')];
    expect(dominanceSegments(result(keys)).map((s) => [s.key, s.from])).toEqual([['R', 0], ['B', 2]]);
  });

  it('reads loops that tie as one period, not as loops taking turns', () => {
    const ties = [...Array(30).fill(['B1']), ...Array(80).fill(['R1', 'R2'])];
    // The top loop alone alternates every step, which no period of 1.5 time units survives.
    const top = ties.map((k, i) => (k.length > 1 ? (i % 2 ? 'R1' : 'R2') : 'B1'));
    expect(dominanceSegments(result(top)).map((s) => s.keys)).toEqual([['B1']]);
    const r = { ...result(top), dominantLoopsByStep: ties };
    expect(dominanceSegments(r).map((s) => [s.keys, s.from])).toEqual([[['B1'], 0], [['R1', 'R2'], 3]]);
  });
});

describe('loops that tie for dominance', () => {
  const loop = (key: string, linkIds: string[]) => ({ key, linkIds }) as DetectedLoop;
  const loops = [loop('R1', ['a']), loop('R2', ['b']), loop('B1', ['c'])];

  it('ties two loops of one polarity with near-equal scores', () => {
    const score = new Map([['a', 0.5], ['b', 0.49], ['c', -0.3]]);
    expect(dominantLoop(loops, score)).toBe('R1');
    expect(dominantLoops(loops, score)).toEqual(['R1', 'R2']);
  });

  it('keeps one loop when the other is clearly weaker or of the other polarity', () => {
    expect(dominantLoops(loops, new Map([['a', 0.5], ['b', 0.4], ['c', -0.3]]))).toEqual(['R1']);
    expect(dominantLoops(loops, new Map([['a', 0.5], ['b', 0.1], ['c', -0.5]]))).toEqual(['R1']);
    expect(dominantLoops(loops, new Map())).toEqual([]);
  });

  // The tragedy of the commons: two users, A larger than B, each grow on their own gain from one shared resource.
  const commons = (rateB = 0.25) => {
    const stock = { kind: 'stock', max: null } as const;
    return M(
      [
        F('a', 40, stock), F('ga', 3, { formula: '[a] * ([r] / 60 - 0.7) * 0.25', min: null }),
        F('b', 30, stock), F('gb', 2.25, { formula: `[b] * ([r] / 60 - 0.7) * ${rateB}`, min: null }),
        F('r', 60, stock), F('regen', 50, { role: 'lever', unit: 'tons' }),
      ],
      [
        L('a', 'ga', { strength: 'strong' }), L('ga', 'a', { strength: 'strong', rate: 100 }),
        L('b', 'gb', { strength: 'strong' }), L('gb', 'b', { strength: 'strong', rate: 100 }),
        L('a', 'r', { polarity: -1, rate: 6 }), L('b', 'r', { polarity: -1, rate: 6 }),
        L('r', 'ga', { strength: 'strong', delay: 'short' }), L('r', 'gb', { strength: 'strong', delay: 'short' }),
        L('regen', 'r', { rate: 10 }),
      ],
      36,
    );
  };
  const growth = (m: ScenarioModel) => detectLoops(m).filter((l) => l.type === 'R').map((l) => l.key);

  it('shows the growth loops of two mirror-image users as one period, not taking turns', () => {
    const m = commons();
    const r = runStockFlow(m, { loops: detectLoops(m) });
    const both = growth(m);
    // On their own, the top loops alternate step by step while the users grow.
    const early = r.dominantLoopByStep.slice(1, 60);
    expect(both.every((k) => early.includes(k))).toBe(true);
    const segs = dominanceSegments(r);
    expect(segs[0]).toMatchObject({ from: 0, keys: both });
  });

  it('leaves users that are not alike as they were', () => {
    const m = commons(0.1);
    const r = runStockFlow(m, { loops: detectLoops(m) });
    const topOnly = dominanceSegments({ ...r, dominantLoopsByStep: undefined });
    expect(dominanceSegments(r)).toEqual(topOnly);
  });
});

describe('a causal loop diagram carries time only in stocks and // arrows (B-063)', () => {
  // Goal 80 -S-> gap, state -O-> gap, gap -S-> action -S-> state: plain variables, no stock.
  const goalSeeking = (extra: Partial<CausalLink> = {}, dt = 0.1) => {
    const m = M(
      [F('goal', 80, { role: 'lever' }), F('gap', 50), F('action', 50), F('state', 50)],
      [L('goal', 'gap'), L('state', 'gap', { polarity: -1 }), L('gap', 'action'), L('action', 'state', extra)],
      36,
    );
    return runStockFlow({ ...m, meta: { ...m.meta, dt } });
  };

  it('moves a balancing loop without a delay smoothly to its goal and closes the whole gap', () => {
    const r = goalSeeking();
    expect(monotone(r.values.state, 'up')).toBe(true);
    expect(overshoot(r.values.state, 80)).toBeLessThan(2);
    expect(Math.abs(at(r, 'state', 36) - 80)).toBeLessThan(0.05 * 30);
    // The gap jumps when the goal is set and then closes; the action follows it.
    expect(at(r, 'gap', 36)).toBeCloseTo(50, 1);
  });

  it('makes the same loop overshoot and swing round its goal with a long // on the action', () => {
    const r = goalSeeking({ delay: 'long' });
    expect(overshoot(r.values.state, 80)).toBeGreaterThan(2);
    expect(turningPoints(r.values.state)).toBeGreaterThanOrEqual(2);
  });

  it('gives the same curves at dt 0.1 and 0.05, within 1 %', () => {
    for (const extra of [{}, { delay: 'long' as const }]) {
      const a = goalSeeking(extra, 0.1).values.state;
      const b = goalSeeking(extra, 0.05).values.state;
      const worst = Math.max(...a.map((v, i) => Math.abs(v - b[2 * i])));
      expect(worst).toBeLessThan(0.01 * Math.max(...a.map(Math.abs)));
    }
  });

  it('still lets a two-variable reinforcing loop grow when one variable starts at 60', () => {
    for (const [a, b] of [[60, 50], [50, 60]]) {
      const r = runStockFlow(M([F('a', a), F('b', b)], [L('a', 'b'), L('b', 'a')], 24));
      for (const id of ['a', 'b']) {
        expect(monotone(r.values[id], 'up')).toBe(true);
        expect(at(r, id, 24)).toBeGreaterThan(at(r, id, 0) + 20);
      }
    }
  });

  it('lets one level per loop without a stock accumulate, and the others follow at once', () => {
    const m = M([F('goal', 50, { role: 'lever' }), F('gap', 50), F('action', 50), F('state', 50)], [
      L('goal', 'gap'), L('state', 'gap', { polarity: -1 }), L('gap', 'action'), L('action', 'state'),
    ]);
    const kind = m.factors.map((f) => kindOf(f, m.links.some((l) => l.target === f.id)));
    const index = new Map(m.factors.map((f, i) => [f.id, i]));
    expect(accumulators(m.factors, m.links, kind, index)).toEqual([false, false, false, true]);
    // A goal raised by a pulse moves the gap at once.
    const r = runStockFlow(m, { nudges: [{ time: 1, factorId: 'goal', delta: 20 }] });
    expect(at(r, 'gap', 1.1)).toBeGreaterThan(70);
  });
});

describe('a limit arrow (B-065)', () => {
  // Limits to growth as a participant draws it: effort <-> performance grows; performance -> slowing (//) brakes it.
  const ltg = (limit: boolean, extra: Partial<CausalLink> = {}) =>
    M(
      [F('effort', 50), F('performance', 50), F('slowing', 50), F('constraint', 50, { role: 'lever' })],
      [
        L('effort', 'performance'), L('performance', 'effort'), L('performance', 'slowing', { delay: 'short' }),
        L('slowing', 'performance', { polarity: -1, ...(limit ? { limit: true } : {}), ...extra }), L('constraint', 'slowing', { polarity: -1 }),
      ],
      60,
    );
  const push = [{ time: 1, factorId: 'effort', delta: 10 }];

  it('turns the reinforcing growth into an S-curve that levels off below the top, without decline', () => {
    const s = runStockFlow(ltg(true), { nudges: push }).values.performance.slice(10);
    expect(monotone(s, 'up')).toBe(true);
    expect(inflection(s)).not.toBeNull();
    expect(plateau(s)).toBe(true);
    expect(s.at(-1)!).toBeGreaterThan(80);
    expect(s.at(-1)!).toBeLessThan(95);
  });

  it('means the same whichever direction it has, and rests when everything rests', () => {
    const a = runStockFlow(ltg(true, { polarity: -1 }), { nudges: push }).values.performance;
    const b = runStockFlow(ltg(true, { polarity: 1 }), { nudges: push }).values.performance;
    expect(b).toEqual(a);
    for (const v of runStockFlow(ltg(true)).values.performance) expect(v).toBe(50);
  });

  it('multiplies growth by the room left, 1 - x/K, and lets a decline through', () => {
    // A stock with a unit fed by a constant 10 a month, with a limit from an index cause.
    const fed = (cause: number, inflow = 10) =>
      runStockFlow(M([F('feed', inflow, { unit: 'x', role: 'lever' }), F('stock', 0, { kind: 'stock', unit: 'x', min: null }), F('cap', cause, { role: 'lever' })], [
        L('feed', 'stock', { rate: 100, polarity: inflow < 0 ? -1 : 1 }), L('cap', 'stock', { limit: true }),
      ], 10));
    expect(at(fed(0), 'stock', 10)).toBeCloseTo(100, 6);
    expect(at(fed(50), 'stock', 10)).toBeCloseTo(50, 6);
    expect(at(fed(80), 'stock', 10)).toBeCloseTo(20, 6);
    expect(at(fed(100), 'stock', 10)).toBeCloseTo(0, 6);
    // An outflow is not braked: a limit stops growth, it does not push down or hold up.
    const drained = runStockFlow(M([F('drain', 10, { unit: 'x', role: 'lever' }), F('stock', 200, { kind: 'stock', unit: 'x' }), F('cap', 100, { role: 'lever' })], [
      L('drain', 'stock', { rate: 100, polarity: -1 }), L('cap', 'stock', { limit: true }),
    ], 10));
    expect(at(drained, 'stock', 10)).toBeCloseTo(100, 6);
  });

  it('counts as opposite in loops, and makes the level it brakes the one that accumulates', () => {
    const m = ltg(true, { polarity: 1 });
    const types = detectLoops(m).map((l) => l.type).sort();
    expect(types).toEqual(['B', 'R']);
    const kind = m.factors.map((f) => kindOf(f, m.links.some((l) => l.target === f.id)));
    const index = new Map(m.factors.map((f, i) => [f.id, i]));
    expect(accumulators(m.factors, m.links, kind, index)).toEqual([false, true, false, false]);
  });

  it('gives a signal that is the growth it holds back, so dominance reads it as a brake', () => {
    const m = ltg(true);
    const r = runStockFlow(m, { nudges: push, loops: detectLoops(m) });
    const brake = m.links[3].id;
    expect(Math.min(...r.linkSignals[brake].slice(20, 200))).toBeLessThan(0);
    expect(new Set(r.dominantLoopByStep.slice(-50)).size).toBeGreaterThan(0);
  });
});
