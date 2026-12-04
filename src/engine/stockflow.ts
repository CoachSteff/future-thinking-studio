import { bindFormula, evaluate, type Clock, type Node } from './formula';
import { scaleOf } from './quantity';
import { streamOf } from './random';
import { isDataVariable, seriesAt } from './series';
import { signOf, type CausalLink, type DetectedLoop, type Factor, type LinkDelay, type LinkStrength, type LiveNudge, type ScenarioModel, type ScenarioOverride, type SimulationResult } from './types';

/**
 * What the simple choices mean, so the simple face and ƒx share one rule. Into a stock: percent of the cause
 * that flows in per time unit (divided by the model's pace, `paceOf`); an index cause counts from its middle, so at
 * 50 it moves nothing. Into an auxiliary: percent of each change in the cause that the effect follows.
 */
export const STOCK_RATE: Record<LinkStrength, number> = { gentle: 5, normal: 10, strong: 20 };
/**
 * Into a level: how far its cause pushes it from the middle, in percent of how far the cause itself sits from
 * the middle. Above 100 % on purpose: a reinforcing loop amplifies, so it grows.
 */
export const LEVEL_RATE: Record<LinkStrength, number> = { gentle: 110, normal: 130, strong: 160 };
/** The middle of an index: a cause here pushes nothing. */
export const INDEX_MIDDLE = 50;
/**
 * The level that holds a loop's time moves by the push of its causes divided by this, per time unit: a cause
 * 10 above the middle through a normal arrow (130 %) moves it 13 points in this many time units. Stretched by the
 * model's pace (`paceOf`, B-090), like every other simple time constant here.
 */
export const LEVEL_TIME = 4;
/** An index without its own maximum lives between 0 and this. */
export const INDEX_TOP = 100;
export const AUX_RATE: Record<LinkStrength, number> = { gentle: 50, normal: 100, strong: 200 };
/**
 * Short and long, in time units. Short is 3 (B-076): a balancing loop through an accumulating level (`LEVEL_TIME`)
 * with a short delay then still swings, overshooting and coming back below its goal, as Sterman (Business Dynamics,
 * ch. 4 and 11) shows for a delay in a loop with enough gain. At 2 the loop was nearly critically damped: one
 * overshoot and no visible swing back. Stretched by the model's pace (`paceOf`); a delay time behind ƒx is exact.
 */
export const DELAY_TIME: Record<LinkDelay, number> = { instant: 0, short: 3, long: 6 };
/**
 * A loop of auxiliaries without a stock or a delay has no time in it. Where such a loop closes, the effect
 * sees its cause with this delay (in time units), as system dynamics requires a loop to hold one. Stretched by the
 * model's pace (`paceOf`).
 */
export const LOOP_CLOSURE_DELAY = 1;
/** At most this many passes to settle the starting values of a loop of formulas. */
const INIT_PASSES = 1000;

export interface StockFlowOptions {
  overrides?: Record<string, ScenarioOverride>;
  nudges?: LiveNudge[];
  /** When given, the result says which of these loops dominates at each step. */
  loops?: DetectedLoop[];
  /** Lets every variable run past its limits, 0 and 100 included, to show where it would go without them. */
  noLimits?: boolean;
}

/**
 * Which loop drives the behaviour at one moment, after the Loops That Matter method (Schoenberg, Davidsen and
 * Eberlein, 2020). A link's score is the share of its effect's change that came through it, signed by the
 * link's polarity: for an auxiliary, of the change in its value; for a stock, of the change in its net flow.
 * A loop's score is the product of its links' scores, so its sign is the loop's polarity, and links that carry
 * the whole change do not weaken a long loop. The loop with the largest score dominates; a system at rest has
 * none.
 */
export function dominantLoop(loops: DetectedLoop[], linkScore: Map<string, number>): string | null {
  let best: string | null = null;
  let bestScore = 1e-9;
  for (const loop of loops) {
    const score = loopScore(loop, linkScore);
    if (Math.abs(score) > bestScore) (bestScore = Math.abs(score)), (best = loop.key);
  }
  return best;
}

const loopScore = (loop: DetectedLoop, linkScore: Map<string, number>) => loop.linkIds.reduce((score, id) => score * (linkScore.get(id) ?? 0), 1);

