import type {
  CausalLink,
  DetectedLoop,
  LinkDelay,
  LinkStrength,
  LiveNudge,
  ScenarioModel,
  ScenarioOverride,
  SimulationResult,
} from './types';

export const STRENGTH_WEIGHT: Record<LinkStrength, number> = {
  gentle: 0.42,
  normal: 0.85,
  strong: 1.4,
};

export const DELAY_TAU: Record<LinkDelay, number> = {
  instant: 0,
  short: 2.2,
  long: 5.5,
};

const SENSITIVITY_K = 3.2;

export function clamp01(v: number): number {
  return Math.max(0.01, Math.min(0.99, v));
}

function sigmoid(z: number): number {
  if (z > 20) return 1 - 1e-9;
  if (z < -20) return 1e-9;
  return 1 / (1 + Math.exp(-z));
}

function logit(p: number): number {
  const c = Math.max(0.02, Math.min(0.98, p));
  return Math.log(c / (1 - c));
}

export interface RunOptions {
  overrides?: Record<string, ScenarioOverride>;
  nudges?: LiveNudge[];
  loops?: DetectedLoop[];
}

/**
 * Runs a bounded continuous 4th-order Runge-Kutta (RK4) System Dynamics simulation.
 * Every Gear 1 factor compiles to a real bounded Stock x_i in (0, 1) with
 * exponential delay stocks (SMTH1) on delayed links so overshoot, S-curves,
 * and oscillations emerge truthfully without numerical blowups.
 */
