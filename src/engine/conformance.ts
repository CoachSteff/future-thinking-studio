import { engineFor } from './engine';
import * as F from './features';
import { FLAT_POINTS } from './flat';
import { HELD_NEAR, heldSpans, limitsOf } from './limits';
import { normalizeModel } from './model';
import { scaleOf } from './quantity';
import { REFERENCE_CASES, type Criterion, type GoalRef, type ReferenceCase } from './referenceModes';
import { isIndex } from './stockflow';
import type { Factor, LinkStrength, LiveNudge, ScenarioModel, SimulationResult } from './types';

/**
 * The conformance harness: builds every reference case (`referenceModes.ts`) through the studio's own model
 * format and simulation entry point, in three modelling styles, and scores the curves on shape features
 * (`features.ts`). Behaviour-validity testing after Barlas (1996): behaviour reproduction, parameter
 * sensitivity, integration error and extreme conditions. It measures; it changes nothing.
 *
 * Styles: (a) the pure causal loop diagram as a participant draws it, with the studio's defaults: every
 * variable an index starting at 50, every arrow normal unless the diagram gives it its own strength, instant unless the diagram marks a delay; (b) the
 * same plus the case's one documented disturbance, a nudge; (c) the expert version with stocks and formulas.
 * Style (a) is scored as an equilibrium test, not on shape: a diagram at rest pushes nothing, so it must stay where
 * it is until something disturbs it (Sterman, Business Dynamics, ch. 4). Its shape is scored in (b).
 */

export type Style = 'a' | 'b' | 'c';
export const STYLES: Style[] = ['a', 'b', 'c'];
export const STYLE_NAMES: Record<Style, string> = {
  a: 'pure CLD, studio defaults (index variables at 50, arrows normal unless the diagram sets their strength, instant unless //), scored as an equilibrium test',
  b: '(a) plus one documented disturbance (a nudge)',
  c: 'expert version with stocks and ƒx formulas',
};

export interface Variant {
  strength: LinkStrength;
  /** Every delayed arrow set to this delay; absent: as the case draws it. */
  delay?: 'short' | 'long';
  dt: number;
  /** Every variable starts here instead (extreme conditions). */
  start?: number;
}
export const BASE: Variant = { strength: 'normal', dt: 0.1 };
const SWEEPS: Record<'strength' | 'delay' | 'dt', Variant[]> = {
  strength: [{ ...BASE, strength: 'gentle' }, { ...BASE, strength: 'strong' }],
  delay: [{ ...BASE, delay: 'short' }, { ...BASE, delay: 'long' }],
  dt: [{ ...BASE, dt: 0.05 }, { ...BASE, dt: 0.25 }],
};
/**
 * The expert's rate multiplier for each strength. Milder than the studio's gentle and strong into a stock (×0.5, ×2),
 * so that at the base horizon a slowed-down case still has time to show its whole shape.
 */
const EXPERT_K: Record<LinkStrength, number> = { gentle: 0.7, normal: 1, strong: 1.4 };
/** Curves at dt 0.05 and 0.25 may differ from dt 0.1 by at most this share of their magnitude. */
export const DT_TOLERANCE = 0.01;

const STRENGTHS: LinkStrength[] = ['gentle', 'normal', 'strong'];
/**
 * An arrow's strength in a strength sweep: gentle moves every arrow one step weaker, strong one step stronger,
 * clamped at the ends, so arrows drawn with different strengths keep their order (B-079).
 */
export const shiftStrength = (drawn: LinkStrength, sweep: LinkStrength): LinkStrength =>
  STRENGTHS[Math.max(0, Math.min(2, STRENGTHS.indexOf(drawn) + STRENGTHS.indexOf(sweep) - 1))];

const factor = (id: string, label: string, initial: number, extra: Partial<Factor> = {}): Factor => ({
  id, label, role: 'dynamic', tint: 'none', initial, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: true, ...extra,
});

