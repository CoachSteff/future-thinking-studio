import { DEFAULT_SEED, draw } from './random';
import type { ScenarioModel } from './types';

/**
 * Formulas for auxiliaries, behind ƒx: arithmetic over the variable's causes, read and run by this small
 * parser only. Nothing here hands text to `eval` or `Function`; a formula can compute, never execute.
 *
 *   [Active clients] * [Churn rate]          names as on the canvas, in brackets when they have spaces
 *   max(0, Clients - Capacity)               one-word names need no brackets
 *   if(Quality < 40, 0.2, 0.05)              comparisons give 1 or 0; if(condition, then, else)
 *
 * Operators: + - * / ^ ( ) and < <= > >= = <>. Functions: see {@link FUNCTIONS}. Constants: pi, e, and the
 * run's clock time, dt and horizon. A name in square brackets is always a variable; a bare word is a variable
 * when the model has one by that name, and only otherwise a constant, so older models keep their results.
 * Decimals use a point; arguments are separated by a comma or a semicolon.
 *
 *   lookup(x; 0,0; 50,40; 100,100)           a table function: x, then the points as (x, y) pairs
 *
 * Both separators are the same to the reader, so a lookup's numbers after x simply alternate x and y. A comma
 * inside a point and a semicolon between points is the convention people read, and what the editor writes.
 */

export type Node =
  | { t: 'num'; v: number }
  | { t: 'ref'; i: number }
  | { t: 'neg'; a: Node }
  | { t: 'op'; op: string; a: Node; b: Node }
  /** `site` numbers the random draws in a formula, so each call draws its own numbers. */
  | { t: 'call'; fn: string; args: Node[]; site?: number }
  | { t: 'const'; k: Constant };

export type FormulaErrorKind =
  | 'syntax'
  | 'unknownFunction'
  | 'arguments'
  | 'empty'
  | 'unknownName'
  | 'notLinked'
  // Decision functions: weights and score bounds written as plain numbers are checked as you type.
  | 'weighPairs'
  | 'negativeWeight'
  | 'zeroWeights'
  | 'sameBounds'
  // lookup: its points are plain numbers, in (x, y) pairs, at least two, rising strictly in x.
  | 'lookupPairs'
  | 'lookupTooFew'
  | 'lookupOrder'
  | 'lookupNumbers';

export interface FormulaError {
  kind: FormulaErrorKind;
  /** Position in the text (0-based) where reading failed. */
  at: number;
  /** The function name for `unknownFunction` and `arguments`; the variable name for `unknownName` and `notLinked`. */
  name?: string;
}

export interface ParsedFormula {
  ast: Node;
  /** The names the formula uses, as written (without brackets), in order of first use. */
  names: string[];
  /** Where each name stands in the text, brackets included, so a name can be replaced. */
  spans: { i: number; from: number; to: number }[];
  /** Per name: whether it was ever written in square brackets, which makes it a variable for certain. */
  bracketed: boolean[];
  /** Every `lookup` in the formula, in order of position: its points, and where they stand in the text. */
  lookups: LookupTable[];
}

/** The points of one `lookup`, and the text `from`..`to` they are written in, from the first point to the last. */
export interface LookupTable {
  from: number;
  to: number;
  points: [number, number][];
}

const ARITY: Record<string, [number, number]> = {
  min: [1, 99],
  max: [1, 99],
  abs: [1, 1],
  exp: [1, 1],
  ln: [1, 1],
  log: [1, 1],
  sqrt: [1, 1],
  root: [2, 2],
  round: [1, 1],
  floor: [1, 1],
  ceil: [1, 1],
  mod: [2, 2],
  clamp: [3, 3],
  if: [3, 3],
  and: [1, 99],
  or: [1, 99],
  not: [1, 1],
  choose: [2, 99],
  step: [2, 2],
  ramp: [2, 3],
  pulse: [3, 3],
  // Decision functions: weigh criteria, rescale them to 0–100, and turn a score into a yes or no.
  weigh: [2, 98],
  score: [3, 3],
  threshold: [2, 2],
  // A table function: x, then the points as (x, y) pairs; see `lookup` below.
  lookup: [1, 99],
  // Seeded random draws, held for a whole time unit: see ./random.
  random: [2, 2],
  normal: [2, 2],
};

