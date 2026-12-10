import { freeSpot } from '../canvas/geometry';

export { freeSpot };
import { getEdition } from '../edition';
import { dominanceSegments } from '../engine/dominance';
import { engineFor } from '../engine/engine';
import { SHAPES, type Shape } from '../engine/shape';
import { kindOf } from '../engine/stockflow';
import {
  type CausalLink,
  type DrivingForce,
  type Factor,
  FORCE_KINDS,
  MAX_IMPACT,
  STEEP,
  type FactorRole,
  type FactorTint,
  type LinkDelay,
  type LinkStrength,
  type LiveNudge,
  MAX_SIGNPOSTS,
  QUADRANTS,
  type Quadrant,
  type ScenarioMatrix,
  type ScenarioModel,
} from '../engine/types';
import { LOCALES, type Locale, useLocale } from '../i18n/locale';
import { STEPS, type StepId } from './steps';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { localizeStarter } from '../templates/translations';
import { renameModel, useLibrary } from '../store/useLibrary';
import { useRun } from '../store/useRun';
import { useStudio } from '../store/useStudio';
import { downloadPng, downloadSvg } from './exportImage';
import { usePreferences } from './preferences';
import { downloadModel, encodeModel, shareUrl } from './share';
import { useTheme } from './theme';
import { TINTS } from './tints';
import { forceTint } from './forces';
import { usePresentSlide } from './view';

/**
 * Everything a person can do in the studio, as actions an assistant can take for them: the same changes the
 * interface makes, through the same stores, each change one undo step. An action has a name, a description
 * and parameters in the JSON Schema subset that AI function calling understands (Gemini `functionDeclarations`,
 * Anthropic and OpenAI tools), and `run` returns a short JSON-able result for the assistant to read.
 *
 * Variables are named by their name or their id; arrows by `from` and `to`, or by id. Words follow the
 * studio's terms: a link's polarity is `same` or `opposite`, a variable's role is `endogenous`, `policy` or
 * `exogenous`. An edition adds its own actions (its library, say) with `Edition.actions`.
 */

export interface ActionSchema {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array';
  description?: string;
  enum?: string[];
  items?: ActionSchema;
  properties?: Record<string, ActionSchema>;
  required?: string[];
  nullable?: boolean;
}

export interface StudioAction {
  name: string;
  description: string;
  parameters?: ActionSchema & { type: 'object' };
  /** Only reads: changes nothing on screen or in the model. */
  readOnly?: boolean;
  run: (args: Record<string, unknown>) => unknown | Promise<unknown>;
}

/** A refusal the assistant can read and correct, such as an unknown variable. */
export class ActionError extends Error {}

const fail = (message: string): never => {
  throw new ActionError(message);
};

// --- reading and resolving -----------------------------------------------------------------------------

const studio = () => useStudio.getState();
const model = () => studio().model;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

function factorOf(ref: unknown, m = model()): Factor {
  if (typeof ref !== 'string' || !ref.trim()) fail('Name the variable by its name or id.');
  const r = ref as string;
  const f = m.factors.find((x) => x.id === r) ?? m.factors.find((x) => norm(x.label) === norm(r));
  return f ?? fail(`There is no variable "${r}". Variables: ${m.factors.map((x) => x.label).join(', ') || 'none'}.`);
}

function linkOf(args: Record<string, unknown>, m = model()): CausalLink {
  if (typeof args.link === 'string') {
    const l = m.links.find((x) => x.id === args.link);
    if (l) return l;
  }
  const from = factorOf(args.from, m);
  const to = factorOf(args.to, m);
  return m.links.find((l) => l.source === from.id && l.target === to.id) ?? fail(`There is no arrow from "${from.label}" to "${to.label}".`);
}

const ROLE_IN: Record<string, FactorRole> = { endogenous: 'dynamic', policy: 'lever', exogenous: 'external' };
const ROLE_OUT: Record<FactorRole, string> = { dynamic: 'endogenous', lever: 'policy', external: 'exogenous' };
const STRENGTH_IN: Record<string, LinkStrength> = { weak: 'gentle', normal: 'normal', strong: 'strong' };
const STRENGTH_OUT: Record<LinkStrength, string> = { gentle: 'weak', normal: 'normal', strong: 'strong' };
const DELAY_IN: Record<string, LinkDelay> = { none: 'instant', short: 'short', long: 'long' };
const DELAY_OUT: Record<LinkDelay, string> = { instant: 'none', short: 'short', long: 'long' };
const INDICATOR_IN: Record<string, 1 | -1 | 0> = { 'higher-is-better': 1, 'lower-is-better': -1, none: 0 };
const INDICATOR_OUT = (d: Factor['desirability']) => (d === 1 ? 'higher-is-better' : d === -1 ? 'lower-is-better' : 'none');
const TIME_UNITS = ['Weeks', 'Months', 'Quarters', 'Years'];
const round = (v: number) => Math.round(v * 100) / 100;

function pick<T>(value: unknown, map: Record<string, T>, what: string): T {
  if (typeof value === 'string' && value in map) return map[value];
  return fail(`${what} must be one of: ${Object.keys(map).join(', ')}.`);
}

const num = (value: unknown, what: string): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fail(`${what} must be a number.`);

/** The model as the assistant reads it: names and terms instead of internal fields. */
export function describeModel(m: ScenarioModel = model()) {
  const name = (id: string) => m.factors.find((f) => f.id === id)?.label ?? id;
  const loops = engineFor(m).loops(m);
  return {
    title: m.meta.title,
    description: m.meta.description,
    question: m.meta.question ?? '',
    boundary: m.meta.boundary ?? '',
    horizon: m.meta.horizon,
    timeUnit: m.meta.timeUnit,
    variables: m.factors.map((f) => ({
      id: f.id,
      name: f.label,
      // How it is computed: a plain variable with causes is a level (0 to 100, moves towards where its causes push it).
      kind: kindOf(f, m.links.some((l) => l.target === f.id)),
      role: ROLE_OUT[f.role],
      start: f.initial,
      ...(f.unit ? { unit: f.unit } : {}),
      ...(f.min === null ? { min: null } : f.min !== undefined ? { min: f.min } : {}),
      ...(f.max != null ? { max: f.max } : {}),
      ...(f.formula ? { formula: f.formula } : {}),
      // An uploaded series (B-048): only what it does and its size, never the file's own text.
      ...(f.data
        ? { data: { use: f.data.mode === 'follow' ? 'follows-uploaded-series' : 'compared-with-uploaded-series', rows: f.data.points?.length ?? 0 } }
        : {}),
      indicator: INDICATOR_OUT(f.desirability),
      colour: f.tint,
      ...(f.note ? { note: f.note } : {}),
      position: f.position,
    })),
    links: m.links.map((l) => ({
      id: l.id,
      from: name(l.source),
      to: name(l.target),
      polarity: l.polarity === 1 ? 'same' : 'opposite',
      strength: STRENGTH_OUT[l.strength],
      delay: DELAY_OUT[l.delay],
      ...(l.rate !== undefined ? { rate: l.rate } : {}),
      ...(l.delayTime !== undefined ? { delayTime: l.delayTime } : {}),
      ...(l.limit ? { effect: 'limit' } : {}),
    })),
    loops: loops.map((l) => ({ code: l.code, type: l.type, name: l.label ?? m.loopLabels[l.key] ?? '', variables: l.factorIds.map(name), delay: l.hasDelay })),
    comments: (m.notes ?? []).map((n) => ({ id: n.id, text: n.text, colour: n.tint ?? 'none', position: n.position })),
    drivingForces: (m.forces ?? []).map((f) => ({
      id: f.id,
      name: f.name,
      category: f.category,
      kind: f.kind,
      impact: f.impact,
      colour: forceTint(f, m.factors),
      variable: f.factorId ? name(f.factorId) : null,
    })),
    scenarioMatrix: m.scenarioMatrix
      ? {
          x: { ...m.scenarioMatrix.x, variable: name(m.scenarioMatrix.x.factorId) },
          y: { ...m.scenarioMatrix.y, variable: name(m.scenarioMatrix.y.factorId) },
          scenarios: Object.fromEntries(
            QUADRANTS.map((q) => {
              const { signposts, ...c } = m.scenarioMatrix!.scenarios[q];
              return [q, { ...c, signposts: (signposts ?? []).map((sp) => (sp.factorId ? { text: sp.text, variable: name(sp.factorId), direction: sp.direction, threshold: sp.threshold } : { text: sp.text })) }];
            }),
          ),
        }
      : null,
    strategies: m.scenarios.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description ?? '',
      values: Object.fromEntries(Object.entries(s.overrides).map(([id, o]) => [name(id), o.initial])),
    })),
  };
}