/** The case as a studio model in one style and variant, read back through the studio's own file check. */
export function buildModel(c: ReferenceCase, style: Style, variant: Variant = BASE): { model: ScenarioModel; nudges: LiveNudge[] } {
  let factors: Factor[];
  let links: ScenarioModel['links'];
  if (style === 'c') {
    const expert = c.expert(EXPERT_K[variant.strength]);
    factors = expert.variables.map((x, i) =>
      factor(x.id, x.label, variant.start ?? x.initial, {
        role: x.role ?? 'dynamic',
        position: { x: 220 * i, y: 0 },
        unit: x.unit,
        ...(x.kind ? { kind: x.kind } : {}),
        ...(x.formula ? { formula: x.formula } : {}),
        ...(x.min !== undefined ? { min: x.min } : {}),
        ...(x.max !== undefined ? { max: x.max } : {}),
      }),
    );
    links = expert.links.map(([source, target, polarity, o = {}], i) => ({
      id: `l${i + 1}`, source, target, polarity: polarity === 'S' ? 1 : -1, strength: 'normal', curvature: 0.12,
      delay: o.delay ? (variant.delay ?? o.delay) : 'instant',
      ...(o.rate !== undefined ? { rate: o.rate } : {}),
    }));
  } else {
    factors = c.cld.variables.map((x, i) =>
      factor(x.id, x.label, variant.start ?? 50, { role: x.role ?? 'dynamic', position: { x: 220 * i, y: 0 }, ...(x.kind ? { kind: x.kind } : {}), ...(x.noCeiling ? { max: null } : {}) }),
    );
    links = c.cld.links.map(([source, target, polarity, delay, kind, strength = 'normal'], i) => ({
      id: `l${i + 1}`, source, target, polarity: polarity === 'S' ? 1 : -1, strength: shiftStrength(strength, variant.strength), curvature: 0.12,
      delay: delay ? (variant.delay ?? delay) : 'instant',
      ...(kind === 'limit' ? { limit: true } : {}),
    }));
  }
  const model = normalizeModel({
    schemaVersion: '2.0.0',
    meta: { id: c.id, title: c.name, description: c.referenceMode, timeUnit: 'Months', horizon: c.horizon, dt: variant.dt, engine: 'stock-flow' },
    factors, links, loopLabels: {}, scenarios: [], walkthrough: [],
  });
  if (!model || model.factors.length !== factors.length || model.links.length !== links.length) throw new Error(`${c.id} (${style}) is not a valid studio model`);
  const d = c.disturbance;
  return { model, nudges: style === 'b' ? [{ time: d.time, factorId: d.factorId, delta: d.delta }] : [] };
}

/** Runs a model as the studio's simulation panel does: through `engineFor`, with its loops. */
export function simulate(model: ScenarioModel, nudges: LiveNudge[] = []): SimulationResult {
  const engine = engineFor(model);
  return engine.run(model, { nudges, loops: engine.loops(model) });
}

export interface Measure {
  pass: boolean;
  /** What was measured, for the matrix. */
  value: string;
}

const fmt = (x: number, digits = 1) => (Number.isFinite(x) ? x.toFixed(digits) : String(x));
const inside = (at: number, [a, b]: [number, number]) => at >= a - 1e-9 && at <= b + 1e-9;

/** A criterion's short id, unique within its case: variable and kind. */
export const criterionId = (cr: Criterion) => cr.id ?? `${cr.variable}.${cr.kind}`;

/** A criterion in words, for the matrix. */
export function describe(cr: Criterion): string {
  switch (cr.kind) {
    case 'moves': return 'moves at all';
    case 'monotone': return `monotone ${cr.dir}`;
    case 'turningPoints': return `turning points ${cr.min !== undefined ? `≥ ${cr.min}` : ''}${cr.min !== undefined && cr.max !== undefined ? ', ' : ''}${cr.max !== undefined ? `≤ ${cr.max}` : ''}`;
    case 'inflection': return 'has an inflection point';
    case 'plateau': return cr.present ? 'plateau (last 20% within 2% of range)' : 'no plateau';
    case 'accelerating': return `accelerating (last third ≥ ${cr.min}× first)`;
    case 'overshoot': return `overshoot past ${goalName(cr.goal)} ${cr.min !== undefined ? `≥ ${cr.min}%` : ''}${cr.max !== undefined ? `≤ ${cr.max}%` : ''}`;
    case 'finalNearGoal': return `ends within ${cr.within}% of ${goalName(cr.goal)}`;
    case 'riseThenFall': return `peaks in ${cr.window[0]}–${cr.window[1]} of the run, falls back ≥ ${cr.fallBack * 100}% of the rise`;
    case 'dip': return `dips ≥ ${cr.depth * 100}% of its start in ${cr.window[0]}–${cr.window[1]} of the run, comes back ≥ ${cr.back * 100}% of the dip`;
    case 'trend': return `ends ${cr.dir === 'up' ? 'above' : 'below'} its start by ≥ ${cr.min * 100}%`;
    case 'stalls': return `growth stalls (last 20% ≤ ${cr.max}× steepest)`;
    case 'endsBelow': return `ends below the start of ${cr.other} by ≥ ${cr.margin * 100}%`;
  }
}
const goalName = (g: GoalRef) => (typeof g === 'number' ? String(g) : `the ${g.variable}`);

