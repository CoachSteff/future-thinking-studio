import { describe, expect, it } from 'vitest';
import { selectRange } from './selection';

const order = ['a', 'b', 'c', 'd', 'e'];
const sorted = (s: Set<string>) => [...s].sort();

describe('Selecting models on Projects', () => {
  it('toggles one model with a plain click', () => {
    expect(sorted(selectRange(new Set(), order, 'b', null))).toEqual(['b']);
    expect(sorted(selectRange(new Set(['b', 'c']), order, 'b', null))).toEqual(['c']);
  });

  it('selects everything between the last click and a Shift-click, in either direction', () => {
    expect(sorted(selectRange(new Set(['b']), order, 'd', 'b'))).toEqual(['b', 'c', 'd']);
    expect(sorted(selectRange(new Set(['e']), order, 'c', 'e'))).toEqual(['c', 'd', 'e']);
  });

  it('clears the range when the Shift-clicked model was selected', () => {
    expect(sorted(selectRange(new Set(order), order, 'd', 'b'))).toEqual(['a', 'e']);
  });

  it('falls back to a single toggle when the anchor is gone', () => {
    expect(sorted(selectRange(new Set(), order, 'c', 'zz'))).toEqual(['c']);
  });
});