// --- placing new cards ---------------------------------------------------------------------------------

/**
 * Runs several store calls as one undo step: whatever history they push collapses to the state before the
 * first. The assistant's every action stays one Undo away, like a person's.
 */
function oneStep<T>(fn: () => T): T {
  const before = studio().past.length;
  const result = fn();
  const past = studio().past;
  if (past.length > before + 1) useStudio.setState({ past: past.slice(0, before + 1) });
  return result;
}

// --- variables -----------------------------------------------------------------------------------------

const VARIABLE_FIELDS: Record<string, ActionSchema> = {
  kind: { type: 'string', enum: ['stock', 'auxiliary'], description: 'A stock accumulates what flows in and out. Otherwise: without a unit or formula a level, which follows where its causes push it at once, between 0 and 100 (only stocks and // delays take time; in a loop without a stock one level accumulates); with a unit or formula an auxiliary, which follows its causes exactly.' },
  role: { type: 'string', enum: ['endogenous', 'policy', 'exogenous'], description: 'Endogenous: driven by the model. Policy: a choice the actor controls. Exogenous: set outside the system boundary.' },
  start: { type: 'number', description: 'Starting value, in the unit; without a unit an index from 0 to 100 where 50 is the middle: above or below it, a variable pushes its effects from the start.' },
  unit: { type: 'string', description: 'What the value counts, such as "clients" or "EUR". Empty for an index.' },
  min: { type: 'number', nullable: true, description: 'Lower limit (default 0); null lets the value go below zero.' },
  max: { type: 'number', nullable: true, description: 'Upper limit; null for none. An index without one stops at 100; null lets it grow above.' },
  formula: { type: 'string', description: 'An auxiliary\'s value as a formula over its causes, names in square brackets, e.g. "[Clients] * 0.05". Empty removes it.' },
  indicator: { type: 'string', enum: ['higher-is-better', 'lower-is-better', 'none'], description: 'Makes it a performance indicator for the wind tunnel.' },
  colour: { type: 'string', enum: TINTS as string[] },
  note: { type: 'string', description: 'A short definition or assumption, shown on hover.' },
  on_chart: { type: 'boolean', description: 'Show it in the behaviour-over-time chart.' },
  x: { type: 'number', description: 'Position on the map; leave out to place it on a free spot.' },
  y: { type: 'number' },
};

function variablePatch(args: Record<string, unknown>): Partial<Factor> {
  const p: Partial<Factor> = {};
  if (args.name !== undefined) p.label = String(args.name).trim() || fail('A variable needs a name.');
  if (args.kind !== undefined) p.kind = pick(args.kind, { stock: 'stock', auxiliary: 'auxiliary' } as const, 'kind');
  if (args.role !== undefined) p.role = pick(args.role, ROLE_IN, 'role');
  if (args.start !== undefined) p.initial = num(args.start, 'start');
  if (args.unit !== undefined) p.unit = String(args.unit).trim() || undefined;
  if (args.min !== undefined) p.min = args.min === null ? null : num(args.min, 'min');
  if (args.max !== undefined) p.max = args.max === null ? null : num(args.max, 'max');
  if (args.formula !== undefined) p.formula = String(args.formula).trim() || undefined;
  if (args.indicator !== undefined) p.desirability = pick(args.indicator, INDICATOR_IN, 'indicator');
  if (args.colour !== undefined) p.tint = pick(args.colour, Object.fromEntries(TINTS.map((t) => [t, t])) as Record<string, FactorTint>, 'colour');
  if (args.note !== undefined) p.note = String(args.note).trim() || undefined;
  if (args.on_chart !== undefined) p.pinnedToChart = !!args.on_chart;
  if (args.x !== undefined || args.y !== undefined) p.position = { x: num(args.x, 'x'), y: num(args.y, 'y') };
  return p;
}

function uniqueName(name: string, except?: string) {
  if (model().factors.some((f) => f.id !== except && norm(f.label) === norm(name))) fail(`A variable called "${name}" already exists.`);
}

// --- links ---------------------------------------------------------------------------------------------

const LINK_FIELDS: Record<string, ActionSchema> = {
  polarity: { type: 'string', enum: ['same', 'opposite'], description: 'Same: cause and effect move in the same direction. Opposite: in opposite directions.' },
  strength: { type: 'string', enum: ['weak', 'normal', 'strong'] },
  delay: { type: 'string', enum: ['none', 'short', 'long'] },
  rate: { type: 'number', nullable: true, description: 'Exact effect in percent, in place of the strength (into a stock: the share that flows per time unit). Null removes it.' },
  delay_time: { type: 'number', nullable: true, description: 'Exact delay in time units, in place of the delay. Null removes it.' },
  effect: {
    type: 'string',
    enum: ['push', 'limit'],
    description: 'Push (the default): the cause pushes the effect up or down. Limit: the cause brakes the effect\'s growth, multiplying it by (1 - cause/maximum), so a reinforcing loop with a limit levels off in an S-curve; the polarity plays no part and loops count a limit as opposite.',
  },
};

function linkPatch(args: Record<string, unknown>): Partial<CausalLink> {
  const p: Partial<CausalLink> = {};
  if (args.polarity !== undefined) p.polarity = pick(args.polarity, { same: 1, opposite: -1 } as const, 'polarity');
  if (args.strength !== undefined) p.strength = pick(args.strength, STRENGTH_IN, 'strength');
  if (args.delay !== undefined) p.delay = pick(args.delay, DELAY_IN, 'delay');
  if (args.rate !== undefined) p.rate = args.rate === null ? undefined : num(args.rate, 'rate');
  if (args.delay_time !== undefined) p.delayTime = args.delay_time === null ? undefined : num(args.delay_time, 'delay_time');
  if (args.effect !== undefined) p.limit = pick(args.effect, { push: false, limit: true } as const, 'effect') || undefined;
  return p;
}

const ref = (description: string): ActionSchema => ({ type: 'string', description });
const FROM_TO = { from: ref('The cause: a variable name or id.'), to: ref('The effect: a variable name or id.') };

// --- simulation ----------------------------------------------------------------------------------------