/** The functions that draw random numbers; a model that uses one gets a "New draw" control. */
export const RANDOM_FUNCTIONS = ['random', 'normal'];

/** Every function a formula can call, in the order the docs and messages list them. */
export const FUNCTIONS = Object.keys(ARITY);

/** Words a formula reads as a number when no variable has that name: pi, e, and the run's clock. */
export const CONSTANTS = ['pi', 'e', 'time', 'dt', 'horizon'] as const;
export type Constant = (typeof CONSTANTS)[number];
const isConstant = (name: string): name is Constant => (CONSTANTS as readonly string[]).includes(name);

/**
 * Where the run is when a formula is computed. `time` is the moment being computed, which inside a Runge-Kutta
 * step can lie between two steps; `stepStart` is the start of that step. Without a clock a formula reads time 0.
 */
export interface Clock {
  time: number;
  stepStart: number;
  dt: number;
  horizon: number;
  /** The model's seed for random draws, and the variable being computed (see `streamOf`). */
  seed?: number;
  stream?: number;
}

const NO_CLOCK: Clock = { time: 0, stepStart: 0, dt: 0.1, horizon: 24 };

export const MAX_FORMULA = 500;

class Fail extends Error {
  constructor(public detail: FormulaError) {
    super(detail.kind);
  }
}

/** Reads a formula into a tree; names stay unresolved, as indexes into `names`. */
export function parseFormula(text: string): ParsedFormula | FormulaError {
  const src = text.slice(0, MAX_FORMULA);
  let pos = 0;
  const names: string[] = [];
  let sites = 0;
  const spans: ParsedFormula['spans'] = [];
  const bracketed: boolean[] = [];
  const lookups: LookupTable[] = [];
  const nameIndex = (raw: string, inBrackets: boolean) => {
    const name = raw.trim().replace(/\s+/g, ' ');
    let k = names.findIndex((n) => n.toLowerCase() === name.toLowerCase());
    if (k < 0) k = names.push(name) - 1;
    bracketed[k] = bracketed[k] || inBrackets;
    return k;
  };
  const skip = () => {
    while (pos < src.length && /\s/.test(src[pos])) pos++;
  };
  const peek = (s: string) => (skip(), src.startsWith(s, pos));
  const take = (s: string) => (peek(s) ? ((pos += s.length), true) : false);
  const fail = (kind: FormulaErrorKind = 'syntax', name?: string): never => {
    throw new Fail({ kind, at: pos, ...(name ? { name } : {}) });
  };

  const comparison = (): Node => {
    let a = sum();
    for (;;) {
      const op = ['<=', '>=', '<>', '<', '>', '='].find((o) => peek(o));
      if (!op) return a;
      pos += op.length;
      a = { t: 'op', op, a, b: sum() };
    }
  };
  const sum = (): Node => {
    let a = product();
    for (;;) {
      if (take('+')) a = { t: 'op', op: '+', a, b: product() };
      else if (take('-')) a = { t: 'op', op: '-', a, b: product() };
      else return a;
    }
  };
  const product = (): Node => {
    let a = unary();
    for (;;) {
      if (take('*')) a = { t: 'op', op: '*', a, b: unary() };
      else if (take('/')) a = { t: 'op', op: '/', a, b: unary() };
      else return a;
    }
  };
  const unary = (): Node => {
    if (take('-')) return { t: 'neg', a: unary() };
    if (take('+')) return unary();
    return power();
  };
  // Right-associative, and binding tighter than a leading minus: -2^2 is -4, as in spreadsheets' maths.
  const power = (): Node => {
    const a = atom();
    return take('^') ? { t: 'op', op: '^', a, b: unary() } : a;
  };
  const atom = (): Node => {
    skip();
    if (take('(')) {
      const a = comparison();
      if (!take(')')) fail();
      return a;
    }
    if (src[pos] === '[') {
      const end = src.indexOf(']', pos + 1);
      if (end < 0) fail();
      const raw = src.slice(pos + 1, end);
      if (!raw.trim()) fail();
      const i = nameIndex(raw, true);
      spans.push({ i, from: pos, to: end + 1 });
      pos = end + 1;
      return { t: 'ref', i };
    }
    const num = /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(pos));
    if (num) {
      pos += num[0].length;
      return { t: 'num', v: Number(num[0]) };
    }
    const word = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(src.slice(pos));
    if (!word) return fail();
    const start = pos;
    pos += word[0].length;
    if (peek('(')) {
      const fn = word[0].toLowerCase();
      // Own keys only: `constructor` or `__proto__` must not find Object.prototype's.
      const arity = Object.hasOwn(ARITY, fn) ? ARITY[fn] : undefined;
      if (!arity) {
        pos = start;
        return fail('unknownFunction', word[0]);
      }
      take('(');
      const args: Node[] = [];
      const argStarts: number[] = [];
      let lastEnd = pos;
      if (!peek(')')) {
        do {
          skip();
          argStarts.push(pos);
          args.push(comparison());
          // Reading on may already have skipped spaces after the argument.
          lastEnd = pos;
          while (lastEnd > argStarts[argStarts.length - 1] && /\s/.test(src[lastEnd - 1])) lastEnd--;
        } while (take(',') || take(';'));
      }
      if (!take(')')) fail();
      if (args.length < arity[0] || args.length > arity[1]) {
        pos = start;
        fail('arguments', fn);
      }
      const problem = decisionProblem(fn, args) ?? lookupProblem(fn, args);
      if (problem) {
        pos = problem.arg === undefined ? start : argStarts[problem.arg];
        fail(problem.kind, fn);
      }
      if (fn === 'lookup') {
        const v = args.slice(1).map((a) => plainNumber(a)!);
        const points: [number, number][] = [];
        for (let k = 0; k < v.length; k += 2) points.push([v[k], v[k + 1]]);
        lookups.push({ from: argStarts[1], to: lastEnd, points });
      }
      return RANDOM_FUNCTIONS.includes(fn) ? { t: 'call', fn, args, site: sites++ } : { t: 'call', fn, args };
    }
    const i = nameIndex(word[0], false);
    // The name ends where the word ends; reading on may already have skipped spaces after it.
    spans.push({ i, from: start, to: start + word[0].length });
    return { t: 'ref', i };
  };

  try {
    skip();
    if (pos >= src.length) return { kind: 'empty', at: 0 };
    const ast = comparison();
    skip();
    if (pos < src.length) fail();
    return { ast, names, spans, bracketed, lookups: lookups.sort((a, b) => a.from - b.from) };
  } catch (e) {
    if (e instanceof Fail) return e.detail;
    throw e;
  }
}

