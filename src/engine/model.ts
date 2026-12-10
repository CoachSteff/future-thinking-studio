import {
  type CanvasNote,
  type CausalLink,
  type CriticalUncertainty,
  type DrivingForce,
  type Factor,
  FORCE_KINDS,
  type ForceKind,
  MAX_IMPACT,
  type FactorTint,
  MAX_SIGNPOSTS,
  QUADRANTS,
  type Scenario,
  type ScenarioMatrix,
  type ScenarioModel,
  type ScenarioOverride,
  type Signpost,
  STEEP,
  type SteepCategory,
  type WalkthroughStep,
} from './types';
import { MAX_FORMULA } from './formula';
import { MAX_SERIES_LABEL, normalizeSeries } from './series';

type Loose = Record<string, unknown>;
const TINT_IDS: FactorTint[] = ['none', 'blue', 'teal', 'green', 'yellow', 'amber', 'coral', 'pink', 'purple'];
const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** The largest value a file may hold; the engine's runaway cap is far below it anyway. */
const BIG = 1e12;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= BIG;

/** Keys that reach an object's prototype when assigned. Outside input never carries them, at any depth. */
export const UNSAFE_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
/** Far deeper than any model; anything below is dropped, so hostile nesting cannot exhaust the stack. */
const MAX_DEPTH = 32;

/** A copy of outside input without {@link UNSAFE_KEYS}, at every depth. */
function withoutUnsafeKeys(v: unknown, depth = 0): unknown {
  if (typeof v !== 'object' || v === null) return v;
  if (depth > MAX_DEPTH) return undefined;
  if (Array.isArray(v)) return v.map((x) => withoutUnsafeKeys(x, depth + 1));
  const out: Loose = {};
  for (const k of Object.keys(v)) if (!UNSAFE_KEYS.has(k)) out[k] = withoutUnsafeKeys((v as Loose)[k], depth + 1);
  return out;
}

/** JSON from outside, read without {@link UNSAFE_KEYS} at any depth. */
export const parseJson = (text: string): unknown => JSON.parse(text, (k, v) => (UNSAFE_KEYS.has(k) ? undefined : v));

/** An id from outside, or the fallback when it is missing or could reach a prototype once used as a key. */
const id = (v: unknown, fallback: string) => (typeof v === 'string' && v && !UNSAFE_KEYS.has(v) ? v : fallback);

/** The longest horizon the interface allows; a share link cannot ask the solver for more. */
export const MAX_HORIZON = 120;
const LETTERS = 2000;
/** More driving forces than a workshop wall holds; a file cannot ask for more. */
export const MAX_FORCES = 60;
const text = (v: unknown, fallback: string, max = LETTERS) => str(v, fallback).slice(0, max);

/**
 * Schema 1 stored every value on a 0..1 scale, optionally mapped onto a unit by a `quantity` (low..high).
 * Schema 2 stores real values: the unit's value where there was one, otherwise an index of 0..100.
 */
type V1Scale = { low: number; high: number; unit?: string; stock: boolean };
function v1Scale(q: unknown): V1Scale {
  if (!isObj(q) || typeof q.unit !== 'string' || num(q.low, 0) === num(q.high, 1)) return { low: 0, high: 100, stock: false };
  return { low: num(q.low, 0), high: num(q.high, 1), unit: q.unit.slice(0, 40), stock: q.kind === 'stock' };
}
const fromV1 = (scale: V1Scale, x: unknown, fallback: number) => scale.low + clamp01(num(x, fallback)) * (scale.high - scale.low);

/** A value as schema 2 has it: from a schema 1 file through its scale, otherwise as it is. */
type ToValue = (id: string, x: unknown, fallback: number) => number;

function override(o: unknown, id: string, value: ToValue): ScenarioOverride | null {
  if (!isObj(o)) return null;
  return o.initial === undefined ? {} : { initial: value(id, o.initial, NaN) };
}

function axis(a: unknown, value: ToValue): CriticalUncertainty | null {
  if (!isObj(a) || typeof a.factorId !== 'string') return null;
  return {
    factorId: a.factorId,
    lowLabel: text(a.lowLabel, '', 80),
    highLabel: text(a.highLabel, '', 80),
    low: value(a.factorId, a.low, 0.2),
    high: value(a.factorId, a.high, 0.8),
  };
}

function matrix(m: unknown, value: ToValue): ScenarioMatrix | undefined {
  if (!isObj(m)) return undefined;
  const x = axis(m.x, value);
  const y = axis(m.y, value);
  if (!x || !y) return undefined;
  const qs = isObj(m.scenarios) ? m.scenarios : {};
  const scenarios = Object.fromEntries(
    QUADRANTS.map((q) => {
      const c = isObj(qs[q]) ? qs[q] : {};
      const signposts = Array.isArray(c.signposts) ? c.signposts.slice(0, MAX_SIGNPOSTS).flatMap((s) => signpost(s)) : [];
      return [q, { name: text(c.name, '', 120), narrative: text(c.narrative, ''), ...(signposts.length ? { signposts } : {}) }];
    }),
  ) as ScenarioMatrix['scenarios'];
  return { x, y, scenarios };
}