/**
 * The part of a series before its variable is held at one of its limits (`heldSpans`, with the chart's `near` rule):
 * a reinforcing loop that runs into the index ceiling of 100 is cut off there, not levelled off by its own
 * structure. `at` is where the cut falls, as a share of the series, or null when it is never held.
 */
export function untilHeld(series: number[], f: Factor): { series: number[]; at: number | null } {
  const { lo, hi } = limitsOf(f);
  const span = Number.isFinite(hi - lo) ? hi - lo : scaleOf(f);
  const held = heldSpans(series, lo, hi, { near: HELD_NEAR * span })[0];
  return held ? { series: series.slice(0, held.start + 1), at: held.start / Math.max(1, series.length - 1) } : { series, at: null };
}

/**
 * Scores one criterion on a run, from step `from` on. A curve that does not move has no shape, so it fails every shape
 * criterion. With the model's `factors`, acceleration and the absence of a plateau are measured only until the
 * variable, or the first of `carriers`, is held at its limit (`untilHeld`): a hard ceiling is a limit, not a plateau.
 */
export function measure(cr: Criterion, r: SimulationResult, from = 0, factors?: Factor[], carriers: string[] = []): Measure {
  const series = (id: string) => {
    const s = r.values[id];
    if (!s) throw new Error(`no variable ${id}`);
    return s.slice(from);
  };
  const s = series(cr.variable);
  if (s.some((x) => !Number.isFinite(x))) return { pass: false, value: 'not finite' };
  const mag = F.magnitude(s);
  const first = s[0];
  const last = s[s.length - 1];
  const moving = F.moves(s);
  if (cr.kind === 'moves') return { pass: moving, value: `range ${fmt(F.range(s))}` };
  if (!moving) return { pass: false, value: 'flat' };
  const goal = (g: GoalRef) => (typeof g === 'number' ? g : series(g.variable).at(-1)!);
  const f = factors?.find((x) => x.id === cr.variable);
  if (f && (cr.kind === 'accelerating' || (cr.kind === 'plateau' && !cr.present))) {
    // B-073: in escalation B slows once A is capped at 100, so the cut falls where the first carrier is held.
    let cut = untilHeld(s, f);
    for (const id of carriers) {
      const g = factors?.find((x) => x.id === id);
      const other = g && id !== cr.variable ? untilHeld(series(id), g) : null;
      if (other?.at != null && (cut.at === null || other.at < cut.at)) cut = { series: s.slice(0, other.series.length), at: other.at };
    }
    if (cut.at !== null) {
      if (cut.series.length < 3) return { pass: false, value: 'held at its limit from the start' };
      const m = measure(cr, { ...r, values: { ...r.values, [cr.variable]: cut.series } });
      return { ...m, value: `${m.value} until held at its limit (${fmt(cut.at, 2)})` };
    }
  }
  switch (cr.kind) {
    case 'monotone': {
      const tp = F.turningPoints(s);
      return { pass: F.monotone(s, cr.dir), value: `${tp} turns` };
    }
    case 'turningPoints': {
      const tp = F.turningPoints(s);
      return { pass: tp >= (cr.min ?? 0) && tp <= (cr.max ?? Infinity), value: `${tp}` };
    }
    case 'inflection': {
      const at = F.inflection(s);
      return { pass: at !== null, value: at === null ? 'none' : `at ${fmt(at, 2)}` };
    }
    case 'plateau': {
      const flat = F.plateau(s);
      return { pass: flat === cr.present, value: flat ? 'levels off' : 'still moving' };
    }
    case 'accelerating': {
      const a = F.acceleration(s);
      return { pass: a >= cr.min, value: `${fmt(a, 2)}×` };
    }
    case 'overshoot': {
      const o = F.overshoot(s, goal(cr.goal));
      return { pass: o >= (cr.min ?? 0) - 1e-9 && o <= (cr.max ?? Infinity), value: `${fmt(o)}%` };
    }
    case 'finalNearGoal': {
      const g = goal(cr.goal);
      const e = F.finalError(s, g);
      return { pass: e <= cr.within, value: `${fmt(e)}% (${fmt(last)} of ${fmt(g)})` };
    }
    case 'riseThenFall': {
      const p = F.peak(s);
      const rise = p.value - first;
      const fall = p.value - last;
      const pass = inside(p.at, cr.window) && rise > 0.01 * mag && fall >= cr.fallBack * rise;
      return { pass, value: `peak at ${fmt(p.at, 2)}, falls back ${fmt(rise > 0 ? (100 * fall) / rise : 0, 0)}%` };
    }
    case 'dip': {
      const t = F.trough(s);
      const depth = first - t.value;
      const back = depth > 0 ? (last - t.value) / depth : 0;
      const size = Math.max(1, Math.abs(first));
      const pass = inside(t.at, cr.window) && depth >= cr.depth * size && back >= cr.back;
      return { pass, value: `dip ${fmt((100 * depth) / size, 0)}% at ${fmt(t.at, 2)}, back ${fmt(100 * back, 0)}%` };
    }
    case 'trend': {
      const change = ((last - first) * (cr.dir === 'up' ? 1 : -1)) / mag;
      return { pass: change >= cr.min, value: `${fmt(100 * (last - first) / mag, 0)}%` };
    }
    case 'stalls': {
      const st = F.stall(s);
      return { pass: st <= cr.max, value: `${fmt(st, 2)}` };
    }
    case 'endsBelow': {
      const ref = series(cr.other)[0];
      return { pass: ref - last >= cr.margin * mag, value: `${fmt(last)} vs ${fmt(ref)}` };
    }
  }
}

