import { describe, expect, it, vi } from 'vitest';

// These tests run without a browser; the stores only need the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { studioActions } = await import('./actions');
const { actionCatalogue, assistantReference } = await import('./assistantReference');
const { MODEL_RULES, STUDIO_GUIDE } = await import('./modelRules');

const bytes = (s: string) => new TextEncoder().encode(s).length;

describe('assistant reference', () => {
  it('names every action the edition offers, and nothing under Other', () => {
    const list = actionCatalogue();
    for (const a of studioActions()) expect(list).toContain(`\`${a.name}\``);
    expect(list).not.toContain('- Other:');
  });

  it('holds the guide, the actions and the calculation rules', () => {
    const ref = assistantReference();
    expect(ref).toContain(STUDIO_GUIDE.trim().slice(0, 200));
    expect(ref).toContain('# Your actions in the studio');
    expect(ref).toContain(MODEL_RULES.trim().slice(0, 200));
  });

  // The coachsteff.live server takes at most 64 KB of reference; the hosted edition adds its own part and the
  // button rules (about 10 KB), so the studio keeps its share under 54 KB.
  it('leaves room for an edition under the server limit', () => {
    expect(bytes(assistantReference())).toBeLessThan(54 * 1024);
  });

  // B-106: a model handed over at 50 everywhere runs flat, so the assistant pushes something and says what.
  it('tells the assistant never to hand over a flat model', () => {
    const ref = assistantReference();
    expect(ref).toContain('## When the assistant builds a model');
    expect(ref).toContain('A model with every variable at 50 and no pulse stays flat');
    expect(ref).toMatch(/After building or extending a model, the assistant therefore always pushes something/);
    expect(ref).toMatch(/policy variable[^.]*off 50/);
    expect(ref).toContain('`update_variable` with\n`{"variable": "Promotion", "start": 70}`');
    expect(ref).toMatch(/says in one sentence what it pushed and why/);
    expect(bytes(assistantReference())).toBeLessThan(54 * 1024);
  });

  it('keeps the guide in house style', () => {
    expect(STUDIO_GUIDE).not.toMatch(/[–—]/);
  });
});