/** A compact reading of a run: each variable's start, end, lowest and highest value, and a few samples. */
function readRun(m: ScenarioModel, nudges: LiveNudge[], overrides: Record<string, { initial?: number }> = {}, only?: string[]) {
  const engine = engineFor(m);
  const loops = engine.loops(m);
  const result = engine.run(m, { nudges, overrides, loops, noLimits: usePreferences.getState().noLimits });
  const n = result.times.length;
  const samples = 12;
  const at = Array.from({ length: samples + 1 }, (_, i) => Math.round((i / samples) * (n - 1)));
  const ids = only ?? m.factors.map((f) => f.id);
  const variables = Object.fromEntries(
    ids.map((id) => {
      const v = result.values[id] ?? [];
      return [
        m.factors.find((f) => f.id === id)?.label ?? id,
        { start: round(v[0]), end: round(v[n - 1]), lowest: round(Math.min(...v)), highest: round(Math.max(...v)), samples: at.map((i) => round(v[i])) },
      ];
    }),
  );
  // Which loop drives the behaviour when, as the periods on the band. Loops that tie read as "R1 + R2".
  const dominance = dominanceSegments(result)
    .filter((seg) => seg.keys.length)
    .map((seg) => ({ loop: seg.keys.map((k) => loops.find((l) => l.key === k)?.code ?? k).join(' + '), from: round(seg.from), to: round(seg.to) }));
  return { timeUnit: m.meta.timeUnit, horizon: m.meta.horizon, sampleTimes: at.map((i) => round(result.times[i])), variables, dominance };
}

function pulsesOf(args: Record<string, unknown>): LiveNudge[] {
  const list = Array.isArray(args.pulses) ? args.pulses : [];
  return list.map((p: Record<string, unknown>) => ({ factorId: factorOf(p.variable).id, time: num(p.time ?? 0, 'pulse time'), delta: num(p.change, 'pulse change') }));
}

// --- scenarios and strategies --------------------------------------------------------------------------

const AXIS: ActionSchema = {
  type: 'object',
  description: 'A critical uncertainty, carried by an exogenous variable.',
  properties: {
    variable: ref('An exogenous variable, by name or id.'),
    low_label: { type: 'string' },
    high_label: { type: 'string' },
    low: { type: 'number', description: 'The variable\'s value at the low pole.' },
    high: { type: 'number', description: 'The variable\'s value at the high pole.' },
  },
  required: ['variable'],
};

function axisOf(a: Record<string, unknown>, old?: ScenarioMatrix['x']): ScenarioMatrix['x'] {
  const f = factorOf(a.variable);
  if (f.role !== 'external') fail(`"${f.label}" is not exogenous; an axis of the scenario matrix needs an exogenous variable.`);
  const same = old?.factorId === f.id ? old : undefined;
  return {
    factorId: f.id,
    lowLabel: a.low_label !== undefined ? String(a.low_label) : (same?.lowLabel ?? 'Low'),
    highLabel: a.high_label !== undefined ? String(a.high_label) : (same?.highLabel ?? 'High'),
    low: a.low !== undefined ? num(a.low, 'low') : (same?.low ?? round(f.initial * 0.5)),
    high: a.high !== undefined ? num(a.high, 'high') : (same?.high ?? round(f.initial * 1.5)),
  };
}

function strategyValues(values: unknown): Record<string, { initial: number }> {
  if (values == null) return {};
  // A list of { variable, value } (as declared), or a plain map of name to value.
  const pairs: [unknown, unknown][] = Array.isArray(values)
    ? values.map((p: Record<string, unknown>) => [p?.variable, p?.value])
    : typeof values === 'object'
      ? Object.entries(values as Record<string, unknown>)
      : fail('values lists the policy variables this strategy sets, each with its value.');
  return Object.fromEntries(
    pairs.map(([k, v]) => {
      const f = factorOf(k);
      if (f.role !== 'lever') fail(`"${f.label}" is not a policy variable; a strategy sets only policy variables.`);
      return [f.id, { initial: num(v, `value of ${f.label}`) }];
    }),
  );
}

/** A scenario of the matrix by its quadrant (q1..q4) or its name. */
function quadrantOf(ref: unknown): Quadrant {
  const m = model().scenarioMatrix ?? fail('There is no scenario matrix yet.');
  const r = String(ref ?? '');
  return (QUADRANTS as string[]).includes(r)
    ? (r as Quadrant)
    : (QUADRANTS.find((q) => norm(m.scenarios[q].name) === norm(r)) ?? fail(`There is no scenario "${r}". Scenarios: ${QUADRANTS.map((q) => m.scenarios[q].name || q).join(', ')}.`));
}

function strategyOf(ref: unknown) {
  const r = String(ref ?? '');
  return model().scenarios.find((s) => s.id === r) ?? model().scenarios.find((s) => norm(s.name) === norm(r)) ?? fail(`There is no strategy "${r}".`);
}

// --- models --------------------------------------------------------------------------------------------

function starters(locale: Locale) {
  const folders = [
    { id: 'starters', models: BUILTIN_TEMPLATES.map((m) => localizeStarter(m, locale)) },
    ...(getEdition().starterFolders ?? []).map((f) => ({ id: f.id, models: f.models(locale) })),
  ];
  return folders.flatMap((f) => f.models.map((m) => ({ folder: f.id, model: m })));
}

const STEP_IDS = STEPS.map((s) => s.id);

// --- driving forces ------------------------------------------------------------------------------------

const FORCE_FIELDS: Record<string, ActionSchema> = {
  category: { type: 'string', enum: [...STEEP], description: 'The STEEP sector.' },
  kind: { type: 'string', enum: FORCE_KINDS, description: 'predetermined: it will happen, only its pace is open. uncertainty: a critical uncertainty that can go either way.' },
  impact: { type: 'integer', description: `Impact on the research question, 1 (small) to ${MAX_IMPACT} (decisive).` },
  colour: { type: 'string', enum: TINTS as string[], description: 'The force\'s colour. A force on the map shares its variable\'s colour, so this recolours the variable too; an unplaced force hands it to its variable when placed.' },
};

function forceOf(ref: unknown): DrivingForce {
  const forces = model().forces ?? [];
  const r = typeof ref === 'string' ? ref : fail('Name the force by its name or id.');
  return (
    forces.find((f) => f.id === r) ??
    forces.find((f) => norm(f.name) === norm(r)) ??
    fail(`There is no driving force "${r}". Forces: ${forces.map((f) => f.name).join(', ') || 'none'}.`)
  );
}

function forcePatch(args: Record<string, unknown>): Partial<Omit<DrivingForce, 'id' | 'factorId'>> {
  const p: Partial<Omit<DrivingForce, 'id' | 'factorId'>> = {};
  if (args.name !== undefined) p.name = String(args.name).trim().slice(0, 120);
  if (args.category !== undefined) p.category = pick(args.category, Object.fromEntries(STEEP.map((c) => [c, c])), 'category');
  if (args.kind !== undefined) p.kind = pick(args.kind, Object.fromEntries(FORCE_KINDS.map((k) => [k, k])), 'kind');
  if (args.impact !== undefined) p.impact = Math.max(1, Math.min(MAX_IMPACT, Math.round(num(args.impact, 'impact'))));
  if (args.colour !== undefined) p.tint = pick(args.colour, Object.fromEntries(TINTS.map((t) => [t, t])) as Record<string, FactorTint>, 'colour');
  return p;
}

// --- the catalogue -------------------------------------------------------------------------------------