/** Style (a): whether every variable stays within FLAT_POINTS of its start, in points of its scale. */
export function equilibrium(model: ScenarioModel, r: SimulationResult): Measure {
  let worst = 0;
  let who = '';
  for (const f of model.factors) {
    const s = r.values[f.id];
    for (const x of s) {
      const d = (Math.abs(x - s[0]) / scaleOf(f)) * 100;
      if (!(d <= worst)) (worst = d), (who = f.id);
    }
  }
  return { pass: worst <= FLAT_POINTS, value: `${fmt(worst, 2)} points${worst > 0 ? ` (${who})` : ''}` };
}

/** One row of the matrix: a criterion, its result per style (null: does not apply). */
export interface Row {
  caseId: string;
  criterion: string;
  description: string;
  cells: Record<Style, Measure | null>;
}

export interface CaseResult {
  case: ScoredCase;
  rows: Row[];
}

const run = (c: ReferenceCase, style: Style, variant: Variant = BASE) => {
  const { model, nudges } = buildModel(c, style, variant);
  return { model, result: simulate(model, nudges) };
};

/** The first step the shape is measured from: the moment of the disturbance in style (b), else the start. */
const fromStep = (c: ReferenceCase, style: Style, dt: number) => (style === 'b' ? Math.round(c.disturbance.time / dt) : 0);

/** The values at whole time units, so runs with a different dt can be compared. */
const atWholeUnits = (r: SimulationResult, id: string) => r.times.flatMap((t, i) => (Math.abs(t - Math.round(t)) < 1e-6 ? [r.values[id][i]] : []));

/** Whether every value stays finite and inside its variable's limits. */
function withinBounds(model: ScenarioModel, r: SimulationResult): { pass: boolean; value: string } {
  for (const f of model.factors) {
    const lo = f.min === null ? -Infinity : (f.min ?? 0);
    const hi = f.max === null || f.max === undefined ? (isIndex(f) && f.max !== null ? 100 : Infinity) : f.max;
    for (const x of r.values[f.id]) {
      if (!Number.isFinite(x)) return { pass: false, value: `${f.id} not finite` };
      if (x < lo - 1e-9 || x > hi + 1e-9) return { pass: false, value: `${f.id} at ${fmt(x)}` };
    }
  }
  return { pass: true, value: 'finite, in bounds' };
}

