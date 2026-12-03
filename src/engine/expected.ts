import { measure } from './conformance';
import { dominanceSegments } from './dominance';
import { scaleOf } from './quantity';
import { REFERENCE_CASES } from './referenceModes';
import { classifyShape, type Shape, shapeCurve, shapeVerdict, type ShapeVerdict } from './shape';
import { signOf, type ArchetypeRole, type ArchetypeType, type DetectedArchetype, type DetectedLoop, type ScenarioModel, type SimulationResult } from './types';

/**
 * The textbook curve of each archetype (its reference mode, see `referenceModes.ts`), as one of the prediction shapes,
 * read on the variable that carries it.
 */
export const ARCHETYPE_SHAPE: Record<ArchetypeType, Shape> = {
  'balancing-with-delay': 'oscillation',
  'limits-to-growth': 's-curve',
  'fixes-that-fail': 'fall-rise',
  'shifting-the-burden': 'fall-rise',
  'eroding-goals': 'fall',
  escalation: 'exponential-rise',
  'success-to-the-successful': 'rise',
  'tragedy-of-the-commons': 'rise-fall',
  'growth-and-underinvestment': 's-curve',
  'accidental-adversaries': 'rise-fall',
};

/**
 * The variables of the archetype's reference case (B-062) that play the carrier's part: their criteria, the ones that
 * need no other variable, judge whether the run follows the textbook curve. Escalation is symmetric, so party B's
 * criteria hold for party A too.
 */
export const CASE_CARRIERS: Record<ArchetypeType, string[]> = {
  'balancing-with-delay': ['state'],
  'limits-to-growth': ['performance'],
  'fixes-that-fail': ['symptom'],
  'shifting-the-burden': ['symptom'],
  'eroding-goals': ['goal'],
  escalation: ['actA', 'actB'],
  'success-to-the-successful': ['succA'],
  'tragedy-of-the-commons': ['gainA'],
  'growth-and-underinvestment': ['demand'],
  'accidental-adversaries': ['succA'],
};

/** The reference case's criteria for the carrier, moved onto `factorId`. Criteria against a goal or another variable are left out. */
export function carrierCriteria(type: ArchetypeType, factorId: string) {
  const c = REFERENCE_CASES.find((x) => x.archetype === type);
  return (c?.criteria ?? [])
    .filter((cr) => CASE_CARRIERS[type].includes(cr.variable) && cr.kind !== 'overshoot' && cr.kind !== 'finalNearGoal' && cr.kind !== 'endsBelow')
    .map((cr) => ({ ...cr, variable: factorId }));
}

/** The loop that has to take over for the textbook curve to appear: the limit, the side effect, the hostility. */
const TURN_ROLE: Record<ArchetypeType, ArchetypeRole[]> = {
  'balancing-with-delay': ['b'],
  'limits-to-growth': ['b'],
  'fixes-that-fail': ['r'],
  'shifting-the-burden': ['side', 'slow'],
  'eroding-goals': ['goal'],
  escalation: ['spiral'],
  'success-to-the-successful': ['partyA'],
  'tragedy-of-the-commons': ['depleteA'],
  'growth-and-underinvestment': ['b'],
  'accidental-adversaries': ['hostility'],
};

/**
 * The variable whose curve carries the archetype's reference mode, from the loops that fill its roles (never from
 * names or ids). With a run, success to the successful reads the party that ends ahead, since either can win.
 */
