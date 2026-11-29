import type { CausalLink, Factor, LinkDelay, LinkStrength, LiveNudge, ScenarioModel, ScenarioOverride, SimulationResult } from './types';

/**
 * What the simple choices mean, so the simple face and ƒx share one rule. Into a stock: percent of the cause
 * that flows in per time unit. Into an auxiliary: percent of each change in the cause that the effect follows.
 */
export const STOCK_RATE: Record<LinkStrength, number> = { gentle: 5, normal: 10, strong: 20 };
export const AUX_RATE: Record<LinkStrength, number> = { gentle: 50, normal: 100, strong: 200 };
/** Kort en lang, in time units. */
export const DELAY_TIME: Record<LinkDelay, number> = { instant: 0, short: 2, long: 6 };
/**
 * A loop of auxiliaries without a stock or a delay has no time in it. Where such a loop closes, the effect
 * sees its cause with this delay (in time units), as system dynamics requires a loop to hold one.
 */
export const LOOP_CLOSURE_DELAY = 1;

export interface StockFlowOptions {
  overrides?: Record<string, ScenarioOverride>;
  nudges?: LiveNudge[];
}

type Kind = 'stock' | 'auxiliary' | 'constant';

/**
 * How a variable is computed: policy and exogenous variables without causes are constants; the others are
 * auxiliaries unless marked as a stock, so a plain causal loop diagram behaves the way people read it and a
 * stock is a deliberate step.
 */
export function kindOf(f: Factor, hasCauses: boolean): Kind {
  if (f.role !== 'dynamic') return hasCauses ? 'auxiliary' : 'constant';
  return f.kind === 'stock' ? 'stock' : 'auxiliary';
}

export const linkRate = (link: CausalLink, targetKind: Kind): number =>
  link.rate ?? (targetKind === 'stock' ? STOCK_RATE : AUX_RATE)[link.strength];

export const linkDelay = (link: CausalLink): number => Math.max(0, link.delayTime ?? DELAY_TIME[link.delay]);

/** Beyond this a value only means "runs away"; capping it keeps the numbers (and the chart) finite. */
export const RUNAWAY = 1e9;

const lower = (f: Factor) => (f.min === null ? -Infinity : f.min ?? 0);
const upper = (f: Factor) => (f.max === null || f.max === undefined ? Infinity : f.max);

/**
 * A stock-and-flow simulation. Stocks accumulate: each cause adds (or, through a negative link, removes) a
 * share of its value per time unit. Auxiliaries follow: each starts at its own value and moves with the
 * changes in its causes. Nothing is pulled back to where it started and nothing has a ceiling unless the
 * model sets one, so a reinforcing loop keeps growing until something in the model brakes it.
 *
 * Delays are first-order: the effect sees a smoothed copy of the cause. A loop of auxiliaries without a
 * stock or a delay gets `LOOP_CLOSURE_DELAY` on the link that closes it.
 * Integration is fourth-order Runge-Kutta.
 */
