import type { CanvasNote, CausalLink, Factor, FactorTint, ScenarioModel } from './types';

type Loose = Record<string, unknown>;
const TINT_IDS: FactorTint[] = ['none', 'blue', 'teal', 'green', 'yellow', 'amber', 'coral', 'pink', 'purple'];
const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Turns anything read from a file or a share link into a valid model, or null when it is not a model at all.
 * Missing fields get defaults; links to variables that do not exist are dropped. Never trust outside input.
 */
export function normalizeModel(raw: unknown): ScenarioModel | null {
  if (!isObj(raw) || !Array.isArray(raw.factors) || !Array.isArray(raw.links)) return null;
  const meta = isObj(raw.meta) ? raw.meta : {};

  const factors: Factor[] = raw.factors.flatMap((f, i): Factor[] => {
    if (!isObj(f) || typeof f.id !== 'string' || !f.id) return [];
    const pos = isObj(f.position) ? f.position : {};
    const role = f.role === 'lever' || f.role === 'external' ? f.role : 'dynamic';
    const desirability = f.desirability === 1 || f.desirability === -1 ? f.desirability : 0;
    return [
      {
        ...(f as unknown as Factor),
        id: f.id,
        label: str(f.label, f.id),
        role,
        tint: TINT_IDS.includes(f.tint as FactorTint) ? (f.tint as FactorTint) : 'none',
        initial: clamp01(num(f.initial, 0.5)),
        inertia: Math.max(0.4, num(f.inertia, 2)),
        position: { x: num(pos.x, 60 + (i % 4) * 240), y: num(pos.y, 60 + Math.floor(i / 4) * 160) },
        pinnedToChart: f.pinnedToChart === true,
        desirability,
      },
    ];
  });
  const ids = new Set(factors.map((f) => f.id));

  const links: CausalLink[] = raw.links.flatMap((l, i): CausalLink[] => {
    if (!isObj(l) || typeof l.source !== 'string' || typeof l.target !== 'string') return [];
    if (!ids.has(l.source) || !ids.has(l.target) || l.source === l.target) return [];
    const strength = l.strength === 'gentle' || l.strength === 'strong' ? l.strength : 'normal';
    const delay = l.delay === 'short' || l.delay === 'long' ? l.delay : 'instant';
    return [
      {
        ...(l as unknown as CausalLink),
        id: str(l.id, `l${i + 1}`),
        source: l.source,
        target: l.target,
        polarity: l.polarity === -1 ? -1 : 1,
        strength,
        delay,
        curvature: num(l.curvature, 0.25),
      },
    ];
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

  const scenarios = Array.isArray(raw.scenarios) && raw.scenarios.length > 0 ? (raw.scenarios as ScenarioModel['scenarios']) : [{ id: 'baseline', name: 'Baseline', colorIndex: 0, overrides: {} }];
  const matrix = isObj(raw.scenarioMatrix) ? (raw.scenarioMatrix as unknown as ScenarioModel['scenarioMatrix']) : undefined;
  const matrixValid = matrix && ids.has(matrix.x?.factorId) && ids.has(matrix.y?.factorId) && isObj(matrix.scenarios);

  return {
    schemaVersion: '1.0.0',
    meta: {
      ...(meta as Partial<ScenarioModel['meta']>),
      id: str(meta.id, 'imported'),
      title: str(meta.title, 'Untitled model'),
      description: str(meta.description, ''),
      timeUnit: str(meta.timeUnit, 'Months'),
      horizon: Math.max(4, num(meta.horizon, 24)),
      dt: Math.min(0.5, Math.max(0.05, num(meta.dt, 0.1))),
    },
    factors,
    links,
    ...(notes.length > 0 ? { notes } : {}),
    loopLabels: isObj(raw.loopLabels) ? (raw.loopLabels as Record<string, string>) : {},
    scenarios,
    scenarioMatrix: matrixValid ? matrix : undefined,
    walkthrough: Array.isArray(raw.walkthrough) ? (raw.walkthrough as ScenarioModel['walkthrough']) : [],
  };
}