export function runSimulation(
  model: ScenarioModel,
  options: RunOptions = {}
): SimulationResult {
  const { overrides = {}, nudges = [], loops = [] } = options;
  const dt = Math.max(0.05, Math.min(0.5, model.meta.dt || 0.1));
  const horizon = Math.max(4, Math.min(120, model.meta.horizon || 24));
  const steps = Math.round(horizon / dt);

  const factors = model.factors;
  const links = model.links;
  const nF = factors.length;

  const factorIdx = new Map<string, number>();
  factors.forEach((f, idx) => factorIdx.set(f.id, idx));

  // Initial stocks & baseline references
  const x = new Float64Array(nF);
  const xBase = new Float64Array(nF);
  const bias = new Float64Array(nF);
  const inertia = new Float64Array(nF);
  const isFixed = new Uint8Array(nF);

  factors.forEach((f, i) => {
    const ov = overrides[f.id];
    const initVal = clamp01(ov?.initial ?? f.initial);
    x[i] = initVal;
    xBase[i] = clamp01(f.initial);
    bias[i] = ov?.bias ?? 0;
    inertia[i] = Math.max(0.4, f.inertia || 2.0);
    isFixed[i] = f.role === 'lever' || f.role === 'external' ? 1 : 0;
  });

  // Incoming links per factor + delay state vector (1st-order exponential pipeline per delayed link)
  const incoming: CausalLink[][] = Array.from({ length: nF }, () => []);
  const delayedLinks: Array<{ link: CausalLink; srcIdx: number; tau: number }> = [];
  const delayIdxByLinkId = new Map<string, number>();

  for (const link of links) {
    const sIdx = factorIdx.get(link.source);
    const tIdx = factorIdx.get(link.target);
    if (sIdx === undefined || tIdx === undefined) continue;
    incoming[tIdx].push(link);
    const tau = DELAY_TAU[link.delay];
    if (tau > 0) {
      delayIdxByLinkId.set(link.id, delayedLinks.length);
      delayedLinks.push({ link, srcIdx: sIdx, tau });
    }
  }

  // Flat per-factor arrays of the incoming links, so the RK4 inner loop does no map lookups.
  const inSrc = incoming.map((inc) => Int32Array.from(inc, (l) => factorIdx.get(l.source)!));
  const inDelay = incoming.map((inc) => Int32Array.from(inc, (l) => delayIdxByLinkId.get(l.id) ?? -1));
  const inGain = incoming.map((inc) => Float64Array.from(inc, (l) => l.polarity * STRENGTH_WEIGHT[l.strength]));

  const nD = delayedLinks.length;
  const dState = new Float64Array(nD);
  for (let d = 0; d < nD; d++) {
    dState[d] = x[delayedLinks[d].srcIdx];
  }

  // Output arrays
  const times: number[] = new Array(steps + 1);
  const values: Record<string, number[]> = {};
  const linkSignals: Record<string, number[]> = {};
  const dominantLoopByStep: Array<string | null> = new Array(steps + 1);

  for (const f of factors) values[f.id] = new Array(steps + 1);
  for (const l of links) linkSignals[l.id] = new Array(steps + 1);

  // Sort nudges by time
  const sortedNudges = [...nudges].sort((a, b) => a.time - b.time);
  let nudgeCursor = 0;

  // Derivative evaluator (pure function of state vectors)
  const computeDerivatives = (
    curX: Float64Array,
    curD: Float64Array,
    outDx: Float64Array,
    outDd: Float64Array
  ) => {
    for (let i = 0; i < nF; i++) {
      if (isFixed[i] === 1 && incoming[i].length === 0) {
        outDx[i] = 0;
        continue;
      }
      const src = inSrc[i];
      const del = inDelay[i];
      const gain = inGain[i];
      let netDrive = bias[i];
      for (let k = 0; k < src.length; k++) {
        const perceived = del[k] >= 0 ? curD[del[k]] : curX[src[k]];
        // Deviation from neutral reference 0.5 drives target smoothly
        netDrive += gain[k] * (perceived - 0.5);
      }
      const target = sigmoid(SENSITIVITY_K * netDrive + logit(xBase[i]));
      outDx[i] = (target - curX[i]) / inertia[i];
    }

    for (let d = 0; d < nD; d++) {
      const { srcIdx, tau } = delayedLinks[d];
      outDd[d] = (curX[srcIdx] - curD[d]) / tau;
    }
  };

  // Scratch buffers for RK4
  const k1x = new Float64Array(nF);
  const k2x = new Float64Array(nF);
  const k3x = new Float64Array(nF);
  const k4x = new Float64Array(nF);
  const k1d = new Float64Array(nD);
  const k2d = new Float64Array(nD);
  const k3d = new Float64Array(nD);
  const k4d = new Float64Array(nD);
  const tmpX = new Float64Array(nF);
  const tmpD = new Float64Array(nD);

  const recordStep = (step: number, t: number) => {
    times[step] = Number(t.toFixed(4));
    for (let i = 0; i < nF; i++) {
      values[factors[i].id][step] = clamp01(x[i]);
    }
    const signalNow = new Map<string, number>();
    for (const link of links) {
      const sIdx = factorIdx.get(link.source);
      if (sIdx === undefined) continue;
      const dIdx = delayIdxByLinkId.get(link.id);
      const perceived = dIdx !== undefined ? dState[dIdx] : x[sIdx];
      const sig = link.polarity * STRENGTH_WEIGHT[link.strength] * (perceived - 0.5);
      linkSignals[link.id][step] = sig;
      signalNow.set(link.id, Math.abs(sig));
    }

    // Instantaneous loop dominance proxy (product of edge sensitivities & logistic slope)
    if (loops.length === 0) {
      dominantLoopByStep[step] = null;
    } else {
      let bestKey: string | null = null;
      let bestScore = -1;
      let bestActivity = 0;
      for (const loop of loops) {
        const n = Math.max(1, loop.linkIds.length);
        let score = 0;
        let logProduct = 0;
        for (const lid of loop.linkIds) {
          const s = signalNow.get(lid) ?? 0;
          score += s;
          logProduct += Math.log(0.25 + s);
        }
        // Geometric mean per link, so a loop's length does not change its score; weighted by average activity.
        const activity = score / n;
        const combined = Math.exp(logProduct / n) * (0.4 + activity);
        if (combined > bestScore) {
          bestScore = combined;
          bestKey = loop.key;
          bestActivity = activity;
        }
      }
      // A system resting at its reference levels has no dominant loop.
      dominantLoopByStep[step] = bestActivity > 0.005 ? bestKey : null;
    }
  };

  for (let step = 0; step <= steps; step++) {
    const t = step * dt;

    // Apply any nudges scheduled at or before t
    while (nudgeCursor < sortedNudges.length && sortedNudges[nudgeCursor].time <= t + 1e-6) {
      const n = sortedNudges[nudgeCursor++];
      const idx = factorIdx.get(n.factorId);
      if (idx !== undefined) {
        x[idx] = clamp01(x[idx] + n.delta);
      }
    }

    recordStep(step, t);
    if (step === steps) break;

    // RK4 step
    computeDerivatives(x, dState, k1x, k1d);

    for (let i = 0; i < nF; i++) tmpX[i] = clamp01(x[i] + 0.5 * dt * k1x[i]);
    for (let d = 0; d < nD; d++) tmpD[d] = clamp01(dState[d] + 0.5 * dt * k1d[d]);
    computeDerivatives(tmpX, tmpD, k2x, k2d);

    for (let i = 0; i < nF; i++) tmpX[i] = clamp01(x[i] + 0.5 * dt * k2x[i]);
    for (let d = 0; d < nD; d++) tmpD[d] = clamp01(dState[d] + 0.5 * dt * k2d[d]);
    computeDerivatives(tmpX, tmpD, k3x, k3d);

    for (let i = 0; i < nF; i++) tmpX[i] = clamp01(x[i] + dt * k3x[i]);
    for (let d = 0; d < nD; d++) tmpD[d] = clamp01(dState[d] + dt * k3d[d]);
    computeDerivatives(tmpX, tmpD, k4x, k4d);

    for (let i = 0; i < nF; i++) {
      x[i] = clamp01(x[i] + (dt / 6) * (k1x[i] + 2 * k2x[i] + 2 * k3x[i] + k4x[i]));
    }
    for (let d = 0; d < nD; d++) {
      dState[d] = clamp01(
        dState[d] + (dt / 6) * (k1d[d] + 2 * k2d[d] + 2 * k3d[d] + k4d[d])
      );
    }
  }

  return { times, values, linkSignals, dominantLoopByStep };
}
