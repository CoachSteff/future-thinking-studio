import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES } from './starters';
import type { ScenarioModel } from '../engine/types';
import { engineFor } from '../engine/engine';
import { detectLoops } from '../engine/loops';
import { detectArchetypes } from '../engine/archetypes';
import { dominanceSegments } from '../engine/dominance';
import { windTunnel } from '../engine/windtunnel';
import { REFERENCE_CASES, type Criterion } from '../engine/referenceModes';
import { describe as describeCriterion, measure } from '../engine/conformance';

/**
 * Each starter's story, as the simulation tells it: its signature behaviour, the archetype the studio detects,
 * and no variable stuck at 0 or 100 for longer than a third of the run.
 */

const DT = 0.1;
const byId = (id: string) => BUILTIN_TEMPLATES.find((m) => m.meta.id === id)!;
const run = (id: string, strategy?: string) => {
  const m = byId(id);
  return engineFor(m).run(m, { loops: detectLoops(m), overrides: m.scenarios.find((s) => s.id === strategy)?.overrides });
};
type Run = ReturnType<typeof run>;
const series = (r: Run, id: string) => r.values[id];
const at = (r: Run, id: string, t: number) => r.values[id][Math.round(t / DT)];
const last = (r: Run, id: string) => r.values[id].at(-1)!;
const argMin = (v: number[]) => v.indexOf(Math.min(...v));
const argMax = (v: number[]) => v.indexOf(Math.max(...v));

/** Alternating peaks and troughs that stand out by at least `prominence`. */
function turns(v: number[], prominence = 3) {
  const out: { i: number; v: number; kind: 'peak' | 'trough' }[] = [];
  let dir = 0;
  let ext = v[0];
  let ei = 0;
  for (let i = 1; i < v.length; i++) {
    if (dir >= 0) {
      if (v[i] > ext) [ext, ei] = [v[i], i];
      else if (ext - v[i] > prominence) {
        if (ei > 0) out.push({ i: ei, v: ext, kind: 'peak' });
        [dir, ext, ei] = [-1, v[i], i];
      }
    }
    if (dir < 0) {
      if (v[i] < ext) [ext, ei] = [v[i], i];
      else if (v[i] - ext > prominence) {
        out.push({ i: ei, v: ext, kind: 'trough' });
        [dir, ext, ei] = [1, v[i], i];
      }
    }
  }
  return out;
}

/**
 * The textbook criteria of a reference case (referenceModes.ts), with the case's variables renamed to the
 * starter's. A goal maps to a variable, or to a number when the starter has no goal variable.
 */
function criteriaOf(caseId: string, rename: Record<string, string | number>, keep: (c: Criterion) => boolean = () => true): Criterion[] {
  return REFERENCE_CASES.find((c) => c.id === caseId)!.criteria.filter(keep).map((c) => {
    const out = { ...c, variable: String(rename[c.variable]) } as Criterion;
    if ('goal' in out && typeof out.goal === 'object') {
      const goal = rename[out.goal.variable];
      out.goal = typeof goal === 'number' ? goal : { variable: goal };
    }
    return out;
  });
}

/** Where the freelancer's pipeline settles: its value after ten years, the goal its balancing loop seeks. */
const freelancerGoal = () => {
  const m = byId('feast-famine-freelancer');
  return engineFor(m).run({ ...m, meta: { ...m.meta, horizon: 120 } }).values.projects.at(-1)!;
};

/**
 * Per starter, the textbook case of the archetype the studio detects in it, and the features its baseline run
 * must show. Two starters show a named variant, which their walkthrough explains: the agency overshoots its
 * limit and falls back (overshoot and collapse, so its peak is the test), and the consultancy starts past the
 * turning point of its S-curve, so it only slows and levels off (no inflection). In the AI starter the side
 * effect of mandates is lost psychological safety, so that curve is the side effect mirrored.
 */