/** Loops whose scores lie within this share of the largest one, with the same polarity, dominate together. */
export const DOMINANCE_TIE = 0.05;

/**
 * Every loop that dominates at one moment, in the order of `loops`: the top loop and any loop of the same
 * polarity whose score is within {@link DOMINANCE_TIE} of it. Two mirror-image actors, each with its own loop,
 * then dominate together instead of taking turns step by step. Empty for a system at rest.
 */
export function dominantLoops(loops: DetectedLoop[], linkScore: Map<string, number>, tie = DOMINANCE_TIE): string[] {
  const scores = loops.map((loop) => loopScore(loop, linkScore));
  const top = scores.reduce((best, score) => (Math.abs(score) > Math.abs(best) ? score : best), 0);
  if (Math.abs(top) <= 1e-9) return [];
  return loops.filter((_, i) => scores[i] * top > 0 && Math.abs(scores[i]) >= Math.abs(top) * (1 - tie)).map((l) => l.key);
}

type Kind = 'stock' | 'level' | 'auxiliary' | 'constant';

/** A variable without a unit or a formula reads as an index from 0 to 100, with 50 in the middle. */
export const isIndex = (f: Factor) => !f.unit && !f.formula?.trim();

/**
 * How a variable is computed. Without causes, a policy or exogenous variable is a constant. A stock is a
 * stock. Every other variable with causes is a level when it is an index (no unit, no formula): it reads its
 * causes against the middle, the way people read a causal loop diagram. With a unit or a formula (set behind
 * ƒx) it is an auxiliary, the exact system dynamics rule.
 *
 * Only stocks and // arrows carry time in a causal loop diagram (B-063). A level therefore follows its causes
 * at once, like an auxiliary: it sits at its own starting value plus the push of its causes. The one exception
 * is a loop without a stock: it needs something that holds time, so one level in it accumulates, filling and
 * draining with the push of its causes the way a stock fills with its inflow (see `runStockFlow`). One
 * accumulating variable in a loop is first-order: a balancing loop without a // moves smoothly to its goal
 * and closes the whole gap, because it stops only where nothing pushes any more; a // in the loop adds a
 * second order and makes it overshoot and swing. Which level accumulates is in `accumulators`.
 */
export function kindOf(f: Factor, hasCauses: boolean): Kind {
  if (f.role !== 'dynamic' && !hasCauses) return 'constant';
  if (f.role === 'dynamic' && f.kind === 'stock') return 'stock';
  if (!hasCauses) return 'auxiliary';
  return isIndex(f) ? 'level' : 'auxiliary';
}

/**
 * Which levels accumulate (see `kindOf`): one level in every loop without a stock, so that every loop holds time.
 * Loops are taken balancing first, then shortest first; a loop that already has an accumulating level needs no
 * other. In a balancing loop the level that accumulates is the one a limit arrow of the loop points at (the growth
 * it brakes), otherwise the first one an opposite arrow of the loop starts from (the actual a gap compares against
 * its goal), in a reinforcing loop the level on the most such loops
 * (the first in the model's order on a tie). A loop left over (too many to list) is closed by
 * `LOOP_CLOSURE_DELAY` like a loop of auxiliaries.
 *
 * No choice here makes escalation drawn with "A relative to B" climb (B-073): the two threats read that one
 * variable with opposite arrows of equal strength, so A's and B's activity keep their sum after the first move,
 * whichever levels accumulate. Escalation needs the parties' arrows to break that symmetry: each activity a stock, its
 * own activity lowering its threat, the other's results raising it, and a wish to be ahead (docs/model-rules.md).
 */