/** The value of an argument written as a plain number, such as `0.3` or `-2`; undefined when it depends on anything. */
const plainNumber = (n: Node): number | undefined => (n.t === 'num' ? n.v : n.t === 'neg' && n.a.t === 'num' ? -n.a.v : undefined);

/**
 * What is wrong with a decision function's weights or bounds, when they are plain numbers, and at which argument.
 * Weights and bounds that depend on variables cannot be checked before the run; see `run` for how it treats them.
 */
function decisionProblem(fn: string, args: Node[]): { kind: FormulaErrorKind; arg?: number } | null {
  if (fn === 'weigh') {
    if (args.length % 2) return { kind: 'weighPairs' };
    const weights = args.filter((_, k) => k % 2 === 0).map(plainNumber);
    const negative = weights.findIndex((w) => w !== undefined && w < 0);
    if (negative >= 0) return { kind: 'negativeWeight', arg: negative * 2 };
    if (weights.every((w) => w === 0)) return { kind: 'zeroWeights' };
  }
  if (fn === 'score') {
    const [worst, best] = [plainNumber(args[1]), plainNumber(args[2])];
    if (worst !== undefined && worst === best) return { kind: 'sameBounds', arg: 1 };
  }
  return null;
}

/**
 * What is wrong with a lookup's points, and at which argument. Its points must be plain numbers, so the editor can
 * draw them as a curve and every run reads the same table.
 */
