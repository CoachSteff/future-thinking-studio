// @ts-expect-error The studio has no Node types; the tests run in Node, and Vitest empties imported CSS.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isFormulaError, parseFormula } from '../engine/formula';
import type { Factor } from '../engine/types';
import { factorForName, formulaNameSpans } from './formulaPills';
import { NEUTRAL_FILL, tintHex, TINTS } from './tints';

describe('formulaNameSpans', () => {
  it('finds the same names as the parser in a formula that reads', () => {
    for (const text of [
      '[Active clients] * [Churn rate]',
      'max(0, Clients - Capacity)',
      'if(Quality < 40, 0.2, 0.05) + 2e5 * x_1',
      'round ( [a  b] ) ^ -Growth / .5',
    ]) {
      const parsed = parseFormula(text);
      if (isFormulaError(parsed)) throw new Error(text);
      const expected = [...parsed.spans].sort((a, b) => a.from - b.from).map((s) => [s.from, s.to]);
      expect(formulaNameSpans(text).map((s) => [s.from, s.to])).toEqual(expected);
    }
  });
  it('keeps finding names in a formula that is half typed', () => {
    expect(formulaNameSpans('[Clients] * (Growth +').map((s) => s.name)).toEqual(['Clients', 'Growth']);
    expect(formulaNameSpans('min(Clients, ').map((s) => s.name)).toEqual(['Clients']);
  });
  it('marks no name in an unclosed bracket, a function or a number', () => {
    expect(formulaNameSpans('[Active cli')).toEqual([]);
    expect(formulaNameSpans('sqrt(4) + 1.5e3')).toEqual([]);
    expect(formulaNameSpans('[  ]')).toEqual([]);
  });
  it('tidies a bracketed name as the parser does', () => {
    expect(formulaNameSpans('[ Active   clients ]')).toEqual([{ name: 'Active clients', from: 0, to: 20 }]);
  });
});

describe('factorForName', () => {
  const factors = [{ id: 'f1', label: 'Active clients' }, { id: 'f2', label: 'Growth' }] as Factor[];
  it('finds a variable by label, ignoring case and spaces, else by id', () => {
    expect(factorForName(factors, 'active  CLIENTS')?.id).toBe('f1');
    expect(factorForName(factors, 'f2')?.id).toBe('f2');
    expect(factorForName(factors, 'Unknown')).toBeUndefined();
  });
});

/** WCAG 2 contrast ratio between two #RRGGBB colours. */
function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('pill contrast', () => {
  // The pill text is the field's text colour, --color-ink; read it (and the neutral fill) from the tokens.
  const tokens: string = readFileSync(new URL('../../node_modules/@coachsteff/designed-by-coachsteff/tokens/variables.css', import.meta.url), 'utf8');
  const token = (name: string) => {
    const m = new RegExp(`${name}:\\s*light-dark\\((#[0-9A-Fa-f]{6}),\\s*(#[0-9A-Fa-f]{6})\\)`).exec(tokens);
    if (!m) throw new Error(name);
    return { light: m[1], dark: m[2] };
  };
  const ink = token('--color-ink');

  it('uses the card surface as the neutral fill', () => {
    expect(token('--color-surface')).toEqual(NEUTRAL_FILL);
  });
  for (const theme of ['light', 'dark'] as const) {
    for (const tint of TINTS) {
      it(`reads at least 4.5:1 on ${tint} in ${theme} theme`, () => {
        const fill = tintHex(tint, theme)?.fill ?? NEUTRAL_FILL[theme];
        expect(contrast(ink[theme], fill)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