const REFERENCE: Record<string, { textbook: string; criteria: Criterion[] }> = {
  'agency-growth-burnout': {
    textbook: 'limits-to-growth',
    criteria: criteriaOf('overshoot-and-collapse', { population: 'clients' }, (c) => c.variable === 'population'),
  },
  'feast-famine-freelancer': {
    textbook: 'balancing-loop-with-delay',
    criteria: criteriaOf('balancing-loop-with-delay', { state: 'projects', goal: freelancerGoal() }),
  },
  'discount-death-spiral': { textbook: 'fixes-that-fail', criteria: criteriaOf('fixes-that-fail', { symptom: 'pressure' }) },
  'ai-adoption-resistance': {
    textbook: 'shifting-the-burden',
    criteria: criteriaOf('shifting-the-burden', { symptom: 'pressure', fundamental: 'skills', side: 'safety' }).map((c) =>
      c.variable === 'safety' && c.kind === 'trend' ? { ...c, dir: 'down' as const } : c,
    ),
  },
  'shop-cash-inventory': {
    textbook: 'balancing-loop-with-delay',
    criteria: criteriaOf('balancing-loop-with-delay', { state: 'stock', goal: 'safety-stock' }),
  },
  'consultancy-2x2-windtunnel': {
    textbook: 'limits-to-growth',
    criteria: [
      ...criteriaOf('limits-to-growth', { performance: 'differentiation' }, (c) => c.kind !== 'inflection'),
      { kind: 'stalls', variable: 'differentiation', max: 0.1 },
    ],
  },
};

/** Months a variable spends exactly at 0 or at 100. */
const pinnedMonths = (v: number[]) =>
  Math.max(v.filter((x) => Math.abs(x) < 1e-6).length, v.filter((x) => Math.abs(x - 100) < 1e-6).length) * DT;

/**
 * One message per dynamic variable that sits at 0 or 100 for more than a third of the run, in any strategy. A
 * variable that starts at exactly 0 is the usual cause (B-093): it often has nothing to grow from, so the message
 * says so.
 */
function pinnedProblems(m: ScenarioModel): string[] {
  const problems: string[] = [];
  for (const s of m.scenarios) {
    const r = engineFor(m).run(m, { loops: detectLoops(m), overrides: s.overrides });
    for (const f of m.factors.filter((x) => x.role === 'dynamic')) {
      const months = pinnedMonths(r.values[f.id]);
      if (months <= m.meta.horizon / 3) continue;
      const atZero = r.values[f.id][0] === 0;
      problems.push(
        `${m.meta.id} / ${s.name} / ${f.label}: stuck at 0 or 100 for ${Math.min(months, m.meta.horizon).toFixed(1)} of ${m.meta.horizon} time units` +
          (atZero ? '; it starts at exactly 0, so it has nothing to grow from: start it a little above 0' : ''),
      );
    }
  }
  return problems;
}