export function carrierOf(model: ScenarioModel, loops: DetectedLoop[], a: DetectedArchetype, result?: SimulationResult): string | undefined {
  const loop = (role: ArchetypeRole) => loops.find((l) => l.key === a.roles[role]);
  const link = (l: DetectedLoop, from?: string, to?: string) =>
    l.linkIds.map((id) => model.links.find((x) => x.id === id)!).find((x) => x && (from === undefined || x.source === from) && (to === undefined || x.target === to));
  const shared = (x?: DetectedLoop, y?: DetectedLoop) => (x && y ? x.factorIds.filter((id) => y.factorIds.includes(id)) : []);
  const isStock = (id: string) => model.factors.find((f) => f.id === id)?.kind === 'stock';

  switch (a.type) {
    case 'balancing-with-delay': {
      // The state the loop corrects: a stock in the loop, else the variable read against the goal (the opposite arrow).
      const b = loop('b');
      if (!b) return undefined;
      const opposite = b.linkIds.map((id) => model.links.find((x) => x.id === id)).find((x) => x && signOf(x) === -1);
      return b.factorIds.find(isStock) ?? opposite?.source ?? b.factorIds[0];
    }
    case 'limits-to-growth':
    case 'growth-and-underinvestment':
      // What grows and is limited: where the growth engine meets the limit.
      return shared(loop('r'), loop('b'))[0];
    case 'shifting-the-burden':
      // The problem symptom both solutions act on.
      return shared(loop('fast'), loop('slow'))[0];
    case 'fixes-that-fail': {
      // The symptom: where the side effect comes back into the fix's loop from outside it.
      const b = loop('b');
      const r = loop('r');
      if (!b || !r) return undefined;
      return b.factorIds.find((id) => {
        const into = link(r, undefined, id);
        return into && !b.factorIds.includes(into.source);
      }) ?? shared(b, r).find(isStock) ?? shared(b, r)[0];
    }
    case 'eroding-goals': {
      // The goal: the variable of the goal loop that feeds the gap both loops share.
      const goal = loop('goal');
      const gap = shared(goal, loop('correction'))[0];
      if (!goal || !gap) return undefined;
      return link(goal, undefined, gap)?.source;
    }
    case 'escalation': {
      // Party A's activity: the variable whose move leaves its own loop and becomes the other's threat.
      const partyA = loop('partyA');
      const spiral = loop('spiral');
      if (!partyA) return undefined;
      if (spiral) return partyA.factorIds.find((id) => { const out = link(spiral, id); return out && !partyA.factorIds.includes(out.target); });
      // The figure-eight: the variable furthest round the loop from the one both parties share.
      const common = shared(partyA, loop('partyB'))[0];
      const i = partyA.factorIds.indexOf(common);
      return i < 0 ? undefined : partyA.factorIds[(i + Math.floor(partyA.factorIds.length / 2)) % partyA.factorIds.length];
    }
    case 'success-to-the-successful': {
      // Each party's success: what feeds the allocation both loops share.
      const [x, y] = [loop('partyA'), loop('partyB')];
      const common = shared(x, y)[0];
      const success = [x, y].map((l) => (l ? link(l, undefined, common)?.source : undefined)).filter((id): id is string => !!id);
      if (!result || success.length < 2) return success[0];
      const end = (id: string) => (result.values[id]?.at(-1) ?? 0) / scaleOf(model.factors.find((f) => f.id === id)!);
      return end(success[1]) > end(success[0]) + 1e-9 ? success[1] : success[0];
    }
    case 'tragedy-of-the-commons': {
      // User A's gain: on its growth loop, off the loop through the shared resource.
      const growth = loop('growthA');
      const deplete = loop('depleteA');
      return growth?.factorIds.find((id) => !deplete?.factorIds.includes(id)) ?? shared(growth, deplete)[0];
    }
    case 'accidental-adversaries':
      // Partner A's success: where its own fix meets the partnership.
      return shared(loop('fixA'), loop('partnership'))[0];
  }
}

/**
 * The textbook curve as [time 0..1, value 0..1] points from `start` (a share of the variable's scale): the prediction
 * shapes, except where the archetype's reference mode says more than the shape. A delayed balancing loop settles on
 * a new level after it swings; a fix that fails brings the symptom back worse than before.
 */
export function referenceCurve(type: ArchetypeType, start: number, points = 60): Array<[number, number]> {
  const room = (dir: 1 | -1) => (dir > 0 ? Math.min(0.95, start + 0.28) - start : start - Math.max(0.05, start - 0.28));
  if (type === 'balancing-with-delay') {
    const up = room(1);
    return Array.from({ length: points + 1 }, (_, i) => {
      const u = i / points;
      return [u, start + up * (1 - Math.exp(-3 * u) * Math.cos(4 * Math.PI * u))];
    });
  }
  if (type === 'fixes-that-fail') {
    const d = Math.min(room(-1), room(1)) * 0.8;
    // Down to a dip at a third of the run, then back past the start.
    return Array.from({ length: points + 1 }, (_, i) => {
      const u = i / points;
      return [u, start - d * Math.sin(1.5 * Math.PI * u)];
    });
  }
  return shapeCurve(ARCHETYPE_SHAPE[type], start, points);
}

