import { describe, expect, it, vi } from 'vitest';

// The starters in reverse order: a test that took the agency as BUILTIN_TEMPLATES[0] gets another starter here.
vi.mock('./starters', async (importOriginal) => {
  const real = await importOriginal<typeof import('./starters')>();
  return { ...real, BUILTIN_TEMPLATES: [...real.BUILTIN_TEMPLATES].reverse() };
});

const { BUILTIN_TEMPLATES } = await import('./starters');
const { AGENCY, starterById } = await import('./byId');

/** Every test file's source, to catch a starter taken by its position. */
const testSources = import.meta.glob(['../**/*.test.ts', '../**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('Tests find a starter by id, not by its position', () => {
  it('finds the agency when the starters are reordered', () => {
    expect(BUILTIN_TEMPLATES[0].meta.id).not.toBe(AGENCY);
    expect(starterById(AGENCY).meta.id).toBe(AGENCY);
    expect(() => starterById('no-such-starter')).toThrow(/no-such-starter/);
  });

  it('no test file takes a starter as BUILTIN_TEMPLATES[n]', () => {
    expect(Object.keys(testSources).length).toBeGreaterThan(20);
    const positional = Object.entries(testSources)
      .filter(([path, src]) => !path.endsWith('starterOrder.test.ts') && /BUILTIN_TEMPLATES\s*\[\s*\d/.test(src))
      .map(([path]) => path);
    expect(positional, 'use starterById(id) from src/templates/byId.ts').toEqual([]);
  });
});