/** A case scored in fewer styles than all three, or (`scored: false`) only reported. */
export type ScoredCase = ReferenceCase & { styles?: Style[]; scored?: false };

/**
 * Each case's linear-only diagram (`linearOnly`) as a case of its own, `<id>-linear`, in style (b): reported in the
 * matrix, but not scored, because ordinary arrows cannot make the reference mode.
 */
export const linearOnlyCases = (cases: ReferenceCase[]): ScoredCase[] =>
  cases.flatMap((c) =>
    c.linearOnly
      ? [{ ...c, id: `${c.id}-linear`, name: `${c.name}, linear arrows only`, cld: c.linearOnly.cld, disturbance: c.linearOnly.disturbance ?? c.disturbance, linearOnly: undefined, styles: ['b' as Style], scored: false as const,
          referenceMode: `*Reported, not scored.* ${c.linearOnly.why}` }]
      : [],
  );

/** Scores one case in every style: its own criteria, then sensitivity, integration error and extreme conditions. */
export function scoreCase(c: ScoredCase): CaseResult {
  const styles = c.styles ?? STYLES;
  const rows: Row[] = c.criteria.map((cr) => ({
    caseId: c.id, criterion: criterionId(cr), description: `${cr.variable}: ${describe(cr)}`, cells: { a: null, b: null, c: null },
  }));
  const shaped = (style: Style) => style !== 'a';
  const extra = (criterion: string, description: string): Row => {
    const row: Row = { caseId: c.id, criterion, description, cells: { a: null, b: null, c: null } };
    rows.push(row);
    return row;
  };
  const atRest = styles.includes('a') ? extra('equilibrium', `at rest, every variable stays within ${FLAT_POINTS} points of its start`) : null;
  const detected = c.archetype ? extra('detected', `the studio recognises ${c.archetype} in the diagram`) : null;
  const strength = extra('sweep.strength', 'every criterion still holds with gentle and with strong arrows');
  const delay = extra('sweep.delay', 'every criterion still holds with every delay short, and with every delay long');
  const dtShape = extra('dt.shape', 'every criterion still holds at dt 0.05 and dt 0.25');
  const dtError = extra('dt.error', `the carriers at dt 0.05 and 0.25 differ from dt 0.1 by < ${DT_TOLERANCE * 100}% of their size`);
  const extreme = styles.some((s) => s !== 'b') ? extra('extreme', 'every variable starting at 0, then at 100: all values finite and within their limits') : null;

  for (const style of styles) {
    const base = run(c, style);
    const from = fromStep(c, style, BASE.dt);
    if (shaped(style)) c.criteria.forEach((cr, i) => (rows[i].cells[style] = measure(cr, base.result, from, base.model.factors, c.carriers)));
    if (atRest && style === 'a') atRest.cells.a = equilibrium(base.model, base.result);
    const allHold = (variant: Variant) => {
      const { model, result } = run(c, style, variant);
      if (!shaped(style)) return equilibrium(model, result).pass ? [] : ['equilibrium'];
      const failed = c.criteria.filter((cr) => !measure(cr, result, fromStep(c, style, variant.dt), model.factors, c.carriers).pass).map(criterionId);
      return failed;
    };
    const sweep = (variants: Variant[], name: (v: Variant) => string): Measure => {
      const failed = variants.flatMap((variant) => allHold(variant).map((id) => `${name(variant)}: ${id}`));
      return { pass: failed.length === 0, value: failed.length ? failed.join('; ') : 'all hold' };
    };
    if (detected && style === styles[0]) {
      const engine = engineFor(base.model);
      const types = engine.archetypes(base.model, engine.loops(base.model)).map((x) => x.type);
      detected.cells[style] = { pass: types.includes(c.archetype!), value: types.join(', ') || 'none' };
    }
    strength.cells[style] = sweep(SWEEPS.strength, (v) => v.strength);
    if (base.model.links.some((l) => l.delay !== 'instant')) delay.cells[style] = sweep(SWEEPS.delay, (v) => `${v.delay} delays`);
    dtShape.cells[style] = sweep(SWEEPS.dt, (v) => `dt ${v.dt}`);
    let worst = 0;
    for (const variant of SWEEPS.dt) {
      const other = run(c, style, variant).result;
      for (const id of c.carriers) worst = Math.max(worst, F.maxDifference(atWholeUnits(base.result, id), atWholeUnits(other, id)));
    }
    dtError.cells[style] = { pass: worst <= DT_TOLERANCE, value: `${fmt(100 * worst, 2)}%` };
    if (extreme && style !== 'b') {
      const results = [0, 100].map((start) => {
        const { model, nudges } = buildModel(c, style, { ...BASE, start });
        return { start, ...withinBounds(model, simulate(model, nudges)) };
      });
      const bad = results.find((x) => !x.pass);
      extreme.cells[style] = bad ? { pass: false, value: `from ${bad.start}: ${bad.value}` } : { pass: true, value: 'finite, in bounds' };
    }
  }
  return { case: c, rows };
}