describe('Starter behaviour', () => {
  it('no variable sits at 0 or 100 for more than a third of the run', () => {
    expect(BUILTIN_TEMPLATES.flatMap(pinnedProblems)).toEqual([]);
  });

  it('flags a starter whose variable starts at exactly 0, and says that is why', () => {
    const m = structuredClone(byId('first-model'));
    m.factors.find((f) => f.id === 'customers')!.initial = 0;
    for (const s of m.scenarios) delete s.overrides.customers;
    const problems = pinnedProblems(m);
    expect(problems.some((p) => p.includes('/ Customers:') && p.includes('starts at exactly 0'))).toBe(true);
  });

  it('every starter is recognised as the archetype it teaches', () => {
    const expected: Record<string, string[]> = {
      'agency-growth-burnout': ['limits-to-growth'],
      'feast-famine-freelancer': ['balancing-with-delay'],
      'discount-death-spiral': ['fixes-that-fail'],
      'ai-adoption-resistance': ['shifting-the-burden'],
      'shop-cash-inventory': ['balancing-with-delay'],
      'consultancy-2x2-windtunnel': ['limits-to-growth'],
    };
    for (const m of BUILTIN_TEMPLATES) {
      if (!(m.meta.id in expected)) continue;
      expect(detectArchetypes(m, detectLoops(m)).map((a) => a.type), m.meta.id).toEqual(expected[m.meta.id]);
    }
  });

  it('each baseline run shows the reference mode of its archetype, or the named variant its walkthrough explains', () => {
    for (const [id, ref] of Object.entries(REFERENCE)) {
      const m = byId(id);
      const textbook = REFERENCE_CASES.find((c) => c.archetype === detectArchetypes(m, detectLoops(m))[0].type)!;
      expect(textbook.id, id).toBe(ref.textbook);
      const r = run(id);
      for (const cr of ref.criteria) {
        const { pass, value } = measure(cr, r);
        expect(pass, `${id}: ${cr.variable} ${describeCriterion(cr)} (measured ${value})`).toBe(true);
      }
    }
  });

  it('every loop of a starter has a name', () => {
    for (const m of BUILTIN_TEMPLATES)
      for (const l of detectLoops(m)) expect(m.loopLabels[l.key], `${m.meta.id}: ${l.key}`).toBeTruthy();
  });

  it('agency: word of mouth drives growth, then the capacity brakes take over; capacity moves the limit', () => {
    const base = run('agency-growth-burnout');
    const segments = dominanceSegments(base);
    expect(segments[0].key).toBe('clients>wom');
    expect(segments.slice(1).some((s) => s.key === 'clients>workload>quality>wom' || s.key === 'churn>clients>workload>quality')).toBe(true);
    const clients = series(base, 'clients');
    expect(Math.max(...clients)).toBeGreaterThan(1.15 * last(base, 'clients'));
    const hire = run('agency-growth-burnout', 'hire-early');
    expect(Math.max(...series(hire, 'clients'))).toBeGreaterThan(120);
    expect(Math.min(...series(hire, 'quality'))).toBeLessThan(45);

    const tunnel = windTunnel(byId('agency-growth-burnout'))!;
    expect(tunnel.robustness).toEqual({ baseline: 'fragile', 'push-sales': 'not-robust', 'hire-early': 'robust' });
  });

  it('freelancer: reactive selling booms and starves at least twice; a protected habit is steadier and ends richer', () => {
    const reactive = run('feast-famine-freelancer');
    const habit = run('feast-famine-freelancer', 'steady-outreach');
    const swings = turns(series(reactive, 'projects'));
    expect(swings.filter((x) => x.kind === 'peak').length).toBeGreaterThanOrEqual(2);
    expect(swings.filter((x) => x.kind === 'trough').length).toBeGreaterThanOrEqual(2);

    const fallAfterPeak = (r: Run) => {
      const p = series(r, 'projects');
      return Math.max(...p) - Math.min(...p.slice(argMax(p)));
    };
    expect(fallAfterPeak(habit)).toBeLessThan(fallAfterPeak(reactive) / 2);
    expect(last(habit, 'cash')).toBeGreaterThan(1.3 * last(reactive, 'cash'));
    for (const r of [reactive, habit]) {
      expect(Math.min(...series(r, 'cash'))).toBeGreaterThan(0);
      expect(Math.max(...series(r, 'cash'))).toBeLessThan(2 * at(r, 'cash', 0));
    }
  });

  it('discount spiral: relief first, then the value spiral; holding the price gets worse before it gets better', () => {
    const base = run('discount-death-spiral');
    const segments = dominanceSegments(base);
    expect(segments[0].key).toBe('discounts>pressure');
    expect(segments.at(-1)!.key).toBe('brand>pressure>discounts>erosion');
    expect(Math.min(...series(base, 'pressure'))).toBeLessThan(at(base, 'pressure', 0) - 8);
    expect(last(base, 'pressure')).toBeGreaterThan(at(base, 'pressure', 0));

    const hold = run('discount-death-spiral', 'hold-price');
    const pressure = series(hold, 'pressure');
    const peak = argMax(pressure);
    expect(peak * DT).toBeLessThan(8);
    expect(pressure[peak]).toBeGreaterThan(at(hold, 'pressure', 0) + 10);
    expect(last(hold, 'pressure')).toBeLessThan(pressure[peak] - 15);
  });

  it('AI adoption: mandates are the quick fix; under current policy adoption rises, then erodes as safety drains', () => {
    const m = byId('ai-adoption-resistance');
    const [stb] = detectArchetypes(m, detectLoops(m));
    expect(stb.roles.fast).toBe('mandates>usage>pressure');

    const base = run('ai-adoption-resistance');
    const adoption = series(base, 'adoption');
    const top = argMax(adoption);
    expect(top * DT).toBeGreaterThan(9);
    expect(top * DT).toBeLessThan(27);
    expect(adoption[top]).toBeGreaterThan(at(base, 'adoption', 0) + 10);
    expect(last(base, 'adoption')).toBeLessThan(adoption[top] - 10);
    expect(last(base, 'safety')).toBeLessThan(at(base, 'safety', 0) / 2);
    expect(dominanceSegments(base).some((s) => s.keys.includes('mandates>usage>pressure') && s.from < 12)).toBe(true);
  });

  it('AI adoption: mandates alone erode safety deeply without pinning it; coaching first gets worse before better', () => {
    const mandate = run('ai-adoption-resistance', 'mandate-only');
    const safety = series(mandate, 'safety');
    expect(Math.min(...safety.slice(0, Math.round(24 / DT)))).toBeGreaterThan(5);
    expect(pinnedMonths(safety)).toBeLessThan(12);
    expect(last(mandate, 'adoption')).toBeLessThan(20);

    const coach = run('ai-adoption-resistance', 'coaching-first');
    expect(Math.max(...series(coach, 'skills'))).toBeLessThan(95);
    expect(Math.max(...series(coach, 'skills'))).toBeGreaterThan(75);
    const pressure = series(coach, 'pressure');
    const peak = argMax(pressure);
    expect(pressure[peak]).toBeGreaterThan(at(coach, 'pressure', 0) + 5);
    expect(last(coach, 'pressure')).toBeLessThan(at(coach, 'pressure', 0));
    expect(last(coach, 'adoption')).toBeGreaterThan(last(mandate, 'adoption') + 50);
  });

  it('shop: shelves run short before orders land, cash bottoms out after them; a safety stock never runs short', () => {
    const base = run('shop-cash-inventory');
    const stock = series(base, 'stock');
    const trough = argMin(stock);
    expect(stock[trough]).toBeLessThan(at(base, 'stock', 0) / 2);
    expect(Math.max(...stock.slice(trough))).toBeGreaterThan(2 * stock[trough]);
    const cash = series(base, 'runway');
    const cashLow = argMin(cash.slice(trough)) + trough;
    expect(cashLow).toBeGreaterThan(trough);
    expect(cash[cashLow]).toBeGreaterThan(0);
    expect(Math.max(...cash.slice(cashLow))).toBeLessThan(2 * at(base, 'runway', 0));

    const safe = run('shop-cash-inventory', 'safety-stock');
    expect(Math.min(...series(safe, 'stock').slice(30))).toBeGreaterThan(Math.min(...stock.slice(30)));
    const demand = at(safe, 'sales', 0);
    expect(Math.min(...series(safe, 'sales'))).toBeCloseTo(demand, 6);
    expect(Math.min(...series(base, 'sales'))).toBeLessThan(0.9 * demand);
  });

  it('consultancy: the moat leads, then copycats take over; productised is robust, hourly is not and both axes matter', () => {
    const m = byId('consultancy-2x2-windtunnel');
    const tunnel = windTunnel(m)!;
    expect(tunnel.robustness).toEqual({ 'hourly-billing': 'not-robust', 'productised-advisory': 'robust' });
    const hourly = Object.fromEntries(tunnel.cells.filter((c) => c.strategyId === 'hourly-billing').map((c) => [c.quadrant, c.rating]));
    expect(hourly.q1).not.toBe(hourly.q3);
    expect(hourly.q2).not.toBe(hourly.q4);
    expect(hourly.q1).not.toBe(hourly.q2);

    const moat = 'differentiation>pricing-power>resilience>reinvestment';
    const copycats = 'differentiation>pricing-power>imitation';
    for (const strategy of [undefined, 'productised-advisory']) {
      const [first, ...rest] = dominanceSegments(run('consultancy-2x2-windtunnel', strategy));
      expect(first.keys, strategy ?? 'model').toContain(moat);
      expect(rest.some((s) => s.keys.includes(copycats) && !s.keys.includes(moat)), strategy ?? 'model').toBe(true);
    }
    const productised = run('consultancy-2x2-windtunnel', 'productised-advisory');
    const positioning = series(productised, 'differentiation');
    expect(Math.max(...positioning)).toBeGreaterThan(at(productised, 'differentiation', 0) + 20);
    expect(last(productised, 'differentiation')).toBeLessThan(Math.max(...positioning) - 3);
    const hourlyRun = run('consultancy-2x2-windtunnel', 'hourly-billing');
    expect(last(hourlyRun, 'differentiation')).toBeLessThan(at(hourlyRun, 'differentiation', 0) - 10);
  });
});