export function accumulators(factors: Factor[], links: CausalLink[], kind: Kind[], index: Map<string, number>): boolean[] {
  const n = factors.length;
  const acc = new Array<boolean>(n).fill(false);
  const inLoop = (i: number) => kind[i] === 'level' || kind[i] === 'auxiliary';
  const out: CausalLink[][] = factors.map(() => []);
  for (const l of links) out[index.get(l.source)!].push(l);
  // Every loop through levels and auxiliaries only, each found once from its first variable, within a budget.
  const loops: { nodes: number[]; links: CausalLink[] }[] = [];
  let budget = 50_000;
  for (let s0 = 0; s0 < n; s0++) {
    if (!inLoop(s0)) continue;
    const nodes = [s0];
    const path: CausalLink[] = [];
    const dfs = (at: number) => {
      for (const l of out[at]) {
        if (--budget < 0 || loops.length >= 2000) return;
        const t = index.get(l.target)!;
        if (t === s0) loops.push({ nodes: [...nodes], links: [...path, l] });
        else if (t > s0 && inLoop(t) && !nodes.includes(t)) {
          nodes.push(t), path.push(l);
          dfs(t);
          nodes.pop(), path.pop();
        }
      }
    };
    dfs(s0);
  }
  const timeless = loops.filter((lp) => lp.nodes.some((i) => kind[i] === 'level'));
  const balancing = (lp: (typeof loops)[number]) => lp.links.filter((l) => signOf(l) < 0).length % 2 === 1;
  const order = [...timeless].sort((x, y) => Number(balancing(y)) - Number(balancing(x)) || x.nodes.length - y.nodes.length);
  const through = (i: number) => timeless.filter((lp) => lp.nodes.includes(i)).length;
  for (const lp of order) {
    if (lp.nodes.some((i) => acc[i])) continue;
    const levels = lp.nodes.filter((i) => kind[i] === 'level');
    // A limit arrow brakes the growth of its effect, so in a balancing loop that effect is what grows and levels off.
    const limited = balancing(lp) ? lp.links.find((l) => l.limit && kind[index.get(l.target)!] === 'level') : undefined;
    const source = balancing(lp) ? lp.links.find((l) => signOf(l) < 0 && kind[index.get(l.source)!] === 'level') : undefined;
    const pick = limited ? index.get(limited.target)! : source ? index.get(source.source)! : levels.reduce((b, i) => (through(i) > through(b) || (through(i) === through(b) && i < b) ? i : b));
    acc[pick] = true;
  }
  return acc;
}

/**
 * A simple choice's rate. Into a stock it is a share per time unit, so it slows with the model's pace (B-090); into a
 * level or auxiliary it is a share of a push and has no time in it. A rate set behind ƒx is exact and never scaled.
 */
export const linkRate = (link: CausalLink, targetKind: Kind, pace = 1): number =>
  link.rate ?? (targetKind === 'stock' ? STOCK_RATE[link.strength] / pace : (targetKind === 'level' ? LEVEL_RATE : AUX_RATE)[link.strength]);

/** A delay in time units: the simple choice stretched by the model's pace (B-090), or the exact time set behind ƒx. */
export const linkDelay = (link: CausalLink, pace = 1): number => Math.max(0, link.delayTime ?? DELAY_TIME[link.delay] * pace);

/**
 * How many times slower than the constants above a model's clock runs (B-090): its horizon over the horizon its pace
 * is set for, `meta.paceHorizon`; 1 when it states none, so new models, starters and reference cases run the clock
 * as written. "Slow down time" sets it when a loop reaches the edge of its scale early (`slowdownToFit` in pace.ts).
 * Every simple time constant scales with it (`LEVEL_TIME`, `DELAY_TIME`, `LOOP_CLOSURE_DELAY`, and `STOCK_RATE`
 * inversely), so the whole clock stretches together and a loop keeps its proportions.
 */
export const paceOf = (meta: ScenarioModel['meta']): number => (meta.paceHorizon ? clampHorizon(meta.horizon) / meta.paceHorizon : 1);
const clampHorizon = (h: number) => Math.max(4, Math.min(120, h || 24));

/** Beyond this a value only means "runs away"; capping it keeps the numbers (and the chart) finite. */
export const RUNAWAY = 1e9;

export const lower = (f: Factor) => (f.min === null ? -Infinity : f.min ?? 0);
/** No upper limit, unless the variable sets one or is an index, which tops out at 100 (null: no limit). */
export const upper = (f: Factor) => (f.max === null ? Infinity : f.max ?? (isIndex(f) ? INDEX_TOP : Infinity));