/** The whole matrix: every case, every style, every criterion. */
export function runConformance(cases: ReferenceCase[] = REFERENCE_CASES): CaseResult[] {
  return [...cases, ...linearOnlyCases(cases)].map(scoreCase);
}

/** The key of one cell, as `KNOWN_FAILING` names it: case, style, criterion. */
export const cellKey = (caseId: string, style: Style, criterion: string) => `${caseId} ${style} ${criterion}`;

/** Pass and total per style, over the scored cases. */
export function totals(results: CaseResult[]): Record<Style, { pass: number; total: number }> {
  const out = { a: { pass: 0, total: 0 }, b: { pass: 0, total: 0 }, c: { pass: 0, total: 0 } };
  for (const { rows } of results.filter((x) => x.case.scored !== false))
    for (const row of rows)
      for (const style of STYLES) {
        const cell = row.cells[style];
        if (!cell) continue;
        out[style].total++;
        if (cell.pass) out[style].pass++;
      }
  return out;
}

/**
 * Per style, how many basic modes and archetypes reproduce their reference mode at the base run: every shape criterion
 * passes. In style (a), which has no shape criteria, how many stay at rest.
 */
export function reproduced(results: CaseResult[]): Record<Style, { modes: number; archetypes: number }> {
  const out = { a: { modes: 0, archetypes: 0 }, b: { modes: 0, archetypes: 0 }, c: { modes: 0, archetypes: 0 } };
  for (const { case: c, rows } of results)
    for (const style of STYLES)
      if (!c.styles && reproduces(c, rows, style)) out[style][c.kind === 'mode' ? 'modes' : 'archetypes']++;
  return out;
}

const reproduces = (c: ReferenceCase, rows: Row[], style: Style) =>
  style === 'a' ? rows.some((row) => row.criterion === 'equilibrium' && row.cells.a?.pass) : rows.slice(0, c.criteria.length).every((row) => row.cells[style]?.pass);

/** Every failing cell of the scored cases, as keys. */
export function failing(results: CaseResult[]): string[] {
  return results.filter((x) => x.case.scored !== false).flatMap(({ rows }) => rows.flatMap((row) => STYLES.flatMap((s) => (row.cells[s] && !row.cells[s]!.pass ? [cellKey(row.caseId, s, row.criterion)] : []))));
}

const escape = (text: string) => text.replace(/\|/g, '\\|');
const cell = (m: Measure | null) => (m ? `${m.pass ? 'pass' : '**FAIL**'} · ${escape(m.value)}` : '–');

