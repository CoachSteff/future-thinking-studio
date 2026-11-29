import type { ScenarioModel } from './types';

/**
 * Formulas for auxiliaries, behind ƒx: arithmetic over the variable's causes, read and run by this small
 * parser only. Nothing here hands text to `eval` or `Function`; a formula can compute, never execute.
 *
 *   [Active clients] * [Churn rate]          names as on the canvas, in brackets when they have spaces
 *   max(0, Clients - Capacity)               one-word names need no brackets
 *   if(Quality < 40, 0.2, 0.05)              comparisons give 1 or 0; if(condition, then, else)
 *
 * Operators: + - * / ^ ( ) and < <= > >= = <>. Functions: min, max, abs, exp, ln, sqrt, round, if.
 * Decimals use a point; arguments are separated by a comma or a semicolon.
 */

export type Node =
  | { t: 'num'; v: number }
  | { t: 'ref'; i: number }
  | { t: 'neg'; a: Node }
  | { t: 'op'; op: string; a: Node; b: Node }
  | { t: 'call'; fn: string; args: Node[] };

export type FormulaErrorKind = 'syntax' | 'unknownFunction' | 'arguments' | 'empty' | 'unknownName' | 'notLinked';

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
}

const ARITY: Record<string, [number, number]> = {
  min: [1, 99],
  max: [1, 99],
  abs: [1, 1],
  exp: [1, 1],
  ln: [1, 1],
  sqrt: [1, 1],
  round: [1, 1],
  if: [3, 3],
};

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
  const nameIndex = (raw: string) => {
    const name = raw.trim().replace(/\s+/g, ' ');
    const k = names.findIndex((n) => n.toLowerCase() === name.toLowerCase());
    return k >= 0 ? k : names.push(name) - 1;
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
      pos = end + 1;
      return { t: 'ref', i: nameIndex(raw) };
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
      const arity = ARITY[fn];
      if (!arity) {
        pos = start;
        return fail('unknownFunction', word[0]);
      }
      take('(');
      const args: Node[] = [];
      if (!peek(')')) {
        do args.push(comparison());
        while (take(',') || take(';'));
      }
      if (!take(')')) fail();
      if (args.length < arity[0] || args.length > arity[1]) {
        pos = start;
        fail('arguments', fn);
      }
      return { t: 'call', fn, args };
    }
    return { t: 'ref', i: nameIndex(word[0]) };
  };

  try {
    skip();
    if (pos >= src.length) return { kind: 'empty', at: 0 };
    const ast = comparison();
    skip();
    if (pos < src.length) fail();
    return { ast, names };
  } catch (e) {
    if (e instanceof Fail) return e.detail;
    throw e;
  }
}

export const isFormulaError = (r: ParsedFormula | FormulaError): r is FormulaError => 'kind' in r;

/** Runs a parsed formula; `ref(i)` gives the value of `names[i]`. Never NaN: an impossible result is 0. */
export function evaluate(node: Node, ref: (i: number) => number): number {
  const v = run(node, ref);
  return Number.isFinite(v) ? v : 0;
}

function run(n: Node, ref: (i: number) => number): number {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'ref':
      return ref(n.i);
    case 'neg':
      return -run(n.a, ref);
    case 'op': {
      const a = run(n.a, ref);
      const b = run(n.b, ref);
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
      if (n.fn === 'if') return run(n.args[0], ref) !== 0 ? run(n.args[1], ref) : run(n.args[2], ref);
      const v = n.args.map((a) => run(a, ref));
      switch (n.fn) {
        case 'min': return Math.min(...v);
        case 'max': return Math.max(...v);
        case 'abs': return Math.abs(v[0]);
        case 'exp': return Math.exp(v[0]);
        case 'ln': return v[0] > 0 ? Math.log(v[0]) : 0;
        case 'sqrt': return v[0] >= 0 ? Math.sqrt(v[0]) : 0;
        default: return Math.round(v[0]);
      }
    }
  }
}

/** How a formula's names match the variables: by label as on the canvas, ignoring case and extra spaces. */
export const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

export interface BoundFormula {
  ast: Node;
  /** The variable each name in the formula stands for, by the index the tree uses. */
  sources: string[];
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
  const sources: string[] = [];
  for (const name of parsed.names) {
    const f = model.factors.find((x) => sameName(x.label, name)) ?? model.factors.find((x) => x.id === name);
    if (!f) return { kind: 'unknownName', at: 0, name };
    if (!causes.has(f.id)) return { kind: 'notLinked', at: 0, name: f.label };
    sources.push(f.id);
  }
  return { ast: parsed.ast, sources };
}
