import { describe, expect, it } from 'vitest';
import { runStockFlow } from './stockflow';
import type { CausalLink, Factor, ScenarioModel } from './types';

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

// The pub from the workshop: one reinforcing loop; customers accumulate, the rest follow (auxiliaries, the default).
const pubFactors = () => [F('omzet', 45), F('promotie', 70), F('klanten', 65, { kind: 'stock' }), F('consumptie', 55)];
const pubLinks = () => [
  L('omzet', 'promotie', { delay: 'short' }), L('promotie', 'klanten', { delay: 'short' }), L('klanten', 'consumptie'), L('consumptie', 'omzet'),
];

describe('the stock-flow engine', () => {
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
    const factors = [...pubFactors(), F('capaciteit', 100, { role: 'external' }), F('drukte', 0, { kind: 'auxiliary', min: null })];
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
      F('doel', 80, { role: 'lever' }),
      F('kloof', 50, { kind: 'auxiliary' }),
      F('actie', 50, { kind: 'auxiliary' }),
      F('toestand', 30, { kind: 'stock' }),
    ];
    const links = [L('doel', 'kloof'), L('toestand', 'kloof', { polarity: -1 }), L('kloof', 'actie'), L('actie', 'toestand')];
    const r = runStockFlow(M(factors, links, 60));
    expect(at(r, 'toestand', 60)).toBeCloseTo(80, 0);
    expect(Math.max(...r.values.toestand)).toBeLessThanOrEqual(80.01);
  });

  it('overshoots and comes back when the action works with a delay', () => {
    const factors = [
      F('doel', 80, { role: 'lever' }),
      F('kloof', 50, { kind: 'auxiliary', min: null }),
      F('actie', 50, { kind: 'auxiliary', min: null }),
      F('toestand', 30, { kind: 'stock' }),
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
      runStockFlow(M([F('uitgaven', 50, { role: 'external' }), F('kas', 100, min === null ? { kind: 'stock', min: null } : { kind: 'stock' })], [L('uitgaven', 'kas', { polarity: -1 })]));
    expect(Math.min(...drain().values.kas)).toBe(0);
    expect(at(drain(null), 'kas', 24)).toBeCloseTo(100 - 0.1 * 50 * 24, 6);
  });

  it('treats variables as auxiliaries unless marked as a stock, so a loop without a stock does not grow', () => {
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
    const factors = [F('a', 50, { kind: 'auxiliary' }), F('b', 50, { kind: 'auxiliary' }), F('push', 60, { role: 'external' })];
    const links = [L('a', 'b'), L('b', 'a', { strength: 'gentle' }), L('push', 'a')];
    const r = runStockFlow(M(factors, links));
    expect(r.values.a.every(Number.isFinite)).toBe(true);
    expect(r.values.b.every(Number.isFinite)).toBe(true);
  });

  it('lets a strategy move the auxiliaries a policy variable feeds, from the start', () => {
    const m = M([F('prijs', 50, { role: 'lever' }), F('vraag', 50)], [L('prijs', 'vraag', { polarity: -1 })]);
    expect(at(runStockFlow(m), 'vraag', 0)).toBeCloseTo(50, 6);
    const r = runStockFlow(m, { overrides: { prijs: { initial: 70 } } });
    expect(at(r, 'vraag', 0)).toBeCloseTo(30, 6);
  });

  it('uses the exact rate and delay set behind ƒx in place of the simple choices', () => {
    const run = (extra: Partial<CausalLink>) =>
      runStockFlow(M([F('instroom', 10, { role: 'external' }), F('voorraad', 0, { kind: 'stock' })], [L('instroom', 'voorraad', extra)], 10));
    expect(at(run({}), 'voorraad', 10)).toBeCloseTo(10, 6); // normal: 10 % of 10 per month, 10 months
    expect(at(run({ rate: 50 }), 'voorraad', 10)).toBeCloseTo(50, 6);
    expect(at(run({ delay: 'long', delayTime: 0 }), 'voorraad', 10)).toBeCloseTo(10, 6);
  });
});
