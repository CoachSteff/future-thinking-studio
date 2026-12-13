// @ts-expect-error The studio has no Node types; the tests run in Node, and Vitest empties imported CSS.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const tokens: string = readFileSync(new URL('../../node_modules/@coachsteff/designed-by-coachsteff/tokens/variables.css', import.meta.url), 'utf8');
// Every rule that sets --shadow-menu, keyed by its selector.
const rules = [...tokens.matchAll(/([^{}]+)\{[^{}]*?--shadow-menu:\s*([^;]+);/g)].map((m) => ({
  selector: m[1].trim(),
  value: m[2].replace(/\s+/g, ' ').trim(),
}));
const darkValue = /--shadow-menu-dark:\s*([^;]+);/.exec(tokens)?.[1].replace(/\s+/g, ' ').trim() ?? '';

describe('--shadow-menu', () => {
  it('has a light shadow on :root', () => {
    const light = rules.find((r) => r.selector.endsWith(':root'));
    expect(light?.value).toMatch(/rgba\(/);
    expect(light?.value).not.toContain('var(--shadow-menu-dark)');
  });

  it('switches to the dark shadow for data-theme="dark" and for a dark system theme', () => {
    expect(rules.find((r) => r.selector.endsWith(':root[data-theme="dark"]'))?.value).toBe('var(--shadow-menu-dark)');
    expect(tokens).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{ --shadow-menu: var\(--shadow-menu-dark\); \}/);
  });

  it('gives dark a 1px border-colour edge and a darker, larger shadow than light', () => {
    expect(darkValue).toMatch(/^0 0 0 1px var\(--color-border/);
    const light = rules.find((r) => r.selector.endsWith(':root'))!.value;
    const maxOf = (v: string, re: RegExp) => Math.max(...[...v.matchAll(re)].map((m) => Number(m[1])));
    const alpha = /rgba\([^)]*,\s*([\d.]+)\)/g;
    const blur = /\d+px (\d+)px (?:\d+px )?rgba/g;
    expect(maxOf(darkValue, alpha)).toBeGreaterThan(maxOf(light, alpha));
    expect(maxOf(darkValue, blur)).toBeGreaterThan(maxOf(light, blur));
  });
});