export const MAX_SIGNPOST = 200;

/** A signpost from outside: its text, and a variable only together with a direction and a finite threshold. */
function signpost(s: unknown): Signpost[] {
  if (!isObj(s)) return [];
  const out: Signpost = { text: text(s.text, '', MAX_SIGNPOST) };
  if (typeof s.factorId === 'string' && !UNSAFE_KEYS.has(s.factorId) && finite(s.threshold)) {
    out.factorId = s.factorId;
    out.direction = s.direction === 'below' ? 'below' : 'above';
    out.threshold = s.threshold;
  }
  return [out];
}

/**
 * Removes references to variables that no longer exist or no longer play the part: a scenario axis needs an
 * exogenous variable, a strategy sets only policy variables, a walkthrough shows only existing variables and a
 * loop name belongs to a loop whose variables all exist. Run after every structural change and on every import.
 */
export function tidyReferences(model: ScenarioModel): ScenarioModel {
  const byId = new Map(model.factors.map((f) => [f.id, f]));
  const isExo = (id: string) => byId.get(id)?.role === 'external';
  const isLever = (id: string) => byId.get(id)?.role === 'lever';
  const m = model.scenarioMatrix;
  const matrixOk = m && m.x.factorId !== m.y.factorId && isExo(m.x.factorId) && isExo(m.y.factorId);
  const { scenarioMatrix: _drop, forces, ...rest } = model;
  // A signpost keeps its text when its variable goes; only the tie to the variable is dropped.
  const dangling = (sp: Signpost) => sp.factorId !== undefined && !byId.has(sp.factorId);
  const matrix =
    m && QUADRANTS.some((q) => m.scenarios[q].signposts?.some(dangling))
      ? {
          ...m,
          scenarios: Object.fromEntries(
            QUADRANTS.map((q) => {
              const c = m.scenarios[q];
              return [q, c.signposts ? { ...c, signposts: c.signposts.map((sp) => (dangling(sp) ? { text: sp.text } : sp)) } : c];
            }),
          ) as ScenarioMatrix['scenarios'],
        }
      : m;
  return {
    ...rest,
    ...(matrixOk ? { scenarioMatrix: matrix } : {}),
    // A force whose variable was deleted can be placed again.
    ...(forces?.length
      ? { forces: forces.map(({ factorId, ...f }) => (factorId && byId.has(factorId) ? { ...f, factorId } : f)) }
      : {}),
    scenarios: model.scenarios.map((s) => ({
      ...s,
      overrides: Object.fromEntries(Object.entries(s.overrides).filter(([id]) => isLever(id))),
    })),
    walkthrough: model.walkthrough.map((w) => ({ ...w, visibleFactorIds: w.visibleFactorIds.filter((id) => byId.has(id)) })),
    loopLabels: Object.fromEntries(Object.entries(model.loopLabels).filter(([key]) => key.split('>').every((id) => byId.has(id)))),
  };
}

/**
 * Turns anything read from a file or a share link into a valid model, or null when it is not a model at all.
 * Missing fields get defaults, unknown fields are dropped and links to variables that do not exist are dropped.
 * Never trust outside input.
 */