function lookupProblem(fn: string, args: Node[]): { kind: FormulaErrorKind; arg?: number } | null {
  if (fn !== 'lookup') return null;
  const v = args.slice(1).map(plainNumber);
  const loose = v.findIndex((x) => x === undefined);
  if (loose >= 0) return { kind: 'lookupNumbers', arg: loose + 1 };
  if (v.length % 2) return { kind: 'lookupPairs' };
  if (v.length < 4) return { kind: 'lookupTooFew' };
  for (let k = 2; k < v.length; k += 2) if (v[k]! <= v[k - 2]!) return { kind: 'lookupOrder', arg: k + 1 };
  return null;
}

/**
 * A table function, as in system dynamics: straight lines between the points (x1, y1), (x2, y2), …, which rise
 * in x, and flat beyond the first and the last. `v` is x followed by the points' numbers.
 */
function lookup(v: number[]): number {
  const x = v[0];
  const n = (v.length - 1) / 2;
  const px = (k: number) => v[1 + 2 * k];
  const py = (k: number) => v[2 + 2 * k];
  if (!(x > px(0))) return py(0);
  if (x >= px(n - 1)) return py(n - 1);
  let k = 1;
  while (px(k) < x) k++;
  const f = (x - px(k - 1)) / (px(k) - px(k - 1));
  return py(k - 1) + f * (py(k) - py(k - 1));
}

/** A number as a lookup point writes it: at most two decimals, no trailing zeros. */
const pointNumber = (x: number) => String(Math.round(x * 100) / 100 || 0);

/**
 * `text` with the points of `table` (one of `ParsedFormula.lookups`) replaced: a comma inside each point and a
 * semicolon between points, as in `lookup(x; 0,0; 50,40; 100,100)`.
 */
export function writeLookupPoints(text: string, table: LookupTable, points: [number, number][]): string {
  const written = points.map(([x, y]) => `${pointNumber(x)},${pointNumber(y)}`).join('; ');
  return text.slice(0, table.from) + written + text.slice(table.to);
}

export const isFormulaError =(r: ParsedFormula | FormulaError): r is FormulaError => 'kind' in r;

/**
 * Runs a parsed formula; `ref(i)` gives the value of `names[i]`, `clock` where the run is. Never NaN: an
 * impossible result is 0.
 */
export function evaluate(node: Node, ref: (i: number) => number, clock: Clock = NO_CLOCK): number {
  const v = run(node, ref, clock);
  return Number.isFinite(v) ? v : 0;
}

/**
 * Whether a test input has switched on by `at`. Step and pulse jump, and a jump inside a Runge-Kutta step
 * would count for part of that step only, differently at every dt. So they switch at the start of a step:
 * the step nearest to `at`, within half a dt. Their effect on a stock is then the same at every dt.
 */
const reached = (at: number, c: Clock) => c.stepStart + c.dt / 2 > at + 1e-9;

/**
 * The generator for a random call: one draw per whole time unit, counted from the step nearest to it as step and
 * pulse do, so Runge-Kutta stages and a smaller dt see the same numbers.
 */
const generator = (n: Node & { t: 'call' }, c: Clock) =>
  draw(c.seed ?? DEFAULT_SEED, c.stream ?? 0, n.site ?? 0, Math.floor(c.stepStart + c.dt / 2 + 1e-9));