export function runStockFlow(model: ScenarioModel, options: StockFlowOptions = {}): SimulationResult {
  const { overrides = {}, nudges = [] } = options;
  const dt = Math.max(0.05, Math.min(0.5, model.meta.dt || 0.1));
  const horizon = Math.max(4, Math.min(120, model.meta.horizon || 24));
  const steps = Math.round(horizon / dt);
  const factors = model.factors;
  const n = factors.length;
  const index = new Map(factors.map((f, i) => [f.id, i]));

  const links = model.links.filter((l) => index.has(l.source) && index.has(l.target) && l.source !== l.target);
  const incoming: CausalLink[][] = factors.map(() => []);
  for (const l of links) incoming[index.get(l.target)!].push(l);
  const kind = factors.map((f, i) => kindOf(f, incoming[i].length > 0));

  const start = Float64Array.from(factors, (f) => {
    const v = overrides[f.id]?.initial ?? f.initial;
    return Math.min(upper(f), Math.max(lower(f), Number.isFinite(v) ? v : 0));
  });
  // An auxiliary's own level when its causes sit at their starting values; a pulse shifts it for good.
  const base = Float64Array.from(start);
  const lo = Float64Array.from(factors, (f) => Math.max(-RUNAWAY, lower(f)));
  const hi = Float64Array.from(factors, (f) => Math.min(RUNAWAY, upper(f)));

  // Per incoming link: source, signed rate as a fraction, and its delay slot (-1 when instant).
  type In = { src: number; gain: number; slot: number };
  const delayed: { src: number; tau: number }[] = [];
  const inputs: In[][] = incoming.map((list, i) =>
    list.map((l) => {
      const tau = linkDelay(l);
      const slot = tau > 0 ? delayed.push({ src: index.get(l.source)!, tau }) - 1 : -1;
      return { src: index.get(l.source)!, gain: (l.polarity * linkRate(l, kind[i])) / 100, slot };
    }),
  );

  // Auxiliaries in an order where each comes after the auxiliaries it reads instantly; the link that closes
  // a loop of auxiliaries gets the loop-closure delay instead.
  const auxOrder: number[] = [];
  {
    const state = new Uint8Array(n); // 0 new, 1 visiting, 2 done
    const visit = (i: number) => {
      state[i] = 1;
      for (const inp of inputs[i]) {
        if (inp.slot >= 0 || kind[inp.src] !== 'auxiliary') continue;
        if (state[inp.src] === 1) inp.slot = delayed.push({ src: inp.src, tau: LOOP_CLOSURE_DELAY }) - 1;
        else if (state[inp.src] === 0) visit(inp.src);
      }
      state[i] = 2;
      auxOrder.push(i);
    };
    for (let i = 0; i < n; i++) if (kind[i] === 'auxiliary' && state[i] === 0) visit(i);
  }

  const value = Float64Array.from(start);
  const stocks = factors.map((_, i) => i).filter((i) => kind[i] === 'stock');
  const nS = stocks.length;
  const nD = delayed.length;
  const delay = Float64Array.from(delayed, (d) => start[d.src]);

  /** Fills `v` (constants and stocks already set) with the auxiliaries, given the delay states. */
  const solveAux = (v: Float64Array, d: Float64Array) => {
    for (const i of auxOrder) {
      let x = base[i];
      for (const inp of inputs[i]) {
        const now = inp.slot >= 0 ? d[inp.slot] : v[inp.src];
        x += inp.gain * (now - start[inp.src]);
      }
      v[i] = Math.min(hi[i], Math.max(lo[i], x));
    }
  };

  const v = new Float64Array(n);
  const derivatives = (s: Float64Array, d: Float64Array, ds: Float64Array, dd: Float64Array) => {
    v.set(value);
    for (let k = 0; k < nS; k++) v[stocks[k]] = s[k];
    solveAux(v, d);
    for (let k = 0; k < nS; k++) {
      const i = stocks[k];
      let flow = 0;
      for (const inp of inputs[i]) flow += inp.gain * (inp.slot >= 0 ? d[inp.slot] : v[inp.src]);
      // A stock at its limit takes no more in that direction.
      ds[k] = (s[k] <= lo[i] && flow < 0) || (s[k] >= hi[i] && flow > 0) ? 0 : flow;
    }
    for (let j = 0; j < nD; j++) dd[j] = (v[delayed[j].src] - d[j]) / delayed[j].tau;
  };

  const s = Float64Array.from(stocks, (i) => start[i]);
  const k1s = new Float64Array(nS), k2s = new Float64Array(nS), k3s = new Float64Array(nS), k4s = new Float64Array(nS);
  const k1d = new Float64Array(nD), k2d = new Float64Array(nD), k3d = new Float64Array(nD), k4d = new Float64Array(nD);
  const ts = new Float64Array(nS), td = new Float64Array(nD);

  const times: number[] = new Array(steps + 1);
  const values: Record<string, number[]> = Object.fromEntries(factors.map((f) => [f.id, new Array(steps + 1)]));
  const linkSignals: Record<string, number[]> = Object.fromEntries(links.map((l) => [l.id, new Array(steps + 1)]));
  const sorted = [...nudges].sort((a, b) => a.time - b.time);
  let cursor = 0;

  for (let step = 0; step <= steps; step++) {
    const t = step * dt;
    while (cursor < sorted.length && sorted[cursor].time <= t + 1e-6) {
      const nudge = sorted[cursor++];
      const i = index.get(nudge.factorId);
      if (i === undefined) continue;
      if (kind[i] === 'stock') {
        const k = stocks.indexOf(i);
        s[k] = Math.min(hi[i], Math.max(lo[i], s[k] + nudge.delta));
      } else if (kind[i] === 'auxiliary') base[i] += nudge.delta;
      else value[i] = Math.min(hi[i], Math.max(lo[i], value[i] + nudge.delta));
    }

    for (let k = 0; k < nS; k++) value[stocks[k]] = s[k];
    solveAux(value, delay);
    times[step] = Number(t.toFixed(4));
    for (let i = 0; i < n; i++) values[factors[i].id][step] = value[i];
    for (const l of links) {
      const i = index.get(l.target)!;
      const inp = inputs[i][incoming[i].indexOf(l)];
      const seen = inp.slot >= 0 ? delay[inp.slot] : value[inp.src];
      linkSignals[l.id][step] = kind[i] === 'stock' ? inp.gain * seen : inp.gain * (seen - start[inp.src]);
    }
    if (step === steps) break;

    derivatives(s, delay, k1s, k1d);
    for (let k = 0; k < nS; k++) ts[k] = s[k] + 0.5 * dt * k1s[k];
    for (let j = 0; j < nD; j++) td[j] = delay[j] + 0.5 * dt * k1d[j];
    derivatives(ts, td, k2s, k2d);
    for (let k = 0; k < nS; k++) ts[k] = s[k] + 0.5 * dt * k2s[k];
    for (let j = 0; j < nD; j++) td[j] = delay[j] + 0.5 * dt * k2d[j];
    derivatives(ts, td, k3s, k3d);
    for (let k = 0; k < nS; k++) ts[k] = s[k] + dt * k3s[k];
    for (let j = 0; j < nD; j++) td[j] = delay[j] + dt * k3d[j];
    derivatives(ts, td, k4s, k4d);
    for (let k = 0; k < nS; k++) {
      const i = stocks[k];
      s[k] = Math.min(hi[i], Math.max(lo[i], s[k] + (dt / 6) * (k1s[k] + 2 * k2s[k] + 2 * k3s[k] + k4s[k])));
    }
    for (let j = 0; j < nD; j++) {
      delay[j] = Math.max(-RUNAWAY, Math.min(RUNAWAY, delay[j] + (dt / 6) * (k1d[j] + 2 * k2d[j] + 2 * k3d[j] + k4d[j])));
    }
  }

  // Loop dominance follows in a later step, on the real flows.
  return { times, values, linkSignals, dominantLoopByStep: new Array(steps + 1).fill(null) };
}