export function normalizeModel(input: unknown): ScenarioModel | null {
  const raw = withoutUnsafeKeys(input);
  if (!isObj(raw) || !Array.isArray(raw.factors) || !Array.isArray(raw.links)) return null;
  const meta = isObj(raw.meta) ? raw.meta : {};
  const seenFactors = new Set<string>();
  const v1 = raw.schemaVersion !== '2.0.0';
  const scales = new Map<string, V1Scale>();
  const value: ToValue = (id, x, fallback) => {
    if (v1) return fromV1(scales.get(id) ?? v1Scale(undefined), x, fallback);
    return finite(x) ? x : fallback;
  };

  const factors: Factor[] = raw.factors.flatMap((f, i): Factor[] => {
    if (!isObj(f) || typeof f.id !== 'string' || !f.id || UNSAFE_KEYS.has(f.id) || seenFactors.has(f.id)) return [];
    seenFactors.add(f.id);
    const pos = isObj(f.position) ? f.position : {};
    const role = f.role === 'lever' || f.role === 'external' ? f.role : 'dynamic';
    if (v1) scales.set(f.id, v1Scale(f.quantity));
    const scale = scales.get(f.id);
    const unit = v1 ? scale?.unit : typeof f.unit === 'string' && f.unit.trim() ? f.unit.trim().slice(0, 40) : undefined;
    const factor: Factor = {
      id: f.id,
      label: text(f.label, f.id, 200),
      role,
      tint: TINT_IDS.includes(f.tint as FactorTint) ? (f.tint as FactorTint) : 'none',
      initial: value(f.id, f.initial, v1 ? 0.5 : 50),
      inertia: Math.min(100, Math.max(0.4, num(f.inertia, 2))),
      position: { x: num(pos.x, 60 + (i % 4) * 240), y: num(pos.y, 60 + Math.floor(i / 4) * 160) },
      pinnedToChart: f.pinnedToChart === true,
    };
    if (typeof f.note === 'string') factor.note = f.note.slice(0, LETTERS);
    if (f.desirability === 1 || f.desirability === -1 || f.desirability === 0) factor.desirability = f.desirability;
    if (unit) factor.unit = unit;
    if (v1 ? scale?.stock : f.kind === 'stock') factor.kind = 'stock';
    else if (!v1 && f.kind === 'auxiliary') factor.kind = 'auxiliary';
    if (!v1 && f.min === null) factor.min = null;
    else if (!v1 && finite(f.min)) factor.min = f.min;
    if (!v1 && f.max === null) factor.max = null;
    else if (!v1 && finite(f.max)) factor.max = f.max;
    if (!v1 && typeof f.formula === 'string' && f.formula.trim()) factor.formula = f.formula.trim().slice(0, MAX_FORMULA);
    if (!v1 && isObj(f.data)) {
      const d = f.data;
      const label = (v: unknown) => str(v, '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_SERIES_LABEL);
      factor.data = { mode: d.mode === 'compare' ? 'compare' : 'follow', source: label(d.source), column: label(d.column) };
      if (d.showOnChart === true) factor.data.showOnChart = true;
      if (Array.isArray(d.points)) {
        const points = normalizeSeries(d.points.filter((p) => Array.isArray(p) && finite(p[0]) && finite(p[1])));
        if (points.length) factor.data.points = points;
      }
    }
    // A starting value outside its own limits starts at the limit.
    factor.initial = Math.min(factor.max ?? Infinity, Math.max(factor.min === null ? -Infinity : factor.min ?? 0, factor.initial));
    return [factor];
  });
  const ids = new Set(factors.map((f) => f.id));

  const seenLinks = new Set<string>();
  const seenLinkIds = new Set<string>();
  const links: CausalLink[] = raw.links.flatMap((l, i): CausalLink[] => {
    if (!isObj(l) || typeof l.source !== 'string' || typeof l.target !== 'string') return [];
    if (!ids.has(l.source) || !ids.has(l.target) || l.source === l.target) return [];
    const pair = `${l.source}\u0000${l.target}`;
    if (seenLinks.has(pair)) return [];
    seenLinks.add(pair);
    let linkId = id(l.id, `l${i + 1}`);
    if (seenLinkIds.has(linkId)) linkId = `${linkId}-${i + 1}`;
    seenLinkIds.add(linkId);
    const strength = l.strength === 'gentle' || l.strength === 'strong' ? l.strength : 'normal';
    const delay = l.delay === 'short' || l.delay === 'long' ? l.delay : 'instant';
    const link: CausalLink = {
      id: linkId,
      source: l.source,
      target: l.target,
      polarity: l.polarity === -1 ? -1 : 1,
      strength,
      delay,
      curvature: Math.max(-2, Math.min(2, num(l.curvature, 0.12))),
    };
    if (typeof l.skew === 'number' && Number.isFinite(l.skew)) link.skew = Math.max(-0.5, Math.min(0.5, l.skew));
    if (typeof l.sourcePort === 'string') link.sourcePort = l.sourcePort.slice(0, 20);
    if (typeof l.targetPort === 'string') link.targetPort = l.targetPort.slice(0, 20);
    if (typeof l.label === 'string') link.label = l.label.slice(0, 200);
    if (!v1 && finite(l.rate)) link.rate = Math.max(-10000, Math.min(10000, l.rate));
    if (!v1 && finite(l.delayTime)) link.delayTime = Math.max(0, Math.min(MAX_HORIZON, l.delayTime));
    if (l.limit === true) link.limit = true;
    return [link];
  });

  const notes: CanvasNote[] = (Array.isArray(raw.notes) ? raw.notes : []).flatMap((n, i): CanvasNote[] => {
    if (!isObj(n)) return [];
    const pos = isObj(n.position) ? n.position : {};
    return [
      {
        id: id(n.id, `n${i + 1}`),
        text: str(n.text, '').slice(0, 4000),
        position: { x: num(pos.x, 0), y: num(pos.y, 0) },
        width: Math.min(640, Math.max(120, num(n.width, 220))),
        ...(TINT_IDS.includes(n.tint as FactorTint) && n.tint !== 'none' ? { tint: n.tint as FactorTint } : {}),
      },
    ];
  });

  const seenForces = new Set<string>();
  const forces: DrivingForce[] = (Array.isArray(raw.forces) ? raw.forces : []).slice(0, MAX_FORCES).flatMap((f, i): DrivingForce[] => {
    if (!isObj(f)) return [];
    let forceId = id(f.id, `d${i + 1}`);
    if (seenForces.has(forceId)) forceId = `${forceId}-${i + 1}`;
    seenForces.add(forceId);
    const force: DrivingForce = {
      id: forceId,
      name: text(f.name, '', 120),
      category: STEEP.includes(f.category as SteepCategory) ? (f.category as SteepCategory) : 'social',
      kind: FORCE_KINDS.includes(f.kind as ForceKind) ? (f.kind as ForceKind) : 'uncertainty',
      impact: Math.max(1, Math.min(MAX_IMPACT, Math.round(num(f.impact, 3)))),
    };
    if (typeof f.factorId === 'string' && ids.has(f.factorId)) force.factorId = f.factorId;
    else if (TINT_IDS.includes(f.tint as FactorTint) && f.tint !== 'none') force.tint = f.tint as FactorTint;
    return [force];
  });

  const scenarios: Scenario[] = (Array.isArray(raw.scenarios) ? raw.scenarios : []).flatMap((s, i): Scenario[] => {
    if (!isObj(s)) return [];
    const overrides = isObj(s.overrides)
      ? Object.fromEntries(
          Object.entries(s.overrides).flatMap(([id, o]) => {
            const out = override(o, id, value);
            return out && out.initial !== undefined && Number.isFinite(out.initial) ? [[id, out]] : [];
          }),
        )
      : {};
    return [
      {
        id: id(s.id, `s${i + 1}`),
        name: text(s.name, `Strategy ${i + 1}`, 120),
        ...(typeof s.description === 'string' ? { description: s.description.slice(0, LETTERS) } : {}),
        colorIndex: Math.max(0, Math.round(num(s.colorIndex, i))),
        overrides,
      },
    ];
  });

  const walkthrough: WalkthroughStep[] = (Array.isArray(raw.walkthrough) ? raw.walkthrough : []).flatMap((w, i): WalkthroughStep[] => {
    if (!isObj(w)) return [];
    return [
      {
        id: id(w.id, `w${i + 1}`),
        title: text(w.title, '', 200),
        note: text(w.note, ''),
        visibleFactorIds: Array.isArray(w.visibleFactorIds) ? w.visibleFactorIds.filter((id): id is string => typeof id === 'string') : [],
      },
    ];
  });

  const loopLabels = isObj(raw.loopLabels)
    ? Object.fromEntries(Object.entries(raw.loopLabels).flatMap(([k, v]) => (typeof v === 'string' && v ? [[k, v.slice(0, 120)]] : [])))
    : {};

  const optional = (key: 'category' | 'author' | 'question' | 'boundary') =>
    typeof meta[key] === 'string' ? { [key]: (meta[key] as string).slice(0, LETTERS) } : {};
  const scenarioMatrix = matrix(raw.scenarioMatrix, value);

  return tidyReferences({
    schemaVersion: '2.0.0',
    meta: {
      id: text(meta.id, 'imported', 200),
      title: text(meta.title, 'Untitled model', 200),
      description: text(meta.description, ''),
      ...optional('category'),
      ...optional('author'),
      timeUnit: text(meta.timeUnit, 'Months', 40),
      horizon: Math.max(4, Math.min(MAX_HORIZON, num(meta.horizon, 24))),
      dt: Math.min(0.5, Math.max(0.05, num(meta.dt, 0.1))),
      ...(meta.isCustomTemplate === true ? { isCustomTemplate: true } : {}),
      engine: 'stock-flow',
      ...optional('question'),
      ...optional('boundary'),
      ...(typeof meta.paceHorizon === 'number' && Number.isFinite(meta.paceHorizon) ? { paceHorizon: Math.max(0.1, Math.min(MAX_HORIZON, meta.paceHorizon)) } : {}),
      ...(Number.isInteger(meta.seed) && (meta.seed as number) >= 0 && (meta.seed as number) < 2 ** 32 ? { seed: meta.seed as number } : {}),
    },
    factors,
    links,
    ...(notes.length > 0 ? { notes } : {}),
    ...(forces.length > 0 ? { forces } : {}),
    loopLabels,
    scenarios: scenarios.length > 0 ? scenarios : [{ id: 'baseline', name: 'Baseline', colorIndex: 0, overrides: {} }],
    ...(scenarioMatrix ? { scenarioMatrix } : {}),
    walkthrough,
  });
}