function run(n: Node, ref: (i: number) => number, c: Clock): number {
  const r = (x: Node) => run(x, ref, c);
  switch (n.t) {
    case 'num':
      return n.v;
    case 'ref':
      return ref(n.i);
    case 'const':
      switch (n.k) {
        case 'pi': return Math.PI;
        case 'e': return Math.E;
        case 'time': return c.time;
        case 'dt': return c.dt;
        default: return c.horizon;
      }
    case 'neg':
      return -r(n.a);
    case 'op': {
      const a = r(n.a);
      const b = r(n.b);
      switch (n.op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return b === 0 ? 0 : a / b;
        case '^': return a ** b;
        case '<': return a < b ? 1 : 0;
        case '<=': return a <= b ? 1 : 0;
        case '>': return a > b ? 1 : 0;
        case '>=': return a >= b ? 1 : 0;
        case '=': return a === b ? 1 : 0;
        default: return a !== b ? 1 : 0;
      }
    }
    case 'call': {
      // Only the branch taken is computed.
      if (n.fn === 'if') return r(n.args[0]) !== 0 ? r(n.args[1]) : r(n.args[2]);
      if (n.fn === 'choose') {
        const k = Math.round(r(n.args[0]));
        return k >= 1 && k < n.args.length ? r(n.args[k]) : 0;
      }
      const v = n.args.map(r);
      switch (n.fn) {
        case 'min': return Math.min(...v);
        case 'max': return Math.max(...v);
        case 'abs': return Math.abs(v[0]);
        case 'exp': return Math.exp(v[0]);
        case 'ln': return v[0] > 0 ? Math.log(v[0]) : 0;
        case 'log': return v[0] > 0 ? Math.log10(v[0]) : 0;
        case 'sqrt': return v[0] >= 0 ? Math.sqrt(v[0]) : 0;
        case 'root': return root(v[0], v[1]);
        case 'floor': return Math.floor(v[0]);
        case 'ceil': return Math.ceil(v[0]);
        // As in spreadsheets: the remainder has the sign of the divisor, so mod(-1, 12) is 11.
        case 'mod': return v[1] === 0 ? 0 : v[0] - v[1] * Math.floor(v[0] / v[1]);
        case 'clamp': return Math.min(v[2], Math.max(v[1], v[0]));
        case 'and': return v.every((x) => x !== 0) ? 1 : 0;
        case 'or': return v.some((x) => x !== 0) ? 1 : 0;
        case 'not': return v[0] === 0 ? 1 : 0;
        case 'step': return reached(v[1], c) ? v[0] : 0;
        // A ramp has no jump, so it follows the exact time: from `from` it climbs by `slope` per time unit.
        case 'ramp': return c.time > v[1] ? v[0] * (Math.min(c.time, v.length > 2 ? v[2] : Infinity) - v[1]) : 0;
        // At least one step wide, so a pulse never falls between two steps.
        case 'pulse': return reached(v[1], c) && !reached(v[1] + Math.max(v[2], c.dt), c) ? v[0] : 0;
        case 'weigh': return weigh(v);
        // Where x lies between worst (0) and best (100), held inside 0–100; worst above best scores in reverse.
        case 'score': return v[1] === v[2] ? 0 : Math.min(100, Math.max(0, ((v[0] - v[1]) / (v[2] - v[1])) * 100));
        case 'threshold': return v[0] >= v[1] ? 1 : 0;
        case 'lookup': return lookup(v);
        case 'random': return v[0] + (v[1] - v[0]) * generator(n, c)();
        case 'normal': {
          // Box-Muller; 1 - u keeps the logarithm away from 0.
          const next = generator(n, c);
          const u = 1 - next();
          return v[0] + v[1] * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
        }
        default: return Math.round(v[0]);
      }
    }
  }
}

/**
 * The weighted average of (weight, value) pairs. Weights need not add up to 1. A weight that turns negative during
 * the run counts as 0, and when no weight is left the result is 0.
 */
function weigh(v: number[]): number {
  let total = 0;
  let sum = 0;
  for (let k = 0; k + 1 < v.length; k += 2) {
    const w = Math.max(0, v[k]);
    total += w;
    sum += w * v[k + 1];
  }
  return total > 0 ? sum / total : 0;
}

/** The nth root; an odd root of a negative number is negative, an even one cannot be computed. */
function root(x: number, n: number): number {
  if (n === 0) return NaN;
  if (x >= 0) return x ** (1 / n);
  return Number.isInteger(n) && Math.abs(n) % 2 === 1 ? -((-x) ** (1 / n)) : NaN;
}

/**
 * The formula with every bare name that is no variable, but spells a constant, read as that constant. Names
 * are renumbered: `names` lists the variables left, in order. `isVariable` says whether the model has one.
 */
