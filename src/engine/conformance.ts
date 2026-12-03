import { engineFor } from './engine';
import * as F from './features';
import { normalizeModel } from './model';
import { LINEAR_ONLY_CASES, REFERENCE_CASES, type Criterion, type GoalRef, type ReferenceCase } from './referenceModes';
import { HELD_NEAR, heldSpans, limitsOf } from './limits';
import { isIndex } from './stockflow';
import type { Factor, LinkStrength, LiveNudge, ScenarioModel, SimulationResult } from './types';

/**
 * The conformance harness: builds every reference case (`referenceModes.ts`) through the studio's own model
 * format and simulation entry point, in three modelling styles, and scores the curves on shape features
 * (`features.ts`). Behaviour-validity testing after Barlas (1996): behaviour reproduction, parameter
 * sensitivity, integration error and extreme conditions. It measures; it changes nothing.
 *
 * Styles: (a) the pure causal loop diagram as a participant draws it, with the studio's defaults: every
 * variable an index starting at 50, every arrow normal, instant unless the diagram marks a delay; (b) the
 * same plus the case's one documented disturbance, a nudge; (c) the expert version with stocks and formulas.
 */

export type Style = 'a' | 'b' | 'c';
export const STYLES: Style[] = ['a', 'b', 'c'];
export const STYLE_NAMES: Record<Style, string> = {
  a: 'pure CLD, studio defaults (index variables at 50, normal arrows, instant unless //)',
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
      factor(x.id, x.label, variant.start ?? x.initial ?? 50, { role: x.role ?? 'dynamic', position: { x: 220 * i, y: 0 }, ...(x.kind ? { kind: x.kind } : {}) }),
    );
    links = c.cld.links.map(([source, target, polarity, delay, kind], i) => ({
      id: `l${i + 1}`, source, target, polarity: polarity === 'S' ? 1 : -1, strength: variant.strength, curvature: 0.12,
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
 * The first step at which one of the carriers is held at its limit (`heldSpans`, as the chart marks it), or the
 * end of the run.
 */
export function heldFrom(model: ScenarioModel, r: SimulationResult, carriers: string[]): number {
  let first = r.times.length;
  for (const id of carriers) {
    const f = model.factors.find((x) => x.id === id);
    if (!f) continue;
    const { lo, hi } = limitsOf(f);
    const span = Number.isFinite(hi - lo) ? hi - lo : 100;
    for (const h of heldSpans(r.values[id], lo, hi, { near: HELD_NEAR * span })) first = Math.min(first, h.start);
  }
  return first;
}

/**
 * Scores one criterion on a run, from step `from` on, and for `accelerating` with `untilHeld` up to step `held`
 * (see `heldFrom`). A curve that does not move has no shape, so it fails every shape criterion.
 */
export function measure(cr: Criterion, r: SimulationResult, from = 0, held = Infinity): Measure {
  const until = cr.kind === 'accelerating' && cr.untilHeld ? held : undefined;
  const series = (id: string) => {
    const s = r.values[id];
    if (!s) throw new Error(`no variable ${id}`);
    return s.slice(from, until);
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
      const cut = until !== undefined && until < r.times.length ? ` until held at ${fmt(r.times[until])}` : '';
      return { pass: a >= cr.min, value: `${fmt(a, 2)}×${cut}` };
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

/** A case scored in fewer styles than all three: a limit variant, scored in style (b) only. */
export type ScoredCase = ReferenceCase & { styles?: Style[] };

/** Each case's limit variant (B-065) as a case of its own: the same diagram with its limit arrows, in style (b). */
export const limitVariants = (cases: ReferenceCase[]): ScoredCase[] =>
  cases.flatMap((c) =>
    c.limitVariant
      ? [{ ...c, id: `${c.id}-limit`, name: `${c.name}, with a limit arrow`, kind: c.kind, cld: { variables: c.cld.variables, links: c.limitVariant.links }, styles: ['b' as Style],
          referenceMode: `${c.referenceMode} *Limit arrow:* ${c.limitVariant.why}` }]
      : [],
  );

/** Scores one case in every style: its own criteria, then sensitivity, integration error and extreme conditions. */
export function scoreCase(c: ScoredCase): CaseResult {
  const styles = c.styles ?? STYLES;
  const rows: Row[] = c.criteria.map((cr) => ({
    caseId: c.id, criterion: criterionId(cr), description: `${cr.variable}: ${describe(cr)}`, cells: { a: null, b: null, c: null },
  }));
  const extra = (criterion: string, description: string): Row => {
    const row: Row = { caseId: c.id, criterion, description, cells: { a: null, b: null, c: null } };
    rows.push(row);
    return row;
  };
  const detected = c.archetype ? extra('detected', `the studio recognises ${c.archetype} in the diagram`) : null;
  const strength = extra('sweep.strength', 'every criterion still holds with gentle and with strong arrows');
  const delay = extra('sweep.delay', 'every criterion still holds with every delay short, and with every delay long');
  const dtShape = extra('dt.shape', 'every criterion still holds at dt 0.05 and dt 0.25');
  const dtError = extra('dt.error', `the carriers at dt 0.05 and 0.25 differ from dt 0.1 by < ${DT_TOLERANCE * 100}% of their size`);
  const extreme = styles.some((s) => s !== 'b') ? extra('extreme', 'every variable starting at 0, then at 100: all values finite and within their limits') : null;

  for (const style of styles) {
    const base = run(c, style);
    const from = fromStep(c, style, BASE.dt);
    const held = heldFrom(base.model, base.result, c.carriers);
    c.criteria.forEach((cr, i) => (rows[i].cells[style] = measure(cr, base.result, from, held)));
    const allHold = (variant: Variant) => {
      const { model, result } = run(c, style, variant);
      const until = heldFrom(model, result, c.carriers);
      const failed = c.criteria.filter((cr) => !measure(cr, result, fromStep(c, style, variant.dt), until).pass).map(criterionId);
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
export function runConformance(cases: ReferenceCase[] = REFERENCE_CASES, linearOnly: ScoredCase[] = LINEAR_ONLY_CASES): CaseResult[] {
  return [...cases, ...limitVariants(cases), ...linearOnly].map(scoreCase);
}

/** The results that count: every case but those reported only (`linearOnly`). */
export const scored = (results: CaseResult[]) => results.filter((x) => !x.case.linearOnly);

/** The key of one cell, as `KNOWN_FAILING` names it: case, style, criterion. */
export const cellKey = (caseId: string, style: Style, criterion: string) => `${caseId} ${style} ${criterion}`;

/** Pass and total per style. */
export function totals(results: CaseResult[]): Record<Style, { pass: number; total: number }> {
  const out = { a: { pass: 0, total: 0 }, b: { pass: 0, total: 0 }, c: { pass: 0, total: 0 } };
  for (const { rows } of scored(results))
    for (const row of rows)
      for (const style of STYLES) {
        const cell = row.cells[style];
        if (!cell) continue;
        out[style].total++;
        if (cell.pass) out[style].pass++;
      }
  return out;
}

/** Per style, how many basic modes and archetypes reproduce their reference mode at the base run: every shape criterion passes. */
export function reproduced(results: CaseResult[]): Record<Style, { modes: number; archetypes: number }> {
  const out = { a: { modes: 0, archetypes: 0 }, b: { modes: 0, archetypes: 0 }, c: { modes: 0, archetypes: 0 } };
  for (const { case: c, rows } of results)
    for (const style of STYLES)
      if (!c.styles && reproduces(c, rows, style)) out[style][c.kind === 'mode' ? 'modes' : 'archetypes']++;
  return out;
}

const reproduces = (c: ReferenceCase, rows: Row[], style: Style) => rows.slice(0, c.criteria.length).every((row) => row.cells[style]?.pass);

/** Every failing cell, as keys. */
export function failing(results: CaseResult[]): string[] {
  return scored(results).flatMap(({ rows }) => rows.flatMap((row) => STYLES.flatMap((s) => (row.cells[s] && !row.cells[s]!.pass ? [cellKey(row.caseId, s, row.criterion)] : []))));
}

const escape = (text: string) => text.replace(/\|/g, '\\|');
const cell = (m: Measure | null) => (m ? `${m.pass ? 'pass' : '**FAIL**'} · ${escape(m.value)}` : '–');

/** The matrix as Markdown, for docs/conformance.md. Deterministic: no dates, so a change in it is a change in behaviour. */
export function renderMarkdown(results: CaseResult[]): string {
  const t = totals(results);
  const r = reproduced(results);
  const base = results.filter((x) => !x.case.styles);
  const variants = scored(results).filter((x) => x.case.styles);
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
    'A cell reads `pass` or `FAIL`, then what was measured at the base run (normal strength, delays as drawn, dt 0.1). Shape is measured from the disturbance on in style (b). A curve that does not move fails every shape criterion. The sweeps rerun the case at gentle and strong strength (in style (c) every rate × 0.7 and × 1.4), with every delay short and long, and at dt 0.05 and 0.25. `–`: does not apply.',
    '',
    '## Totals',
    '',
    '| Style | Pass | Total | Share |',
    '|---|---|---|---|',
    ...STYLES.map((s) => `| (${s}) | ${t[s].pass} | ${t[s].total} | ${pct(t[s])} |`),
    '',
    'Reference mode reproduced at the base run (every shape criterion of the case passes):',
    '',
    '| Style | Basic modes | Archetypes |',
    '|---|---|---|',
    ...STYLES.map((s) => `| (${s}) | ${r[s].modes}/${modes} | ${r[s].archetypes}/${archetypes} |`),
    '',
    ...(variants.length
      ? [
          `Limit variants (B-065), the diagram with its limit arrow in style (b): ${variants.filter((x) => reproduces(x.case, x.rows, 'b')).length}/${variants.length} reproduce their reference mode.`,
          '',
        ]
      : []),
    '## Per case',
    '',
    '| Case | (a) | (b) | (c) |',
    '|---|---|---|---|',
    ...results.map(({ case: c, rows }) => {
      if (c.linearOnly) return `| [${c.name}](#${c.id}) | reported, not scored | | |`;
      const per = totals([{ case: c, rows }]);
      return `| [${c.name}](#${c.id}) | ${STYLES.map((s) => (per[s].total ? `${per[s].pass}/${per[s].total}` : '–')).join(' | ')} |`;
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
      ...(c.linearOnly ? [`*Reported, not scored:* ${c.linearOnly}`, ''] : []),
      '| Criterion | (a) | (b) | (c) |',
      '|---|---|---|---|',
      ...rows.map((row) => `| \`${row.criterion}\` ${escape(row.description)} | ${STYLES.map((s) => cell(row.cells[s])).join(' | ')} |`),
      '',
    );
  }
  return lines.join('\n');
}