/**
 * A stock-and-flow simulation. Stocks accumulate: each cause adds (or, through an opposite link, removes) a
 * share of its value per time unit. Auxiliaries follow: each starts at its own value and moves with the
 * changes in its causes. Nothing is pulled back to where it started and nothing has a ceiling unless the
 * model sets one, so a reinforcing loop keeps growing until something in the model brakes it.
 *
 * A limit arrow (B-065) does not push: it multiplies the growth of its effect by the room its cause leaves,
 * 1 - x/K with x the cause within its range and K that range (for an index, 1 - cause/100), whatever its
 * direction. Growth is the positive change the other arrows make: a stock's or accumulating level's net flow, a
 * level's or auxiliary's displacement from its own value. A decline passes untouched, so a limit brakes and stops
 * growth but never pushes down; the logistic brake (Sterman, Business Dynamics, ch. 9) that turns a reinforcing
 * loop into an S-curve. Loops count it as opposite (`signOf`). A formula reads the cause by name instead.
 * A stock that a limit arrow leaves is a resource that gets used up and never drains back by itself (`depletable`, B-077).
 *
 * Delays are first-order: the effect sees a smoothed copy of the cause, starting empty. A loop of auxiliaries without a
 * stock or a delay gets `LOOP_CLOSURE_DELAY` on the link that closes it.
 * Integration is fourth-order Runge-Kutta.
 */
