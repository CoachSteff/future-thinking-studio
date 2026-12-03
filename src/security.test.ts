import { afterEach, describe, expect, it } from 'vitest';
import { evaluate, FUNCTIONS, isFormulaError, type Node, parseFormula } from './engine/formula';
import { normalizeModel } from './engine/model';
import { cardsFromText } from './lib/clipboard';
import { decodeModel, encodeModel, readModelFile } from './lib/share';
import { BUILTIN_TEMPLATES } from './templates/starters';
import indexHtml from '../index.html?raw';
import { CSP } from '../vite.config';

/**
 * Hostile input: the studio reads formulas, model files, share links and clipboard text from anyone. None of it
 * may run code, hang the page or reach an object's prototype.
 */

const UNSAFE = ['__proto__', 'constructor', 'prototype'];

describe('Source code', () => {
  // Every source file but this one, which has to spell the words it looks for.
  const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./security.test.ts'], { query: '?raw', import: 'default', eager: true });
  const SINKS = [/\beval\(/, /\bnew Function\b/, /\binnerHTML\b/, /\bouterHTML\b/, /\binsertAdjacentHTML\b/, /\bdocument\.write/, /\bdangerouslySetInnerHTML\b/];

  it('reads every source file', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50);
  });

  it('never turns text into code or markup', () => {
    const found = Object.entries(sources).flatMap(([file, text]) =>
      text.split('\n').flatMap((line, i) => (SINKS.some((s) => s.test(line)) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
    );
    expect(found).toEqual([]);
  });
});

describe('Content-Security-Policy', () => {
  const directive = (name: string) => CSP.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `));

  it('runs only the studio\'s own scripts', () => {
    expect(directive('script-src')).toBe("script-src 'self'");
    expect(CSP).not.toMatch(/unsafe-eval|unsafe-inline|unsafe-hashes|\*|https?:/);
    expect(directive('object-src')).toBe("object-src 'none'");
  });

  it('leaves no inline script in index.html for the policy to refuse', () => {
    const scripts = [...indexHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    expect(scripts.length).toBeGreaterThan(0);
    for (const [, attrs, body] of scripts) {
      expect(attrs).toMatch(/\bsrc=/);
      expect(body.trim()).toBe('');
    }
    expect(indexHtml).not.toMatch(/\son[a-z]+\s*=/i);
  });
});

/** A small seeded generator (mulberry32), so a failing case can be run again. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ZERO_WIDTH = ['​', '‌', '‍', '⁠', '﻿'];
const BIDI = ['‮', '‭', '‪', '‫', '‬', '⁦', '⁧', '⁨', '⁩', '‎', '‏', '؜'];
const PIECES = [
  ...FUNCTIONS.map((f) => `${f}(`),
  ...UNSAFE, ...UNSAFE.map((k) => `${k}(`), ...UNSAFE.map((k) => `[${k}]`),
  'toString(', 'valueOf(', 'hasOwnProperty(', '__defineGetter__(', 'Function(', 'eval(', 'alert(1)', 'window', 'globalThis',
  '(', ')', '[', ']', ',', ';', '+', '-', '*', '/', '^', '<', '<=', '>', '>=', '=', '<>', '.', 'e', 'E', '1e999', '-1e-999',
  '0', '1', '42', '3.14', 'NaN', 'Infinity', 'pi', 'time', 'dt', 'horizon', 'Clients', '[Active clients]', ' ', '\t', '\n',
  ...ZERO_WIDTH, ...BIDI, '\u0000', '\ud800', '\udc00', '😀', 'é', 'Ω', '٣', '́', '"', "'", '`', '${', '<script>', '\\',
];

function hostile(next: () => number, i: number): string {
  const pick = <T,>(xs: T[]) => xs[Math.floor(next() * xs.length)];
  const n = (max: number) => Math.floor(next() * max);
  switch (i % 10) {
    case 0: // 100 kB of random code units, any of them
      return Array.from({ length: 100_000 }, () => String.fromCharCode(n(0x10000))).join('');
    case 1: // 10 000-deep nesting, in several shapes
      return pick([
        () => `${'('.repeat(10_000)}1${')'.repeat(10_000)}`,
        () => `${'max('.repeat(10_000)}1${')'.repeat(10_000)}`,
        () => '-'.repeat(10_000) + '1',
        () => '2^'.repeat(10_000) + '2',
        () => '('.repeat(10_000),
        () => `${'if(1,'.repeat(10_000)}1${',0)'.repeat(10_000)}`,
      ])();
    case 2: // 100 kB built from formula pieces
      return Array.from({ length: 20_000 }, () => pick(PIECES)).join('').slice(0, 100_000);
    default: // short mixes of pieces and characters
      return Array.from({ length: 1 + n(60) }, () => (next() < 0.8 ? pick(PIECES) : String.fromCodePoint(n(0x110000) & ~0x800))).join('');
  }
}

/** Every function in a tree is one the parser knows; nothing reaches through to a property of a plain object. */
function onlyKnown(node: Node): boolean {
  switch (node.t) {
    case 'neg': return onlyKnown(node.a);
    case 'op': return onlyKnown(node.a) && onlyKnown(node.b);
    case 'call': return FUNCTIONS.includes(node.fn) && node.args.every(onlyKnown);
    default: return true;
  }
}

describe('Formula parser under hostile input', () => {
  it('reads 10 000 random and hostile strings into a tree or an error, each within 50 ms', () => {
    const next = random(0x5eed47);
    const slow: string[] = [];
    for (let i = 0; i < 10_000; i++) {
      const text = hostile(next, i);
      const start = performance.now();
      let result: ReturnType<typeof parseFormula>;
      try {
        result = parseFormula(text);
      } catch (e) {
        throw new Error(`case ${i} threw ${String(e)} on ${JSON.stringify(text.slice(0, 80))}`);
      }
      if (!isFormulaError(result)) {
        expect(onlyKnown(result.ast), `case ${i}: ${JSON.stringify(text.slice(0, 80))}`).toBe(true);
        expect(Number.isFinite(evaluate(result.ast, () => 1))).toBe(true);
      } else {
        expect(typeof result.kind).toBe('string');
      }
      const ms = performance.now() - start;
      if (ms > 50) slow.push(`case ${i}: ${ms.toFixed(1)} ms`);
    }
    expect(slow).toEqual([]);
    // The guard is 50 ms per string; the whole run takes about 4 s, too close to the 5 s default on a busy machine.
  }, 30_000);

  it.each(['constructor(1)', '__proto__(1)', 'toString(1)', 'valueOf(1)', 'hasOwnProperty(1)', 'isPrototypeOf(1, 2)'])(
    'does not take %s for a function',
    (text) => {
      expect(parseFormula(text)).toMatchObject({ kind: 'unknownFunction' });
    },
  );

  it('reads unsafe words as plain names', () => {
    const p = parseFormula('[__proto__] + constructor * prototype');
    expect(isFormulaError(p) ? p : p.names).toEqual(['__proto__', 'constructor', 'prototype']);
  });
});

/** Every key at every depth of a value, own keys only, so a key named __proto__ shows too. */
function keysOf(v: unknown, out: string[] = []): string[] {
  if (typeof v !== 'object' || v === null) return out;
  for (const k of Reflect.ownKeys(v)) {
    out.push(String(k));
    keysOf((v as Record<PropertyKey, unknown>)[k], out);
  }
  return out;
}

const polluted = () => ['polluted', 'initial', 'evil'].filter((k) => k in {} || k in Object.prototype);

/** A model file with an unsafe key at every place a key can stand. */
const BAD = (k: string) => `{"${k}": {"polluted": true, "evil": 1}, "prototype": {"polluted": true}, "constructor": {"prototype": {"polluted": true}}}`;
const hostileFile = (k: string) => `{
  "schemaVersion": "2.0.0", "${k}": {"polluted": true},
  "meta": {"title": "Hostile", "${k}": {"polluted": true}},
  "factors": [
    {"id": "a", "label": "A", "role": "lever", "position": ${BAD(k)}, "${k}": {"polluted": true}},
    {"id": "b", "label": "B", "role": "external"},
    {"id": "c", "label": "C", "role": "external"},
    {"id": "${k}", "label": "Unsafe id", "role": "lever"},
    ${BAD(k)}
  ],
  "links": [{"id": "${k}", "source": "a", "target": "b", "${k}": {"polluted": true}}, {"source": "${k}", "target": "a"}],
  "loopLabels": ${BAD(k)},
  "scenarios": [{"id": "${k}", "name": "S", "overrides": {"${k}": {"initial": 5}, "a": {"initial": 3, "${k}": {"polluted": true}}}}],
  "scenarioMatrix": {"x": {"factorId": "b", "${k}": {}}, "y": {"factorId": "c"}, "scenarios": ${BAD(k)}},
  "walkthrough": [{"id": "${k}", "title": "W", "visibleFactorIds": ["a", "${k}"], "${k}": {"polluted": true}}],
  "notes": [{"id": "${k}", "text": "N", "position": ${BAD(k)}}]
}`;

function expectClean(model: unknown) {
  expect(model).not.toBeNull();
  expect(keysOf(model).filter((k) => UNSAFE.includes(k))).toEqual([]);
  expect(JSON.stringify(model)).not.toMatch(/__proto__|"constructor"|"prototype"|polluted/);
  expect(polluted()).toEqual([]);
}

describe('Model import and share links under hostile input', () => {
  afterEach(() => {
    for (const k of ['polluted', 'initial', 'evil']) delete (Object.prototype as Record<string, unknown>)[k];
  });

  it.each(UNSAFE)('normalizeModel drops %s at every depth', (k) => {
    const model = normalizeModel(JSON.parse(hostileFile(k)));
    expectClean(model);
    expect(model!.factors.map((f) => f.id)).toEqual(['a', 'b', 'c']);
    expect(model!.scenarios[0].overrides).toEqual({ a: { initial: 3 } });
  });

  it('normalizeModel drops unsafe keys in objects built in code too', () => {
    const raw = { factors: [{ id: 'a', ['__proto__']: { polluted: true } }], links: [], meta: Object.create({ polluted: true }) };
    Object.defineProperty(raw.factors[0], '__proto__', { value: { polluted: true }, enumerable: true });
    expectClean(normalizeModel(raw));
  });

  it('normalizeModel survives nesting far deeper than a model', () => {
    let deep: unknown = { polluted: true };
    for (let i = 0; i < 100_000; i++) deep = i % 2 ? { next: deep } : [deep];
    expect(() => normalizeModel({ factors: [], links: [], meta: deep, notes: [deep] })).not.toThrow();
  });

  it.each(UNSAFE)('a model file with %s opens without it', async (k) => {
    expectClean(await readModelFile(new File([hostileFile(k)], 'hostile.scenario.json')));
  });

  it.each(UNSAFE)('a share link in the v0.8.0 format with %s opens without it', async (k) => {
    expectClean(await decodeModel(await deflate(hostileFile(k))));
  });

  it.each(UNSAFE)('a packed share link with %s opens without it', async (k) => {
    const packed = JSON.parse(await inflate(await encodeModel(normalizeModel(BUILTIN_TEMPLATES[0])!))) as unknown[];
    const bad = () => JSON.parse(BAD(k));
    const factor = (packed[2] as unknown[][])[0];
    put(packed[1], k, bad());
    factor[9] = put({ ...(factor[9] as object), note: 'kept' }, k, bad());
    (packed[2] as unknown[][]).push([k, 'Unsafe', 'lever', 0, 1, 1, 0, 0, 0, bad()]);
    (packed[3] as unknown[][])[0][7] = bad();
    (packed[5] as unknown[][])[0][3] = JSON.parse(`{"${k}": 5}`);
    packed[4] = bad();
    const model = await decodeModel(await deflate(JSON.stringify(packed)));
    expectClean(model);
    expect(model!.factors[0].note).toBe('kept');
  });

  it.each(UNSAFE)('pasted cards with %s paste without it', (k) => {
    const text = `{"kind": "future-thinking-studio/cards", "version": 2, "factors": [{"id": "a", "label": "A", "${k}": {"polluted": true}, "position": ${BAD(k)}}, {"id": "${k}"}], "links": [], "notes": [{"id": "n", "text": "x", "${k}": {}}]}`;
    const cards = cardsFromText(text);
    expectClean(cards);
    expect(cards!.factors.map((f) => f.id)).toEqual(['a']);
  });
});

/** An own property, even for __proto__, where plain assignment would set the prototype instead. */
function put<T>(o: T, k: string, value: unknown): T {
  Object.defineProperty(o, k, { value, enumerable: true, writable: true, configurable: true });
  return o;
}

async function deflate(text: string) {
  const stream = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function inflate(code: string) {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  const stream = new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}