export function resolveConstants(parsed: ParsedFormula, isVariable: (name: string) => boolean): { ast: Node; names: string[] } {
  const map = new Map<number, number | Constant>();
  const names: string[] = [];
  parsed.names.forEach((name, i) => {
    const word = name.toLowerCase();
    if (!parsed.bracketed[i] && isConstant(word) && !isVariable(name)) map.set(i, word);
    else map.set(i, names.push(name) - 1);
  });
  const walk = (n: Node): Node => {
    switch (n.t) {
      case 'ref': {
        const to = map.get(n.i)!;
        return typeof to === 'number' ? { t: 'ref', i: to } : { t: 'const', k: to };
      }
      case 'neg': return { t: 'neg', a: walk(n.a) };
      case 'op': return { ...n, a: walk(n.a), b: walk(n.b) };
      case 'call': return { ...n, args: n.args.map(walk) };
      default: return n;
    }
  };
  return { ast: walk(parsed.ast), names };
}

/** The constants and functions a formula uses, in order of first use, for the check under the field. */
export function builtinsOf(node: Node): string[] {
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.t === 'const' && !out.includes(n.k)) out.push(n.k);
    if (n.t === 'call' && !out.includes(n.fn)) out.push(n.fn);
    if (n.t === 'neg') walk(n.a);
    if (n.t === 'op') (walk(n.a), walk(n.b));
    if (n.t === 'call') n.args.forEach(walk);
  };
  walk(node);
  return out;
}

/** Whether any formula in the model draws random numbers, so that a new seed changes its run. */
export function usesRandom(model: ScenarioModel): boolean {
  return model.factors.some((f) => {
    const parsed = f.formula?.trim() ? parseFormula(f.formula) : null;
    return !!parsed && !isFormulaError(parsed) && builtinsOf(parsed.ast).some((b) => RANDOM_FUNCTIONS.includes(b));
  });
}

/** How a formula's names match the variables: by label as on the canvas, ignoring case and extra spaces. */
export const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

export interface BoundFormula {
  ast: Node;
  /** The variable each name in the formula stands for, by the index the tree uses. */
  sources: string[];
  /** The constants and functions it uses, as {@link builtinsOf} lists them. */
  builtins: string[];
}

/**
 * A variable's formula, checked against the model: every name must be a variable that has an arrow into this
 * one, so the diagram always shows what the formula uses. Null when the variable has no formula.
 */
export function bindFormula(model: ScenarioModel, factorId: string): BoundFormula | FormulaError | null {
  const text = model.factors.find((f) => f.id === factorId)?.formula?.trim();
  if (!text) return null;
  const parsed = parseFormula(text);
  if (isFormulaError(parsed)) return parsed;
  const causes = new Set(model.links.filter((l) => l.target === factorId).map((l) => l.source));
  const find = (name: string) => model.factors.find((x) => sameName(x.label, name)) ?? model.factors.find((x) => x.id === name);
  const { ast, names } = resolveConstants(parsed, (name) => !!find(name));
  const sources: string[] = [];
  for (const name of names) {
    const f = find(name);
    if (!f) return { kind: 'unknownName', at: 0, name };
    if (!causes.has(f.id)) return { kind: 'notLinked', at: 0, name: f.label };
    sources.push(f.id);
  }
  return { ast, sources, builtins: builtinsOf(ast) };
}

/** A name as a formula writes it: as it is when it is one word, otherwise in square brackets. */
export const formulaName = (label: string) => (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(label) ? label : `[${label}]`);

/**
 * `text` with a name put in place of the selection `from`..`to`, always in square brackets so a click inserts
 * the same form for every name, and where the cursor goes: right after the closing bracket.
 */
export function insertFormulaName(text: string, from: number, to: number, label: string) {
  const name = `[${label}]`;
  return { text: text.slice(0, from) + name + text.slice(to), cursor: from + name.length };
}

/**
 * The same formula with names replaced: `rename` gets each name as written and returns the new label, or null
 * to leave it. A formula that cannot be read is returned as it is.
 */
export function renameInFormula(text: string, rename: (name: string) => string | null): string {
  const parsed = parseFormula(text);
  if (isFormulaError(parsed)) return text;
  let out = '';
  let last = 0;
  for (const span of [...parsed.spans].sort((a, b) => a.from - b.from)) {
    const next = rename(parsed.names[span.i]);
    if (next === null) continue;
    out += text.slice(last, span.from) + formulaName(next);
    last = span.to;
  }
  return out + text.slice(last);
}