export const STUDIO_ACTIONS: StudioAction[] = [
  {
    name: 'read_model',
    readOnly: true,
    description: 'Reads the open model as it is now: framing, driving forces, variables, arrows, feedback loops, comments, scenario matrix and strategies. Use it after changes to see the result.',
    run: () => describeModel(),
  },
  {
    name: 'add_variable',
    description: 'Adds a variable to the causal loop diagram.',
    parameters: { type: 'object', properties: { name: { type: 'string' }, ...VARIABLE_FIELDS }, required: ['name'] },
    run: (args) => {
      const name = String(args.name ?? '').trim() || fail('A variable needs a name.');
      uniqueName(name);
      const patch = variablePatch(args);
      return oneStep(() => {
        const id = studio().addFactor(patch.position ?? freeSpot(model()), name);
        if (Object.keys(patch).length) studio().updateFactor(id, patch);
        return { id, name };
      });
    },
  },
  {
    name: 'update_variable',
    description: 'Changes a variable: rename it, or set its kind, role, starting value, unit, limits, formula, indicator, colour, note, chart visibility or position.',
    parameters: { type: 'object', properties: { variable: ref('The variable, by name or id.'), name: { type: 'string', description: 'A new name.' }, ...VARIABLE_FIELDS }, required: ['variable'] },
    run: (args) => {
      const f = factorOf(args.variable);
      const patch = variablePatch(args);
      if (patch.label) uniqueName(patch.label, f.id);
      if (!Object.keys(patch).length) fail('Say what to change.');
      studio().updateFactor(f.id, patch);
      return { updated: patch.label ?? f.label };
    },
  },
  {
    name: 'delete_variable',
    description: 'Deletes a variable with every arrow to or from it.',
    parameters: { type: 'object', properties: { variable: ref('The variable, by name or id.') }, required: ['variable'] },
    run: (args) => {
      const f = factorOf(args.variable);
      studio().deleteFactor(f.id);
      return { deleted: f.label };
    },
  },
  {
    name: 'add_link',
    description: 'Draws a causal link (arrow) from a cause to an effect.',
    parameters: { type: 'object', properties: { ...FROM_TO, ...LINK_FIELDS }, required: ['from', 'to'] },
    run: (args) => {
      const from = factorOf(args.from);
      const to = factorOf(args.to);
      if (from.id === to.id) fail('An arrow needs two different variables.');
      if (model().links.some((l) => l.source === from.id && l.target === to.id)) fail(`There already is an arrow from "${from.label}" to "${to.label}"; change it with update_link.`);
      const patch = linkPatch(args);
      return oneStep(() => {
        studio().addLink(from.id, to.id);
        const link = model().links.find((l) => l.source === from.id && l.target === to.id)!;
        if (Object.keys(patch).length) studio().updateLink(link.id, patch);
        return { id: link.id, from: from.label, to: to.label };
      });
    },
  },
  {
    name: 'update_link',
    description: 'Changes an arrow: its polarity, strength, delay, effect (push or limit), exact rate or delay time, or moves its cause or effect to another variable.',
    parameters: {
      type: 'object',
      properties: {
        ...FROM_TO,
        link: ref('Or the arrow\'s id.'),
        new_from: ref('Move the arrow\'s cause to this variable.'),
        new_to: ref('Move the arrow\'s effect to this variable.'),
        ...LINK_FIELDS,
      },
    },
    run: (args) => {
      const link = linkOf(args);
      const patch = linkPatch(args);
      return oneStep(() => {
        if (args.new_from !== undefined) studio().redockLink(link.id, 'source', factorOf(args.new_from).id);
        if (args.new_to !== undefined) studio().redockLink(link.id, 'target', factorOf(args.new_to).id);
        if (Object.keys(patch).length) studio().updateLink(link.id, patch);
        const now = model().links.find((l) => l.id === link.id)!;
        if (args.new_from === undefined && args.new_to === undefined && !Object.keys(patch).length) fail('Say what to change.');
        return { id: now.id, from: factorOf(now.source).label, to: factorOf(now.target).label };
      });
    },
  },
  {
    name: 'delete_link',
    description: 'Deletes an arrow.',
    parameters: { type: 'object', properties: { ...FROM_TO, link: ref('Or the arrow\'s id.') } },
    run: (args) => {
      const link = linkOf(args);
      studio().deleteLink(link.id);
      return { deleted: link.id };
    },
  },
  {
    name: 'add_comment',
    description: 'Adds a comment box (markdown text) to the map. It does not affect the model\'s behaviour.',
    parameters: {
      type: 'object',
      properties: { text: { type: 'string' }, colour: { type: 'string', enum: TINTS as string[] }, width: { type: 'number' }, x: { type: 'number' }, y: { type: 'number' } },
      required: ['text'],
    },
    run: (args) => {
      const width = args.width !== undefined ? Math.min(640, Math.max(120, num(args.width, 'width'))) : 220;
      const pos = args.x !== undefined && args.y !== undefined ? { x: num(args.x, 'x'), y: num(args.y, 'y') } : freeSpot(model(), width, 80);
      return oneStep(() => {
        const id = studio().addNote(pos, String(args.text ?? ''));
        const patch = { width, ...(args.colour ? { tint: pick(args.colour, Object.fromEntries(TINTS.map((t) => [t, t])) as Record<string, FactorTint>, 'colour') } : {}) };
        studio().updateNote(id, patch);
        return { id };
      });
    },
  },
  {
    name: 'update_comment',
    description: 'Changes a comment box\'s text, colour, width or position.',
    parameters: {
      type: 'object',
      properties: { comment: ref('The comment\'s id.'), text: { type: 'string' }, colour: { type: 'string', enum: TINTS as string[] }, width: { type: 'number' }, x: { type: 'number' }, y: { type: 'number' } },
      required: ['comment'],
    },
    run: (args) => {
      const note = (model().notes ?? []).find((n) => n.id === args.comment) ?? fail(`There is no comment "${String(args.comment)}".`);
      const patch = {
        ...(args.text !== undefined ? { text: String(args.text) } : {}),
        ...(args.colour !== undefined ? { tint: pick(args.colour, Object.fromEntries(TINTS.map((t) => [t, t])) as Record<string, FactorTint>, 'colour') } : {}),
        ...(args.width !== undefined ? { width: Math.min(640, Math.max(120, num(args.width, 'width'))) } : {}),
        ...(args.x !== undefined || args.y !== undefined ? { position: { x: num(args.x, 'x'), y: num(args.y, 'y') } } : {}),
      };
      studio().updateNote(note.id, patch);
      return { updated: note.id };
    },
  },
  {
    name: 'delete_comment',
    description: 'Deletes a comment box.',
    parameters: { type: 'object', properties: { comment: ref('The comment\'s id.') }, required: ['comment'] },
    run: (args) => {
      const note = (model().notes ?? []).find((n) => n.id === args.comment) ?? fail(`There is no comment "${String(args.comment)}".`);
      studio().deleteNote(note.id);
      return { deleted: note.id };
    },
  },
  {
    name: 'arrange_variables',
    description: 'Moves one or more variables to new positions on the map, as one step.',
    parameters: {
      type: 'object',
      properties: {
        positions: {
          type: 'array',
          items: { type: 'object', properties: { variable: ref('By name or id.'), x: { type: 'number' }, y: { type: 'number' } }, required: ['variable', 'x', 'y'] },
        },
      },
      required: ['positions'],
    },
    run: (args) => {
      const list = Array.isArray(args.positions) ? (args.positions as Record<string, unknown>[]) : fail('positions is a list.');
      const moves = Object.fromEntries(list.map((p) => [factorOf(p.variable).id, { x: num(p.x, 'x'), y: num(p.y, 'y') }]));
      studio().pushHistory(model());
      studio().placeCards(moves, {});
      return { moved: Object.keys(moves).length };
    },
  },
  {
    name: 'set_framing',
    description: 'Sets the model\'s title, description, research question, system boundary, time horizon or time unit.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        question: { type: 'string', description: 'The research question the model helps to answer.' },
        boundary: { type: 'string', description: 'What lies inside the system boundary, and what is left out.' },
        horizon: { type: 'number', description: 'How far the simulation runs, in time units (4 to 120).' },
        time_unit: { type: 'string', enum: TIME_UNITS },
      },
    },
    run: (args) => {
      const m = model();
      const meta = { ...m.meta };
      if (args.title !== undefined) meta.title = String(args.title);
      if (args.description !== undefined) meta.description = String(args.description);
      if (args.question !== undefined) meta.question = String(args.question);
      if (args.boundary !== undefined) meta.boundary = String(args.boundary);
      if (args.horizon !== undefined) meta.horizon = Math.max(4, Math.min(120, Math.round(num(args.horizon, 'horizon'))));
      if (args.time_unit !== undefined) meta.timeUnit = pick(args.time_unit, Object.fromEntries(TIME_UNITS.map((u) => [u, u])), 'time_unit');
      studio().patchModel({ meta });
      return { title: meta.title, horizon: meta.horizon, timeUnit: meta.timeUnit };
    },
  },
  {
    name: 'add_force',
    description: 'Adds a driving force to the framing panel: a force from outside the system boundary that acts on the research question.',
    parameters: { type: 'object', properties: { name: { type: 'string' }, ...FORCE_FIELDS }, required: ['name'] },
    run: (args) => {
      const patch = forcePatch({ category: 'social', kind: 'uncertainty', impact: 3, ...args });
      if (!patch.name) fail('A driving force needs a name.');
      const id = studio().addForce(patch);
      return { id, name: patch.name };
    },
  },
  {
    name: 'update_force',
    description: 'Changes a driving force: its name, STEEP category, kind, impact or colour.',
    parameters: { type: 'object', properties: { force: ref('The force, by name or id.'), name: { type: 'string', description: 'A new name.' }, ...FORCE_FIELDS }, required: ['force'] },
    run: (args) => {
      const f = forceOf(args.force);
      const patch = forcePatch(args);
      if (patch.name === '') fail('A driving force needs a name.');
      if (!Object.keys(patch).length) fail('Say what to change.');
      studio().updateForce(f.id, patch);
      return { updated: patch.name ?? f.name };
    },
  },
  {
    name: 'delete_force',
    description: 'Deletes a driving force. A variable placed from it stays on the map.',
    parameters: { type: 'object', properties: { force: ref('The force, by name or id.') }, required: ['force'] },
    run: (args) => {
      const f = forceOf(args.force);
      studio().deleteForce(f.id);
      return { deleted: f.name };
    },
  },
  {
    name: 'place_force',
    description: 'Places a driving force on the map as an exogenous variable without causes, linked to the force, so it can become a scenario axis. A force already placed selects its variable instead.',
    parameters: { type: 'object', properties: { force: ref('The force, by name or id.') }, required: ['force'] },
    run: (args) => {
      const placed = studio().placeForce(forceOf(args.force).id) ?? fail('That force no longer exists.');
      return { variable: factorOf(placed.factorId).label, created: placed.created };
    },
  },
  {
    name: 'name_loop',
    description: 'Names a feedback loop, found by its code (R1, B2) as read_model lists them. An empty name removes the name.',
    parameters: { type: 'object', properties: { loop: ref('The loop\'s code, such as R1.'), name: { type: 'string' } }, required: ['loop', 'name'] },
    run: (args) => {
      const m = model();
      const loop = engineFor(m).loops(m).find((l) => l.code.toLowerCase() === String(args.loop).trim().toLowerCase()) ?? fail(`There is no loop "${String(args.loop)}".`);
      studio().setLoopLabel(loop.key, String(args.name ?? '').trim());
      return { loop: loop.code, name: String(args.name ?? '').trim() };
    },
  },
  {
    name: 'analyse_loops',
    readOnly: true,
    description: 'Lists the feedback loops (reinforcing R, balancing B) with their variables and delays, and the system archetypes the studio recognises.',
    run: () => {
      const m = model();
      const engine = engineFor(m);
      const loops = engine.loops(m);
      const name = (id: string) => m.factors.find((f) => f.id === id)?.label ?? id;
      const code = (key?: string) => loops.find((l) => l.key === key)?.code;
      return {
        loops: loops.map((l) => ({ code: l.code, type: l.type === 'R' ? 'reinforcing' : 'balancing', name: m.loopLabels[l.key] ?? '', variables: l.factorIds.map(name), delay: l.hasDelay })),
        archetypes: engine.archetypes(m, loops).map((a) => ({ type: a.type, loops: Object.fromEntries(Object.entries(a.roles).map(([r, k]) => [r, code(k)])), variables: a.involvedFactorIds.map(name) })),
      };
    },
  },
  {
    name: 'simulate',
    description:
      'Runs the simulation and returns each variable\'s behaviour over time (start, end, lowest, highest, samples) and which loop dominates when. Optional pulses change a variable by an amount at a moment. With show=true it also opens the chart under the map and plays the run there.',
    parameters: {
      type: 'object',
      properties: {
        pulses: {
          type: 'array',
          items: {
            type: 'object',
            properties: { variable: ref('By name or id.'), time: { type: 'number', description: 'When, in time units (default 0).' }, change: { type: 'number', description: 'How much to add (negative to take away).' } },
            required: ['variable', 'change'],
          },
        },
        variables: { type: 'array', items: { type: 'string' }, description: 'Only report these variables (default: all).' },
        show: { type: 'boolean', description: 'Open the simulation on screen and play it (default true).' },
      },
    },
    run: (args) => {
      const m = model();
      const nudges = pulsesOf(args);
      const only = Array.isArray(args.variables) ? (args.variables as unknown[]).map((v) => factorOf(v).id) : undefined;
      if (args.show !== false) {
        if (studio().step !== 'map') studio().setStep('map');
        useRun.getState().reset();
        useRun.setState({ open: true, nudges, playing: true, time: 0 });
      }
      return readRun(m, nudges, {}, only);
    },
  },
  {
    name: 'control_simulation',
    description: 'Controls the simulation on screen: open or close the panel, play, pause, restart, jump to a moment, set the speed, apply a pulse now, or test a disturbance: restart the run with one step on one variable (the model itself does not change).',
    parameters: {
      type: 'object',
      properties: {
        open: { type: 'boolean' },
        play: { type: 'boolean' },
        restart: { type: 'boolean', description: 'Back to time 0 without pulses or prediction.' },
        time: { type: 'number' },
        speed: { type: 'number', description: '1 (normal) or 2 (double speed).' },
        pulse: { type: 'object', properties: { variable: ref('By name or id.'), change: { type: 'number' } }, required: ['variable', 'change'] },
        disturbance: {
          type: 'object',
          description: 'A step test: the run starts over and plays, with only this step. Change in the variable\'s own units (10 is 10 points of an index); at defaults to 1.',
          properties: { variable: ref('By name or id.'), change: { type: 'number' }, at: { type: 'number' } },
          required: ['variable', 'change'],
        },
      },
    },
    run: (args) => {
      const run = useRun.getState();
      if (args.restart) run.reset();
      if (args.open !== undefined) run.setOpen(!!args.open);
      if (args.time !== undefined) run.setTime(Math.max(0, Math.min(model().meta.horizon, num(args.time, 'time'))));
      if (args.speed !== undefined) run.setSpeed(Number(args.speed) === 2 ? 2 : 1);
      if (args.pulse) {
        const p = args.pulse as Record<string, unknown>;
        run.nudge(factorOf(p.variable).id, num(p.change, 'change'));
      }
      if (args.disturbance) {
        const d = args.disturbance as Record<string, unknown>;
        const at = d.at === undefined ? 1 : num(d.at, 'at');
        run.disturb(factorOf(d.variable).id, num(d.change, 'change'), Math.max(0, Math.min(model().meta.horizon, at)));
      }
      if (args.play !== undefined) run.setPlaying(!!args.play);
      const now = useRun.getState();
      return { open: now.open, playing: now.playing, time: round(now.time), pulses: now.nudges.length };
    },
  },
  {
    name: 'predict',
    description: 'Records the member\'s prediction of one variable\'s behaviour before the simulation runs, as the studio asks; then the run plays to compare.',
    parameters: { type: 'object', properties: { variable: ref('By name or id.'), shape: { type: 'string', enum: SHAPES as string[] } }, required: ['variable', 'shape'] },
    run: (args) => {
      const f = factorOf(args.variable);
      const shape = pick(args.shape, Object.fromEntries(SHAPES.map((s) => [s, s])) as Record<string, Shape>, 'shape');
      if (studio().step !== 'map') studio().setStep('map');
      useRun.getState().reset();
      useRun.getState().setOpen(true);
      useRun.getState().predict({ factorId: f.id, shape });
      return { predicted: f.label, shape };
    },
  },
  {
    name: 'set_scenario_matrix',
    description:
      'Sets up or changes the scenario matrix: two critical uncertainties (axes x and y, each an exogenous variable with a low and a high pole) and the names and narratives of the four scenarios: q1 top left (x low, y high), q2 top right, q3 bottom left, q4 bottom right. remove=true deletes the matrix.',
    parameters: {
      type: 'object',
      properties: {
        x: AXIS,
        y: AXIS,
        scenarios: {
          type: 'object',
          properties: Object.fromEntries(
            QUADRANTS.map((q) => [q, { type: 'object', properties: { name: { type: 'string' }, narrative: { type: 'string' } } } as ActionSchema]),
          ),
        },
        remove: { type: 'boolean' },
      },
    },
    run: (args) => {
      if (args.remove) {
        studio().patchModel({ scenarioMatrix: undefined });
        return { removed: true };
      }
      const old = model().scenarioMatrix;
      const x = args.x ? axisOf(args.x as Record<string, unknown>, old?.x) : (old?.x ?? fail('Give the x axis.'));
      const y = args.y ? axisOf(args.y as Record<string, unknown>, old?.y) : (old?.y ?? fail('Give the y axis.'));
      if (x.factorId === y.factorId) fail('The two axes need two different exogenous variables.');
      const given = (args.scenarios ?? {}) as Partial<Record<Quadrant, { name?: string; narrative?: string }>>;
      const scenarios = Object.fromEntries(
        QUADRANTS.map((q) => [q, { ...old?.scenarios[q], name: given[q]?.name ?? old?.scenarios[q].name ?? '', narrative: given[q]?.narrative ?? old?.scenarios[q].narrative ?? '' }]),
      ) as ScenarioMatrix['scenarios'];
      studio().patchModel({ scenarioMatrix: { x, y, scenarios } });
      return { x: factorOf(x.factorId).label, y: factorOf(y.factorId).label, scenarios };
    },
  },
  {
    name: 'add_signpost',
    description: `Adds a signpost to a scenario of the matrix: an observable early sign that this future is arriving, at most ${MAX_SIGNPOSTS} per scenario. It may watch a variable rising above or falling below a threshold in that variable's own unit. The studio never matches signposts automatically.`,
    parameters: {
      type: 'object',
      properties: {
        scenario: ref('The quadrant (q1..q4) or the scenario\'s name.'),
        text: { type: 'string', description: 'The observable event, e.g. "Client budgets rising above 70".' },
        variable: ref('Optional: the variable it watches, by name or id.'),
        direction: { type: 'string', enum: ['above', 'below'] },
        threshold: { type: 'number', description: 'With a variable: the threshold, in its own unit.' },
      },
      required: ['scenario', 'text'],
    },
    run: (args) => {
      const q = quadrantOf(args.scenario);
      const m = model().scenarioMatrix!;
      const list = m.scenarios[q].signposts ?? [];
      if (list.length >= MAX_SIGNPOSTS) fail(`This scenario already has ${MAX_SIGNPOSTS} signposts, the most it can hold. Remove one first.`);
      const text = String(args.text ?? '').trim().slice(0, 200) || fail('A signpost needs a text.');
      const f = args.variable === undefined || args.variable === '' ? undefined : factorOf(args.variable);
      const sign = f
        ? { text, factorId: f.id, direction: args.direction === 'below' ? ('below' as const) : ('above' as const), threshold: num(args.threshold, 'threshold') }
        : { text };
      studio().patchModel({ scenarioMatrix: { ...m, scenarios: { ...m.scenarios, [q]: { ...m.scenarios[q], signposts: [...list, sign] } } } });
      return { scenario: m.scenarios[q].name || q, signposts: list.length + 1 };
    },
  },
  {
    name: 'remove_signpost',
    description: 'Removes a signpost from a scenario of the matrix, by its number (1 is the first) or its text.',
    parameters: {
      type: 'object',
      properties: { scenario: ref('The quadrant (q1..q4) or the scenario\'s name.'), signpost: { type: 'string', description: 'Its number from 1, or its text.' } },
      required: ['scenario', 'signpost'],
    },
    run: (args) => {
      const q = quadrantOf(args.scenario);
      const m = model().scenarioMatrix!;
      const list = m.scenarios[q].signposts ?? [];
      const r = String(args.signpost ?? '');
      const byText = list.findIndex((sp) => norm(sp.text) === norm(r));
      const i = byText >= 0 ? byText : /^\d+$/.test(r.trim()) ? Number(r) - 1 : -1;
      if (!list[i]) fail(`There is no signpost "${r}" in this scenario. Signposts: ${list.map((sp, j) => `${j + 1}. ${sp.text}`).join('; ') || 'none'}.`);
      const rest = list.filter((_, j) => j !== i);
      studio().patchModel({ scenarioMatrix: { ...m, scenarios: { ...m.scenarios, [q]: { ...m.scenarios[q], signposts: rest.length ? rest : undefined } } } });
      return { removed: list[i].text, scenario: m.scenarios[q].name || q };
    },
  },
  {
    name: 'add_strategy',
    description: 'Adds a strategy for the wind tunnel: a name and the values it gives to policy variables.',
    parameters: {
      type: 'object',
      properties: { name: { type: 'string' }, description: { type: 'string' }, values: { type: 'array', description: 'The value this strategy gives each policy variable it sets.', items: { type: 'object', properties: { variable: { type: 'string', description: 'A policy variable, by name or id.' }, value: { type: 'number' } }, required: ['variable', 'value'] } } },
      required: ['name'],
    },
    run: (args) => {
      const name = String(args.name ?? '').trim() || fail('A strategy needs a name.');
      const overrides = strategyValues(args.values);
      const list = model().scenarios;
      const id = `s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const colorIndex = list.length % 6;
      studio().patchModel({ scenarios: [...list, { id, name, description: String(args.description ?? ''), colorIndex, overrides }] });
      return { id, name };
    },
  },
  {
    name: 'update_strategy',
    description: 'Renames a strategy, changes its description, or sets the values it gives to policy variables (values given replace those for the same variables).',
    parameters: {
      type: 'object',
      properties: { strategy: ref('By name or id.'), name: { type: 'string' }, description: { type: 'string' }, values: { type: 'array', description: 'The value this strategy gives each policy variable it sets.', items: { type: 'object', properties: { variable: { type: 'string', description: 'A policy variable, by name or id.' }, value: { type: 'number' } }, required: ['variable', 'value'] } }, clear_values: { type: 'boolean' } },
      required: ['strategy'],
    },
    run: (args) => {
      const s = strategyOf(args.strategy);
      const next = {
        ...s,
        ...(args.name !== undefined ? { name: String(args.name).trim() || s.name } : {}),
        ...(args.description !== undefined ? { description: String(args.description) } : {}),
        overrides: { ...(args.clear_values ? {} : s.overrides), ...strategyValues(args.values) },
      };
      studio().patchModel({ scenarios: model().scenarios.map((x) => (x.id === s.id ? next : x)) });
      return { updated: next.name };
    },
  },
  {
    name: 'delete_strategy',
    description: 'Deletes a strategy.',
    parameters: { type: 'object', properties: { strategy: ref('By name or id.') }, required: ['strategy'] },
    run: (args) => {
      const s = strategyOf(args.strategy);
      studio().patchModel({ scenarios: model().scenarios.filter((x) => x.id !== s.id) });
      return { deleted: s.name };
    },
  },
  {
    name: 'wind_tunnel',
    readOnly: true,
    description: 'Tests every strategy in every scenario and returns the ratings (-2 to +2 on the performance indicators) and each strategy\'s verdict: robust, fragile or not robust. Needs a scenario matrix and at least one indicator.',
    run: () => {
      const m = model();
      const res = engineFor(m).windtunnel(m);
      if (!res) return { ready: false, reason: !m.scenarioMatrix ? 'There is no scenario matrix yet.' : 'No variable is a performance indicator yet.' };
      const name = (id: string) => m.scenarios.find((s) => s.id === id)?.name ?? id;
      return {
        ready: true,
        indicators: res.indicatorIds.map((id) => factorOf(id).label),
        strategies: m.scenarios.map((s) => ({
          strategy: s.name,
          verdict: res.robustness[s.id],
          ratings: Object.fromEntries(res.cells.filter((c) => c.strategyId === s.id).map((c) => [m.scenarioMatrix!.scenarios[c.quadrant].name || c.quadrant, c.rating])),
        })),
        note: res.cells.length ? undefined : `No strategies yet: add one with add_strategy (${name('')}).`,
      };
    },
  },
  {
    name: 'go_to',
    description: 'Shows a step of the studio: projects, forces (driving forces and their STEEP radar), map (the causal loop diagram), futures (scenarios), stress (wind tunnel), present (presentation) or settings. Editions may add screens.',
    parameters: { type: 'object', properties: { step: { type: 'string', enum: [...STEP_IDS, ...(getEdition().screens ?? []).map((s) => s.id)] } }, required: ['step'] },
    run: (args) => {
      const step = String(args.step);
      if ((STEP_IDS as string[]).includes(step)) studio().setStep(step as StepId);
      else if ((getEdition().screens ?? []).some((s) => s.id === step)) studio().setScreen(step);
      else fail(`Unknown step "${step}".`);
      return { showing: step };
    },
  },
  {
    name: 'select',
    description: 'Selects a variable, an arrow, a loop or a comment on the map so its details open in the side panel, or several variables at once. Nothing given clears the selection.',
    parameters: {
      type: 'object',
      properties: {
        variable: ref('By name or id.'),
        variables: { type: 'array', items: { type: 'string' } },
        ...FROM_TO,
        loop: ref('A loop code such as R1.'),
        comment: ref('A comment id.'),
      },
    },
    run: (args) => {
      const s = studio();
      if (s.step !== 'map') s.setStep('map');
      if (Array.isArray(args.variables)) {
        const ids = (args.variables as unknown[]).map((v) => factorOf(v).id);
        studio().selectGroup(ids, []);
        return { selected: ids.length };
      }
      if (args.variable !== undefined) return studio().select({ kind: 'factor', id: factorOf(args.variable).id }), { selected: factorOf(args.variable).label };
      if (args.from !== undefined || args.to !== undefined) return studio().select({ kind: 'link', id: linkOf(args).id }), { selected: 'arrow' };
      if (args.loop !== undefined) {
        const m = model();
        const loop = engineFor(m).loops(m).find((l) => l.code.toLowerCase() === String(args.loop).toLowerCase()) ?? fail(`There is no loop "${String(args.loop)}".`);
        studio().select({ kind: 'loop', id: loop.key });
        return { selected: loop.code };
      }
      if (args.comment !== undefined) return studio().select({ kind: 'note', id: String(args.comment) }), { selected: 'comment' };
      studio().select(null);
      return { selected: null };
    },
  },
  {
    name: 'present',
    description: 'Presentation: opens the step, starts or stops full-screen presenting, or shows a slide by number.',
    parameters: { type: 'object', properties: { full_screen: { type: 'boolean' }, slide: { type: 'integer', description: 'Slide number, from 1.' } } },
    run: (args) => {
      if (studio().step !== 'present') studio().setStep('present');
      if (args.full_screen !== undefined) studio().setPresenting(!!args.full_screen);
      if (args.slide !== undefined) usePresentSlide.setState({ request: Math.max(1, Math.round(num(args.slide, 'slide'))) });
      return { presenting: studio().presenting, slide: args.slide ?? usePresentSlide.getState().slide?.number ?? 1 };
    },
  },
  {
    name: 'undo',
    description: 'Undoes the last change to the model, as the Undo button does.',
    run: () => {
      if (!studio().past.length) fail('There is nothing to undo.');
      studio().undo();
      return { undone: true };
    },
  },
  {
    name: 'redo',
    description: 'Redoes the last undone change.',
    run: () => {
      if (!studio().future.length) fail('There is nothing to redo.');
      studio().redo();
      return { redone: true };
    },
  },
  {
    name: 'list_starters',
    readOnly: true,
    description: 'Lists the starter models (and an edition\'s extra folders, such as archetypes) that can be opened.',
    run: () => starters(useLocale.getState().locale).map(({ folder, model: m }) => ({ folder, id: m.meta.id, title: m.meta.title, description: m.meta.description })),
  },
  {
    name: 'open_starter',
    description: 'Opens a starter model by its id or title, in place of the open model (the open model stays saved where models are kept).',
    parameters: { type: 'object', properties: { starter: ref('Id or title from list_starters.') }, required: ['starter'] },
    run: (args) => {
      const r = String(args.starter ?? '');
      const hit = starters(useLocale.getState().locale).find(({ model: m }) => m.meta.id === r || norm(m.meta.title) === norm(r)) ?? fail(`There is no starter "${r}".`);
      studio().loadModel(hit.model);
      studio().setStep('map');
      return { opened: hit.model.meta.title };
    },
  },
  {
    name: 'new_model',
    description: 'Starts a new, blank model on the map (the open model stays saved where models are kept).',
    run: () => {
      studio().newModel();
      return { opened: 'blank model' };
    },
  },
  {
    name: 'export',
    description: 'Downloads the open model: as an image (svg or png, as the Share menu does) or as a model file (json) to open again later.',
    parameters: { type: 'object', properties: { format: { type: 'string', enum: ['svg', 'png', 'json'] } }, required: ['format'] },
    run: async (args) => {
      const format = pick(args.format, { svg: 'svg', png: 'png', json: 'json' } as const, 'format');
      const canStyle = getEdition().useExportStyling ? exportStylingAllowed() : false;
      if (format === 'svg') downloadSvg(model(), canStyle);
      else if (format === 'png') await downloadPng(model(), canStyle);
      else downloadModel(model());
      return { downloaded: format };
    },
  },
  {
    name: 'share_link',
    readOnly: true,
    description: 'Makes a link that opens a copy of the open model for anyone, as Share > Copy link does. Returns the link to give to the member.',
    run: async () => ({ link: shareUrl(await encodeModel(model())) }),
  },
  {
    name: 'change_settings',
    description: 'Changes the studio\'s settings, as the Settings panel does.',
    parameters: {
      type: 'object',
      properties: {
        language: { type: 'string', enum: [...LOCALES] },
        theme: { type: 'string', enum: ['system', 'light', 'dark'] },
        arrow_marks: { type: 'string', enum: ['plus-minus', 's-o'], description: '+ / − (system dynamics) or s / o (Senge).' },
        chart_range: { type: 'string', enum: ['auto', 'fit', 'full'] },
        no_limits: { type: 'boolean', description: 'Simulations let every variable run past its limits, 0 and 100 included.' },
        expected_curve: { type: 'boolean', description: 'The Simulate chart shows the textbook curve of a recognised archetype as a dotted line.' },
        card_shadows: { type: 'boolean' },
        text_size: { type: 'string', enum: ['small', 'default', 'large'] },
        sidebar_collapsed: { type: 'boolean' },
        panel_collapsed: { type: 'boolean', description: 'The side panel of the Map step folded to a narrow strip.' },
        export_theme: { type: 'string', enum: ['light', 'dark'], description: 'Members whose plan allows it.' },
        export_shadows: { type: 'boolean' },
        export_copyright: { type: 'boolean' },
      },
    },
    run: (args) => {
      const p = usePreferences.getState();
      if (args.language !== undefined) useLocale.getState().setLocale(pick(args.language, Object.fromEntries(LOCALES.map((l) => [l, l])) as Record<string, Locale>, 'language'));
      if (args.theme !== undefined) useTheme.getState().setTheme(pick(args.theme, { system: 'system', light: 'light', dark: 'dark' } as const, 'theme'));
      if (args.arrow_marks !== undefined) p.setPolarityNotation(pick(args.arrow_marks, { 'plus-minus': 'sd', 's-o': 'senge' } as const, 'arrow_marks'));
      if (args.chart_range !== undefined) p.setChartRange(pick(args.chart_range, { auto: 'auto', fit: 'fit', full: 'full' } as const, 'chart_range'));
      if (args.card_shadows !== undefined) p.setCardShadows(!!args.card_shadows);
      if (args.no_limits !== undefined) p.setNoLimits(!!args.no_limits);
      if (args.expected_curve !== undefined) p.setExpectedCurve(!!args.expected_curve);
      if (args.text_size !== undefined) p.setTextSize(pick(args.text_size, { small: 'small', default: 'default', large: 'large' } as const, 'text_size'));
      if (args.sidebar_collapsed !== undefined) p.setSidebarCollapsed(!!args.sidebar_collapsed);
      if (args.panel_collapsed !== undefined) p.setInspectorCollapsed(!!args.panel_collapsed);
      const styling = ['export_theme', 'export_shadows', 'export_copyright'].some((k) => args[k] !== undefined);
      if (styling) {
        if (!exportStylingAllowed()) fail('Export styling comes with a Leverage or Leap plan.');
        p.setExportStyle({
          ...(args.export_theme !== undefined ? { theme: pick(args.export_theme, { light: 'light', dark: 'dark' } as const, 'export_theme') } : {}),
          ...(args.export_shadows !== undefined ? { shadows: !!args.export_shadows } : {}),
          ...(args.export_copyright !== undefined ? { copyright: !!args.export_copyright } : {}),
        });
      }
      return { saved: true };
    },
  },
];

/**
 * Whether export styling applies, outside React: an edition's hook reads its own store, so it is safe to call
 * as a plain function from an action (it uses no React state of its own).
 */
let stylingCheck: () => boolean = () => false;
export const setExportStylingCheck = (check: () => boolean) => {
  stylingCheck = check;
};
const exportStylingAllowed = () => stylingCheck();

/** The community library's own actions; an edition with `projects` brings its own through `Edition.actions`. */
const LIBRARY_ACTIONS: StudioAction[] = [
  {
    name: 'list_saved_models',
    readOnly: true,
    description: 'Lists the models saved in this browser, newest first.',
    run: () =>
      [...useLibrary.getState().models]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((m) => ({
          id: m.id,
          title: m.model.meta.title,
          folder: useLibrary.getState().folders.find((f) => f.id === m.folderId)?.name ?? null,
          pinned: !!m.pinned,
        })),
  },
  {
    name: 'open_saved_model',
    description: 'Opens a saved model by its id or title.',
    parameters: { type: 'object', properties: { model: ref('Id or title from list_saved_models.') }, required: ['model'] },
    run: (args) => {
      const r = String(args.model ?? '');
      const saved = useLibrary.getState().models.find((m) => m.id === r || norm(m.model.meta.title) === norm(r)) ?? fail(`There is no saved model "${r}".`);
      studio().loadModel(saved.model, saved.id);
      studio().setStep('map');
      return { opened: saved.model.meta.title };
    },
  },
  {
    name: 'organise_saved_models',
    description:
      'Organises saved models: create, rename or delete a folder, move a model into a folder (null for none), pin a model above Recent in the sidebar or unpin it, rename a saved model, or delete a saved model.',
    parameters: {
      type: 'object',
      properties: {
        create_folder: { type: 'string' },
        rename_folder: { type: 'object', properties: { folder: { type: 'string' }, name: { type: 'string' } } },
        delete_folder: { type: 'string', description: 'Its models stay, without a folder.' },
        move: { type: 'object', properties: { model: { type: 'string' }, folder: { type: 'string', nullable: true } } },
        pin: { type: 'object', properties: { model: { type: 'string' }, pinned: { type: 'boolean' } } },
        rename_model: { type: 'object', properties: { model: { type: 'string' }, name: { type: 'string' } } },
        delete_model: { type: 'string' },
      },
    },
    run: (args) => {
      const lib = useLibrary.getState();
      const folder = (r: unknown) => lib.folders.find((f) => f.id === r || norm(f.name) === norm(String(r))) ?? fail(`There is no folder "${String(r)}".`);
      const saved = (r: unknown) => lib.models.find((m) => m.id === r || norm(m.model.meta.title) === norm(String(r))) ?? fail(`There is no saved model "${String(r)}".`);
      if (args.create_folder) lib.createFolder(String(args.create_folder));
      if (args.rename_folder) {
        const rf = args.rename_folder as Record<string, unknown>;
        lib.renameFolder(folder(rf.folder).id, String(rf.name));
      }
      if (args.delete_folder) lib.deleteFolder(folder(args.delete_folder).id);
      if (args.move) {
        const mv = args.move as Record<string, unknown>;
        lib.moveTo(saved(mv.model).id, mv.folder == null ? null : folder(mv.folder).id);
      }
      if (args.pin) {
        const p = args.pin as Record<string, unknown>;
        lib.setPinned(saved(p.model).id, p.pinned !== false);
      }
      if (args.rename_model) {
        const rm = args.rename_model as Record<string, unknown>;
        renameModel(saved(rm.model).id, String(rm.name ?? ''));
      }
      if (args.delete_model) {
        const m = saved(args.delete_model);
        if (m.id === studio().docId) fail('That model is open; open another one first.');
        lib.remove(m.id);
      }
      return { done: true };
    },
  },
];

/** Every action this edition offers: the studio's own, the browser library's (when the edition keeps none), the edition's. */
export function studioActions(): StudioAction[] {
  const edition = getEdition();
  return [...STUDIO_ACTIONS, ...(edition.projects ? [] : LIBRARY_ACTIONS), ...(edition.actions ?? [])];
}

/** The declarations to hand to an AI model's function calling. */
export const actionDeclarations = () => studioActions().map(({ name, description, parameters }) => ({ name, description, ...(parameters ? { parameters } : {}) }));

/** Runs one action by name; a refusal or a mistake comes back as `{ error }` for the assistant to correct. */
export async function runAction(name: string, args: Record<string, unknown> = {}): Promise<{ ok: true; result: unknown } | { ok: false; error: string }> {
  const action = studioActions().find((a) => a.name === name);
  if (!action) return { ok: false, error: `Unknown action "${name}".` };
  try {
    return { ok: true, result: (await action.run(args ?? {})) ?? null };
  } catch (e) {
    if (e instanceof ActionError) return { ok: false, error: e.message };
    return { ok: false, error: `The action failed: ${String((e as Error)?.message ?? e).slice(0, 200)}` };
  }
}