/** The matrix as Markdown, for docs/conformance.md. Deterministic: no dates, so a change in it is a change in behaviour. */
export function renderMarkdown(results: CaseResult[]): string {
  const t = totals(results);
  const r = reproduced(results);
  const base = results.filter((x) => !x.case.styles);
  const linear = results.filter((x) => x.case.scored === false);
  const modes = base.filter((x) => x.case.kind === 'mode').length;
  const archetypes = base.length - modes;
  const pct = (x: { pass: number; total: number }) => `${Math.round((100 * x.pass) / Math.max(1, x.total))}%`;
  const lines: string[] = [
    '# Conformance matrix: simulated curves against textbook reference modes',
    '',
    'Generated by `npm run conformance` from `src/engine/referenceModes.ts` and `src/engine/conformance.ts`; do not edit by hand.',
    '`src/engine/conformance.test.ts` checks that this file is current and that every failing cell is listed in its `KNOWN_FAILING` set.',
    '',
    'Every case is built through the studio\'s model format (`normalizeModel`) and simulation entry point (`engineFor(model).run`), in three styles:',
    '',
    ...STYLES.map((s) => `- **(${s})** ${STYLE_NAMES[s]}`),
    '',
    `Style (a) is an equilibrium test, not a shape test: with every variable at 50 on its index, as today, the diagram pushes nothing, and a system in equilibrium stays there until something disturbs it (Sterman, Business Dynamics, ch. 4), so each case must stay within ${FLAT_POINTS} points of its start and be recognised as its archetype; its shape is scored in (b).`,
    '',
    'A cell reads `pass` or `FAIL`, then what was measured at the base run (normal strength, delays as drawn, dt 0.1). Shape is measured from the disturbance on in style (b). A curve that does not move fails every shape criterion. Acceleration and "no plateau" are measured only until the variable is held at its limit (the chart\'s limit marker), because a hard ceiling is a limit, not a plateau. The sweeps rerun the case at gentle and strong strength (in style (c) every rate × 0.7 and × 1.4), with every delay short and long, and at dt 0.05 and 0.25. `–`: does not apply.',
    '',
    'A diagram may give an arrow its own strength (Weak, Moderate or Strong, as the Inspector offers per arrow); the strength sweep then moves every arrow one step weaker (gentle) or one step stronger (strong), clamped at the ends, so the arrows keep their order.',
    '',
    'Where the textbook structure is non-linear (S-shaped growth, overshoot and collapse, limits to growth, tragedy of the commons), the scored diagram carries it as a participant marks it on the simple face: a limit arrow or a variable marked as stock. The same diagram with ordinary arrows only is reported below as `<case>, linear arrows only`, but not scored: linear arrows cannot make these modes (Sterman, ch. 9).',
    '',
    '## Totals',
    '',
    '| Style | Pass | Total | Share |',
    '|---|---|---|---|',
    ...STYLES.map((s) => `| (${s}) | ${t[s].pass} | ${t[s].total} | ${pct(t[s])} |`),
    '',
    'Reference mode reproduced at the base run (every shape criterion of the case passes); in style (a), at rest:',
    '',
    '| Style | Basic modes | Archetypes |',
    '|---|---|---|',
    ...STYLES.map((s) => `| (${s}) | ${r[s].modes}/${modes} | ${r[s].archetypes}/${archetypes} |`),
    '',
    ...(linear.length
      ? [`Linear arrows only, reported, not scored, style (b): ${linear.filter((x) => reproduces(x.case, x.rows, 'b')).length}/${linear.length} reproduce their reference mode.`, '']
      : []),
    '## Per case',
    '',
    '| Case | (a) | (b) | (c) |',
    '|---|---|---|---|',
    ...results.map(({ case: c, rows }) => {
      const per = totals([{ case: { ...c, scored: undefined }, rows }]);
      const note = c.scored === false ? ' (reported, not scored)' : '';
      return `| [${c.name}](#${c.id}) | ${STYLES.map((s) => (per[s].total ? `${per[s].pass}/${per[s].total}${note}` : '–')).join(' | ')} |`;
    }),
    '',
  ];
  for (const { case: c, rows } of results) {
    lines.push(
      `<a id="${c.id}"></a>`,
      `### ${c.name}`,
      '',
      `${c.referenceMode} *Source:* ${c.source}. *Disturbance in (b):* ${c.disturbance.factorId} ${c.disturbance.delta > 0 ? '+' : ''}${c.disturbance.delta} at time ${c.disturbance.time}. ${c.disturbance.why}`,
      '',
      '| Criterion | (a) | (b) | (c) |',
      '|---|---|---|---|',
      ...rows.map((row) => `| \`${row.criterion}\` ${escape(row.description)} | ${STYLES.map((s) => cell(row.cells[s])).join(' | ')} |`),
      '',
    );
  }
  return lines.join('\n');
}