export interface Expected {
  archetype: DetectedArchetype;
  factorId: string;
  shape: Shape;
  /** The textbook curve on the carrier's 0..1 share. */
  curve: Array<[number, number]>;
  /** The simulated shape of the carrier. */
  actual: Shape;
  verdict: ShapeVerdict;
  /** When the run does not follow the curve: why, read from loop dominance. */
  why?: Why;
}

export type Why =
  /** Nothing moves: no loop gets to act. */
  | { kind: 'flat' }
  /** The loop that should take over never dominates. `delayed`: it holds a // delay. */
  | { kind: 'never'; turn: string; dominant?: string; delayed: boolean }
  /** It takes over, but only late in the run. */
  | { kind: 'late'; turn: string; dominant?: string; at: number }
  /** It takes over so early that the first part of the curve never shows (only where the curve has a turn). */
  | { kind: 'early'; turn: string; at: number }
  /** It takes over, but its // delay makes it act late, so the curve runs past and swings back. */
  | { kind: 'overshoot'; turn: string; at: number }
  /** It does take over: the curve's size and timing come from the strengths and delays. */
  | { kind: 'weak'; turn: string; at: number; delayed: boolean };

/** The archetypes whose curve turns once another loop takes over; in the others the turn loop drives from the start. */
const TURNS: ArchetypeType[] = ['limits-to-growth', 'fixes-that-fail', 'shifting-the-burden', 'tragedy-of-the-commons', 'growth-and-underinvestment', 'accidental-adversaries'];
const SWINGS: Shape[] = ['rise-fall', 'fall-rise', 'oscillation'];

/**
 * The expected curve of one detected archetype on its carrier, compared with the run: the same shape, the same
 * direction, or a different one, and, when it differs, which loop or delay makes it differ.
 */
export function expectedFor(
  model: ScenarioModel,
  loops: DetectedLoop[],
  a: DetectedArchetype,
  result: SimulationResult,
  flat = false,
  /** The step the run is read from: where its first disturbance falls. */
  from = 0,
): Expected | undefined {
  const factorId = carrierOf(model, loops, a, result);
  const f = model.factors.find((x) => x.id === factorId);
  const series = factorId ? result.values[factorId] : undefined;
  if (!f || !series?.length) return undefined;
  const share = series.map((v) => v / scaleOf(f));
  const shape = ARCHETYPE_SHAPE[a.type];
  const start = Math.max(0, Math.min(from, series.length - 3));
  const actual = classifyShape(share.slice(start));
  // The textbook criteria decide a match; the shape only says whether a miss still moves the same way.
  const criteria = carrierCriteria(a.type, f.id);
  const follows = criteria.length > 0 && criteria.every((cr) => measure(cr, result, start, model.factors, [f.id]).pass);
  const verdict: ShapeVerdict = follows ? 'match' : shapeVerdict(shape, actual) === 'miss' ? 'miss' : 'direction';
  const expected: Expected = { archetype: a, factorId: f.id, shape, curve: referenceCurve(a.type, share[0]), actual, verdict };
  if (verdict === 'match') return expected;
  if (flat) return { ...expected, why: { kind: 'flat' } };

  const turn = TURN_ROLE[a.type].map((r) => loops.find((l) => l.key === a.roles[r])).find((l) => !!l);
  if (!turn) return expected;
  const segments = dominanceSegments(result);
  const length = (key: string | null) => segments.filter((s) => s.keys.includes(key ?? '')).reduce((t, s) => t + s.to - s.from, 0);
  const others = Array.from(new Set(segments.flatMap((s) => s.keys))).filter((k) => k !== turn.key);
  const dominant = others.sort((x, y) => length(y) - length(x))[0];
  const first = segments.find((s) => s.keys.includes(turn.key));
  const t0 = result.times[start] ?? 0;
  const span = (result.times.at(-1) ?? model.meta.horizon) - t0;
  if (!first) return { ...expected, why: { kind: 'never', turn: turn.key, dominant, delayed: turn.hasDelay } };
  const at = first.from;
  if (at - t0 > span * 0.6) return { ...expected, why: { kind: 'late', turn: turn.key, dominant, at } };
  if (TURNS.includes(a.type) && at - t0 < span * 0.2) return { ...expected, why: { kind: 'early', turn: turn.key, at } };
  if (turn.hasDelay && SWINGS.includes(actual) && !SWINGS.includes(shape)) return { ...expected, why: { kind: 'overshoot', turn: turn.key, at } };
  return { ...expected, why: { kind: 'weak', turn: turn.key, at, delayed: turn.hasDelay } };
}
