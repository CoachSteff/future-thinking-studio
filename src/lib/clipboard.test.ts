import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { cardsFromText, cardsToText } from './clipboard';

const starter = BUILTIN_TEMPLATES[0];

describe('copying and pasting cards', () => {
  it('carries the chosen cards and only the arrows between them', () => {
    const [a, b] = starter.factors;
    const text = cardsToText(starter, [a.id, b.id], []);
    const cards = cardsFromText(text)!;
    expect(cards.factors.map((f) => f.id)).toEqual([a.id, b.id]);
    expect(cards.links.every((l) => [a.id, b.id].includes(l.source) && [a.id, b.id].includes(l.target))).toBe(true);
    expect(cards.factors[0]).toEqual(a);
  });

  it('ignores text that is not cards from the studio, and checks what it reads', () => {
    expect(cardsFromText('hello')).toBeNull();
    expect(cardsFromText('{"factors": []}')).toBeNull();
    expect(cardsFromText(JSON.stringify({ kind: 'future-thinking-studio/cards', factors: [], notes: [] }))).toBeNull();
    const odd = cardsFromText(
      JSON.stringify({ kind: 'future-thinking-studio/cards', version: 2, factors: [{ id: 'x', label: 'X', initial: 7 }], links: [{ source: 'x', target: 'gone' }] }),
    )!;
    expect(odd.factors[0].initial).toBe(7);
    expect(odd.links).toEqual([]);
    // Cards copied before the stock-flow engine held 0..1 values; they arrive converted.
    const old = cardsFromText(JSON.stringify({ kind: 'future-thinking-studio/cards', version: 1, factors: [{ id: 'y', label: 'Y', initial: 0.3 }] }))!;
    expect(old.factors[0].initial).toBeCloseTo(30);
  });

  it('pastes with fresh ids, shifted, as one undo step, and selects the first card', async () => {
    // These tests run without a browser; the store only needs the address and an event hook.
    vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {} });
    const { useStudio } = await import('../store/useStudio');
    useStudio.getState().loadModel(structuredClone(starter));
    const [a, b] = starter.factors;
    const before = useStudio.getState().model;
    const cards = cardsFromText(cardsToText(before, [a.id, b.id], []))!;
    useStudio.getState().pasteCards(cards, { x: 32, y: 32 });
    const after = useStudio.getState().model;
    expect(after.factors).toHaveLength(before.factors.length + 2);
    const pasted = after.factors.slice(-2);
    expect(pasted.map((f) => f.label)).toEqual([a.label, b.label]);
    expect(pasted.some((f) => f.id === a.id || f.id === b.id)).toBe(false);
    expect(pasted[0].position).toEqual({ x: a.position.x + 32, y: a.position.y + 32 });
    const newIds = new Set(pasted.map((f) => f.id));
    expect(after.links.length - before.links.length).toBe(cards.links.length);
    expect(after.links.slice(before.links.length).every((l) => newIds.has(l.source) && newIds.has(l.target))).toBe(true);
    expect(useStudio.getState().selection).toEqual({ kind: 'factor', id: pasted[0].id });
    useStudio.getState().undo();
    expect(useStudio.getState().model).toBe(before);
  });
});
