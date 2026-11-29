import {
  type CanvasNote,
  type CausalLink,
  type CriticalUncertainty,
  type Factor,
  type FactorQuantity,
  type FactorTint,
  QUADRANTS,
  type Scenario,
  type ScenarioMatrix,
  type ScenarioModel,
  type ScenarioOverride,
  type WalkthroughStep,
} from './types';

type Loose = Record<string, unknown>;
const TINT_IDS: FactorTint[] = ['none', 'blue', 'teal', 'green', 'yellow', 'amber', 'coral', 'pink', 'purple'];
const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** The longest horizon the interface allows; a share link cannot ask the solver for more. */
export const MAX_HORIZON = 120;
const LETTERS = 2000;
const text = (v: unknown, fallback: string, max = LETTERS) => str(v, fallback).slice(0, max);

function quantity(q: unknown): FactorQuantity | undefined {
  if (!isObj(q) || typeof q.unit !== 'string') return undefined;
  const low = num(q.low, 0);
  const high = num(q.high, 1);
  if (low === high) return undefined;
  return {
    unit: q.unit.slice(0, 40),
    low,
    high,
    kind: q.kind === 'stock' ? 'stock' : 'level',
    ...(typeof q.decimals === 'number' ? { decimals: Math.max(0, Math.min(4, Math.round(num(q.decimals, 0)))) } : {}),
  };
}

function override(o: unknown): ScenarioOverride | null {
  if (!isObj(o)) return null;
  const out: ScenarioOverride = {};
  if (typeof o.initial === 'number' && Number.isFinite(o.initial)) out.initial = clamp01(o.initial);
  if (typeof o.bias === 'number' && Number.isFinite(o.bias)) out.bias = Math.max(-0.5, Math.min(0.5, o.bias));
  return out;
}

function axis(a: unknown): CriticalUncertainty | null {
  if (!isObj(a) || typeof a.factorId !== 'string') return null;
  return {
    factorId: a.factorId,
    lowLabel: text(a.lowLabel, '', 80),
    highLabel: text(a.highLabel, '', 80),
    low: clamp01(num(a.low, 0.2)),
    high: clamp01(num(a.high, 0.8)),
  };
}

function matrix(m: unknown): ScenarioMatrix | undefined {
  if (!isObj(m)) return undefined;
  const x = axis(m.x);
  const y = axis(m.y);
  if (!x || !y) return undefined;
  const qs = isObj(m.scenarios) ? m.scenarios : {};
  const scenarios = Object.fromEntries(
    QUADRANTS.map((q) => {
      const c = isObj(qs[q]) ? qs[q] : {};
      return [q, { name: text(c.name, '', 120), narrative: text(c.narrative, '') }];
    }),
  ) as ScenarioMatrix['scenarios'];
  return { x, y, scenarios };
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
  const { scenarioMatrix: _drop, ...rest } = model;
  return {
    ...rest,
    ...(matrixOk ? { scenarioMatrix: m } : {}),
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
export function normalizeModel(raw: unknown): ScenarioModel | null {
  if (!isObj(raw) || !Array.isArray(raw.factors) || !Array.isArray(raw.links)) return null;
  const meta = isObj(raw.meta) ? raw.meta : {};
  const seenFactors = new Set<string>();

  const factors: Factor[] = raw.factors.flatMap((f, i): Factor[] => {
    if (!isObj(f) || typeof f.id !== 'string' || !f.id || seenFactors.has(f.id)) return [];
    seenFactors.add(f.id);
    const pos = isObj(f.position) ? f.position : {};
    const role = f.role === 'lever' || f.role === 'external' ? f.role : 'dynamic';
    const q = quantity(f.quantity);
    const factor: Factor = {
      id: f.id,
      label: text(f.label, f.id, 200),
      role,
      tint: TINT_IDS.includes(f.tint as FactorTint) ? (f.tint as FactorTint) : 'none',
      initial: clamp01(num(f.initial, 0.5)),
      inertia: Math.min(100, Math.max(0.4, num(f.inertia, 2))),
      position: { x: num(pos.x, 60 + (i % 4) * 240), y: num(pos.y, 60 + Math.floor(i / 4) * 160) },
      pinnedToChart: f.pinnedToChart === true,
    };
    if (typeof f.note === 'string') factor.note = f.note.slice(0, LETTERS);
    if (f.desirability === 1 || f.desirability === -1 || f.desirability === 0) factor.desirability = f.desirability;
    if (q) factor.quantity = q;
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
    let id = str(l.id, `l${i + 1}`) || `l${i + 1}`;
    if (seenLinkIds.has(id)) id = `${id}-${i + 1}`;
    seenLinkIds.add(id);
    const strength = l.strength === 'gentle' || l.strength === 'strong' ? l.strength : 'normal';
    const delay = l.delay === 'short' || l.delay === 'long' ? l.delay : 'instant';
    const link: CausalLink = {
      id,
      source: l.source,
      target: l.target,
      polarity: l.polarity === -1 ? -1 : 1,
      strength,
      delay,
      curvature: Math.max(-2, Math.min(2, num(l.curvature, 0.25))),
    };
    if (typeof l.skew === 'number' && Number.isFinite(l.skew)) link.skew = Math.max(-0.5, Math.min(0.5, l.skew));
    if (typeof l.sourcePort === 'string') link.sourcePort = l.sourcePort.slice(0, 20);
    if (typeof l.targetPort === 'string') link.targetPort = l.targetPort.slice(0, 20);
    if (typeof l.label === 'string') link.label = l.label.slice(0, 200);
    return [link];
  });

  const notes: CanvasNote[] = (Array.isArray(raw.notes) ? raw.notes : []).flatMap((n, i): CanvasNote[] => {
    if (!isObj(n)) return [];
    const pos = isObj(n.position) ? n.position : {};
    return [
      {
        id: str(n.id, `n${i + 1}`),
        text: str(n.text, '').slice(0, 4000),
        position: { x: num(pos.x, 0), y: num(pos.y, 0) },
        width: Math.min(640, Math.max(120, num(n.width, 220))),
        ...(TINT_IDS.includes(n.tint as FactorTint) && n.tint !== 'none' ? { tint: n.tint as FactorTint } : {}),
      },
    ];
  });

  const scenarios: Scenario[] = (Array.isArray(raw.scenarios) ? raw.scenarios : []).flatMap((s, i): Scenario[] => {
    if (!isObj(s)) return [];
    const overrides = isObj(s.overrides)
      ? Object.fromEntries(Object.entries(s.overrides).flatMap(([id, o]) => (override(o) ? [[id, override(o)!]] : [])))
      : {};
    return [
      {
        id: str(s.id, `s${i + 1}`) || `s${i + 1}`,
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
        id: str(w.id, `w${i + 1}`),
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
  const scenarioMatrix = matrix(raw.scenarioMatrix);

  return tidyReferences({
    schemaVersion: '1.0.0',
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
      ...(meta.engine === 'tendency' || meta.engine === 'stock-flow' ? { engine: meta.engine } : {}),
      ...optional('question'),
      ...optional('boundary'),
    },
    factors,
    links,
    ...(notes.length > 0 ? { notes } : {}),
    loopLabels,
    scenarios: scenarios.length > 0 ? scenarios : [{ id: 'baseline', name: 'Baseline', colorIndex: 0, overrides: {} }],
    ...(scenarioMatrix ? { scenarioMatrix } : {}),
    walkthrough,
  });
}