export function runStockFlow(model: ScenarioModel, options: StockFlowOptions = {}): SimulationResult {
  const { overrides = {}, nudges = [], loops = [], noLimits = false } = options;
  const dt = Math.max(0.05, Math.min(0.5, model.meta.dt || 0.1));
  const horizon = clampHorizon(model.meta.horizon);
  const pace = paceOf(model.meta);
  const steps = Math.round(horizon / dt);
  const factors = model.factors;
  const n = factors.length;
  const index = new Map(factors.map((f, i) => [f.id, i]));

  // A data variable (B-048) is its uploaded series, or its starting value without one: its causes play no part.
  const data = factors.map((f) => (isDataVariable(f) ? (f.data?.points ?? []) : null));
  const valid = model.links.filter((l) => index.has(l.source) && index.has(l.target) && l.source !== l.target);
  const links = valid.filter((l) => !data[index.get(l.target)!]);
  const incoming: CausalLink[][] = factors.map(() => []);
  for (const l of links) incoming[index.get(l.target)!].push(l);
  const kind = factors.map((f, i): Kind => (data[i] ? 'auxiliary' : kindOf(f, incoming[i].length > 0)));
  // Levels that hold their loop's time accumulate; every other level follows its causes at once (see `kindOf`).
  const accumulating = accumulators(factors, links, kind, index);

  const start = Float64Array.from(factors, (f) => {
    const v = overrides[f.id]?.initial ?? f.initial;
    return Math.min(upper(f), Math.max(lower(f), Number.isFinite(v) ? v : 0));
  });
  // An auxiliary follows the changes of its causes from the model's own values, so a strategy or scenario
  // that sets a cause differently moves it from the start. Its own level is its model value; a pulse shifts it.
  const reference = Float64Array.from(factors, (f) => Math.min(upper(f), Math.max(lower(f), Number.isFinite(f.initial) ? f.initial : 0)));
  const base = Float64Array.from(reference);
  // A hard clamp, kept on purpose (B-067): a soft saturation would reshape every curve before the prediction
  // baseline of B-071. The chart marks a variable held at its limit instead (`heldSpans` in limits.ts), so a
  // reinforcing loop that hits 100 is not read as a balancing plateau.
  // A series is read as it is, outside the variable's own limits too.
  const lo = Float64Array.from(factors, (f, i) => (noLimits || data[i]?.length ? -RUNAWAY : Math.max(-RUNAWAY, lower(f))));
  const hi = Float64Array.from(factors, (f, i) => (noLimits || data[i]?.length ? RUNAWAY : Math.min(RUNAWAY, upper(f))));
  // An index has a middle and a range; a cause is read against them by a level. A variable with a unit is
  // read as its change from its model value, as a share of its scale. Without limits they are read the same way.
  const index01 = factors.map((f) => isIndex(f) && Number.isFinite(lower(f)) && Number.isFinite(upper(f)));
  const middle = Float64Array.from(factors, (f, i) => (index01[i] ? (lower(f) + upper(f)) / 2 : INDEX_MIDDLE));
  const span = Float64Array.from(factors, (f, i) => (index01[i] ? Math.max(1e-9, upper(f) - lower(f)) / 100 : scaleOf(f) / 100));
  /**
   * A limit arrow (B-065) does not push: it leaves its effect room to grow, 1 - x/K with x the cause within its
   * range (from its minimum) and K that range, between 0 and 1. Its direction plays no part. A cause without a
   * finite range has no maximum to approach and leaves full room.
   */
  const ranged = factors.map((f) => Number.isFinite(lower(f)) && Number.isFinite(upper(f)) && upper(f) > lower(f));
  const room = (src: number, seen: number) =>
    ranged[src] ? Math.min(1, Math.max(0, 1 - (seen - lower(factors[src])) / (upper(factors[src]) - lower(factors[src])))) : 1;
  /** How far a cause sits from where it pushes nothing, in points of 100. */
  const push = (src: number, seen: number) => (seen - (index01[src] ? middle[src] : reference[src])) / span[src];
  /**
   * What a cause pours into a stock: a quantity with a unit as itself (10 clients a month add 10 clients), an
   * index as its distance from its middle, so a cause at rest leaves the stock at rest and one below the middle
   * drains it. An index without a ceiling has no middle, so it pours its distance from its own starting value, the
   * way a level reads it (B-079).
   */
  const noCeiling = factors.map((f, i) => isIndex(f) && !index01[i]);
  const pour = (src: number, seen: number) => (index01[src] ? seen - middle[src] : noCeiling[src] ? seen - reference[src] : seen);
  /**
   * A stock that a limit arrow leaves is a resource that gets used up (B-077), such as "Resource used up" in the
   * tragedy of the commons: use above normal draws it down and nothing gives it back unless an arrow says so. Into
   * such a stock an index cause pours only in its arrow's direction, from where it sits above its middle; below the
   * middle it pours nothing instead of refilling the resource. Sterman, Business Dynamics, ch. 9: a non-renewable
   * resource has an outflow driven by use and no inflow; regrowth is an arrow of its own.
   */
  const depletable = factors.map((f, i) => kind[i] === 'stock' && links.some((l) => l.limit && l.source === f.id));
  const pourInto = (i: number, src: number, seen: number) => (depletable[i] && index01[src] ? Math.max(0, seen - middle[src]) : pour(src, seen));

  // Per incoming link: source, signed rate as a fraction, and its delay slot (-1 when instant). A delay slot
  // knows the kind of variable it feeds, so it can start empty; a loop-closure slot starts full.
  type In = { src: number; gain: number; slot: number; limit: boolean };
  const delayed: { src: number; tau: number; into: Kind | 'loop' | 'limit' }[] = [];
  const inputs: In[][] = incoming.map((list, i) =>
    list.map((l) => {
      const tau = linkDelay(l, pace);
      const limit = l.limit === true;
      const slot = tau > 0 ? delayed.push({ src: index.get(l.source)!, tau, into: limit ? 'limit' : kind[i] }) - 1 : -1;
      return { src: index.get(l.source)!, gain: limit ? 0 : (l.polarity * linkRate(l, kind[i], pace)) / 100, slot, limit };
    }),
  );
  /**
   * The growth that is left after the limit arrows into `i`: a positive change is multiplied by the room of each
   * limit, a decline passes untouched (a limit stops growth, it does not push down). `seen` reads an input.
   */
  const limits = incoming.map((_, i) => inputs[i].filter((inp) => inp.limit));
  const limitGrowth = (i: number, growth: number, seen: (inp: In) => number) => {
    if (growth <= 0) return growth;
    for (const inp of limits[i]) growth *= room(inp.src, seen(inp));
    return growth;
  };

  // A level that does not accumulate is computed with the auxiliaries, from its own starting value (a strategy's
  // or scenario's included) plus the push of its causes. Its arrows keep the level's rates and its delayed arrows
  // start at the cause's middle, as set above.
  const follows = kind.map((k, i) => k === 'level' && !accumulating[i]);
  for (let i = 0; i < n; i++) if (follows[i]) kind[i] = 'auxiliary';

  // Auxiliaries in an order where each comes after the auxiliaries it reads instantly; the link that closes
  // a loop of auxiliaries gets the loop-closure delay instead.
  const auxOrder: number[] = [];
  {
    const state = new Uint8Array(n); // 0 new, 1 visiting, 2 done
    const visit = (i: number) => {
      state[i] = 1;
      for (const inp of inputs[i]) {
        if (inp.slot >= 0 || kind[inp.src] !== 'auxiliary') continue;
        if (state[inp.src] === 1) inp.slot = delayed.push({ src: inp.src, tau: LOOP_CLOSURE_DELAY * pace, into: 'loop' }) - 1;
        else if (state[inp.src] === 0) visit(inp.src);
      }
      state[i] = 2;
      auxOrder.push(i);
    };
    for (let i = 0; i < n; i++) if (kind[i] === 'auxiliary' && state[i] === 0) visit(i);
  }

  // An auxiliary with a valid formula computes from it; each name reads the cause as its arrow passes it on.
  const formulas: ({ ast: Node; slots: number[] } | null)[] = factors.map((f, i) => {
    if (kind[i] !== 'auxiliary' || data[i]) return null;
    const bound = bindFormula(model, f.id);
    if (!bound || !('ast' in bound)) return null;
    return { ast: bound.ast, slots: bound.sources.map((id) => incoming[i].findIndex((l) => l.source === id)) };
  });

  const value = Float64Array.from(start);
  // Stocks and levels carry their own value from step to step.
  const stocks = factors.map((_, i) => i).filter((i) => kind[i] === 'stock' || kind[i] === 'level');
  const nS = stocks.length;
  const nD = delayed.length;
  /**
   * A delayed arrow starts empty: nothing is under way through it yet, so it holds the value at which it passes
   * nothing on. Into a stock that is 0, or an index cause's middle; into a level, the cause's middle; into an auxiliary, the cause's model
   * value (a formula has no "nothing", so it starts from the model too). A strategy or scenario that sets the
   * cause differently therefore arrives after the delay. A loop-closure delay starts full, at its cause's value.
   */
  const empty = (j: number) => {
    const { src, into } = delayed[j];
    if (into === 'loop') return value[src];
    // A delayed limit is felt as it stands at the start, only later.
    if (into === 'limit') return reference[src];
    if (into === 'stock') return index01[src] ? middle[src] : noCeiling[src] ? reference[src] : 0;
    return into === 'level' && index01[src] ? middle[src] : reference[src];
  };
  const delay = Float64Array.from(delayed, (_, j) => empty(j));

  /**
   * Fills `v` (constants and stocks already set) with the auxiliaries, given the delay states. With `init`, an
   * auxiliary with a formula takes its formula's outcome as its own starting value and reference.
   */
  const clock: Clock = { time: 0, stepStart: 0, dt, horizon, seed: model.meta.seed };
  const streams = factors.map((f) => streamOf(f.id));
  const solveAux = (v: Float64Array, d: Float64Array, init = false) => {
    for (const i of auxOrder) {
      const seen = (inp: In) => (inp.slot >= 0 ? d[inp.slot] : v[inp.src]);
      let x: number;
      const formula = formulas[i];
      const series = data[i];
      if (series) {
        // A pulse shifts a data variable for good, as it shifts an auxiliary's own level.
        x = (seriesAt(series, clock.time) ?? start[i]) + base[i] - reference[i];
      } else if (formula) {
        clock.stream = streams[i];
        // A pulse shifts the formula's result for good, as it shifts an auxiliary's own level.
        x = evaluate(formula.ast, (k) => seen(inputs[i][formula.slots[k]]), clock) + base[i] - reference[i];
      } else if (follows[i]) {
        let g = 0;
        for (const inp of inputs[i]) if (!inp.limit) g += inp.gain * push(inp.src, seen(inp)) * span[i];
        x = start[i] + limitGrowth(i, g, seen) + base[i] - reference[i];
      } else {
        let g = 0;
        for (const inp of inputs[i]) if (!inp.limit) g += inp.gain * (seen(inp) - reference[inp.src]);
        x = base[i] + limitGrowth(i, g, seen);
      }
      v[i] = Math.min(hi[i], Math.max(lo[i], x));
      if (init && formula) start[i] = reference[i] = base[i] = v[i];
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
      const seen = (inp: In) => (inp.slot >= 0 ? d[inp.slot] : v[inp.src]);
      if (kind[i] === 'level') {
        for (const inp of inputs[i]) if (!inp.limit) flow += inp.gain * push(inp.src, seen(inp)) * span[i];
        flow /= LEVEL_TIME * pace;
      } else {
        for (const inp of inputs[i]) if (!inp.limit) flow += inp.gain * pourInto(i, inp.src, seen(inp));
      }
      flow = limitGrowth(i, flow, seen);
      // A stock or level at its limit takes no more in that direction.
      ds[k] = (s[k] <= lo[i] && flow < 0) || (s[k] >= hi[i] && flow > 0) ? 0 : flow;
    }
    for (let j = 0; j < nD; j++) dd[j] = (v[delayed[j].src] - d[j]) / delayed[j].tau;
  };

  // Starting values of formulas, repeated until they agree with each other (B-074): a delayed arrow out of a
  // formula starts from its outcome, and a loop of formulas, closed by a loop-closure delay that starts full,
  // starts where every formula equals its outcome on its causes, not from the start values stored on its cards.
  // A loop that never settles (a swing that does not damp) stops after a fixed number of passes.
  const previous = new Float64Array(n);
  for (let pass = 0; pass < INIT_PASSES; pass++) {
    previous.set(value);
    solveAux(value, delay, true);
    for (let j = 0; j < nD; j++) delay[j] = empty(j);
    let moved = 0;
    for (let i = 0; i < n; i++) moved = Math.max(moved, Math.abs(value[i] - previous[i]) / Math.max(1, Math.abs(value[i])));
    if (pass > 0 && moved < 1e-12) break;
  }

  const s = Float64Array.from(stocks, (i) => start[i]);
  const k1s = new Float64Array(nS), k2s = new Float64Array(nS), k3s = new Float64Array(nS), k4s = new Float64Array(nS);
  const k1d = new Float64Array(nD), k2d = new Float64Array(nD), k3d = new Float64Array(nD), k4d = new Float64Array(nD);
  const ts = new Float64Array(nS), td = new Float64Array(nD);

  const times: number[] = new Array(steps + 1);
  const values: Record<string, number[]> = Object.fromEntries(factors.map((f) => [f.id, new Array(steps + 1)]));
  // An arrow into a data variable carries nothing.
  const linkSignals: Record<string, number[]> = Object.fromEntries(
    valid.map((l) => [l.id, data[index.get(l.target)!] ? new Array(steps + 1).fill(0) : new Array(steps + 1)]),
  );
  const sorted = [...nudges].sort((a, b) => a.time - b.time);
  let cursor = 0;

  for (let step = 0; step <= steps; step++) {
    const t = step * dt;
    while (cursor < sorted.length && sorted[cursor].time <= t + 1e-6) {
      const nudge = sorted[cursor++];
      const i = index.get(nudge.factorId);
      if (i === undefined) continue;
      if (kind[i] === 'stock' || kind[i] === 'level') {
        const k = stocks.indexOf(i);
        s[k] = Math.min(hi[i], Math.max(lo[i], s[k] + nudge.delta));
      } else if (kind[i] === 'auxiliary') base[i] += nudge.delta;
      else value[i] = Math.min(hi[i], Math.max(lo[i], value[i] + nudge.delta));
    }

    for (let k = 0; k < nS; k++) value[stocks[k]] = s[k];
    clock.time = clock.stepStart = t;
    solveAux(value, delay);
    times[step] = Number(t.toFixed(4));
    for (let i = 0; i < n; i++) values[factors[i].id][step] = value[i];
    const seenNow = (inp: In) => (inp.slot >= 0 ? delay[inp.slot] : value[inp.src]);
    /** A push arrow's contribution before its effect's limits; a limit arrow's is set below. */
    const raw = (i: number, inp: In) => {
      const seen = seenNow(inp);
      if (inp.limit) return 0;
      if (kind[i] === 'stock') return inp.gain * pourInto(i, inp.src, seen);
      if (kind[i] === 'level' || follows[i]) return inp.gain * push(inp.src, seen) * span[i];
      return inp.gain * (seen - reference[inp.src]);
    };
    for (const l of links) {
      const i = index.get(l.target)!;
      const inp = inputs[i][incoming[i].indexOf(l)];
      const formula = formulas[i];
      if (!formula && limits[i].length) {
        // With limits, each push counts as far as the limits let it through; a limit counts as the growth it holds back.
        const growth = inputs[i].reduce((sum, q) => sum + raw(i, q), 0);
        const rooms = limits[i].map((q) => room(q.src, seenNow(q)));
        const all = rooms.reduce((x, y) => x * y, 1);
        if (growth <= 0) linkSignals[l.id][step] = raw(i, inp);
        else if (!inp.limit) linkSignals[l.id][step] = raw(i, inp) * all;
        else linkSignals[l.id][step] = growth * (all - rooms.reduce((x, y, j) => (limits[i][j] === inp ? x : x * y), 1));
      } else if (!formula) linkSignals[l.id][step] = raw(i, inp);
      else {
        // Into a formula: how much its outcome would differ if this cause were still at its model value.
        const k = incoming[i].indexOf(l);
        const read = (j: number) => {
          const q = inputs[i][formula.slots[j]];
          return q.slot >= 0 ? delay[q.slot] : value[q.src];
        };
        clock.stream = streams[i];
        const now = evaluate(formula.ast, read, clock);
        const without = evaluate(formula.ast, (j) => (formula.slots[j] === k ? reference[inp.src] : read(j)), clock);
        linkSignals[l.id][step] = now - without;
      }
    }
    if (step === steps) break;

    // Formulas read the moment each Runge-Kutta stage stands for.
    derivatives(s, delay, k1s, k1d);
    clock.time = t + dt / 2;
    for (let k = 0; k < nS; k++) ts[k] = s[k] + 0.5 * dt * k1s[k];
    for (let j = 0; j < nD; j++) td[j] = delay[j] + 0.5 * dt * k1d[j];
    derivatives(ts, td, k2s, k2d);
    for (let k = 0; k < nS; k++) ts[k] = s[k] + 0.5 * dt * k2s[k];
    for (let j = 0; j < nD; j++) td[j] = delay[j] + 0.5 * dt * k2d[j];
    derivatives(ts, td, k3s, k3d);
    for (let k = 0; k < nS; k++) ts[k] = s[k] + dt * k3s[k];
    for (let j = 0; j < nD; j++) td[j] = delay[j] + dt * k3d[j];
    clock.time = t + dt;
    derivatives(ts, td, k4s, k4d);
    for (let k = 0; k < nS; k++) {
      const i = stocks[k];
      s[k] = Math.min(hi[i], Math.max(lo[i], s[k] + (dt / 6) * (k1s[k] + 2 * k2s[k] + 2 * k3s[k] + k4s[k])));
    }
    for (let j = 0; j < nD; j++) {
      delay[j] = Math.max(-RUNAWAY, Math.min(RUNAWAY, delay[j] + (dt / 6) * (k1d[j] + 2 * k2d[j] + 2 * k3d[j] + k4d[j])));
    }
  }

  // Link scores over each step: forward at the start, backward after. A link's signal is its contribution:
  // to the value of an auxiliary, or to the net flow of a stock, so the two are scored the same way.
  const dominantLoopByStep: (string | null)[] = new Array(steps + 1).fill(null);
  const dominantLoopsByStep: string[][] = Array.from({ length: steps + 1 }, () => []);
  if (loops.length && steps > 0) {
    const score = new Map<string, number>();
    for (let step = 0; step <= steps; step++) {
      const [a, b] = step === 0 ? [0, 1] : [step - 1, step];
      for (let i = 0; i < n; i++) {
        if (incoming[i].length === 0) continue;
        const change = incoming[i].map((l) => linkSignals[l.id][b] - linkSignals[l.id][a]);
        const total = kind[i] === 'stock' || kind[i] === 'level' ? change.reduce((x, y) => x + y, 0) : values[factors[i].id][b] - values[factors[i].id][a];
        incoming[i].forEach((l, k) => score.set(l.id, Math.abs(total) > 1e-12 ? Math.abs(change[k] / total) * l.polarity : 0));
      }
      dominantLoopByStep[step] = dominantLoop(loops, score);
      dominantLoopsByStep[step] = dominantLoops(loops, score);
    }
  }
  return { times, values, linkSignals, dominantLoopByStep, dominantLoopsByStep };
}
