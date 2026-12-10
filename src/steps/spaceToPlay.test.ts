import { describe, expect, it, vi } from 'vitest';

// The stores only need storage and an address here; there is no browser.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, removeEventListener: () => {}, localStorage: storage });
const { useRun } = await import('../store/useRun');
const { spaceToPlay } = await import('./simulation');

/** Just enough of an element for `closest`: a tag and attributes, matched by `tag` and `[attr]` selectors. */
function element(tag: string, attrs: string[] = [], parent: FakeElement | null = null): FakeElement {
  const el: FakeElement = {
    tagName: tag.toUpperCase(),
    parent,
    matches: (sel) =>
      sel.split(',').some((part) => {
        const p = part.trim();
        const attr = /^\[([\w-]+)\]$/.exec(p);
        return attr ? attrs.includes(attr[1]) : p.toLowerCase() === tag.toLowerCase();
      }),
    closest: (sel) => {
      for (let at: FakeElement | null = el; at; at = at.parent) if (at.matches(sel)) return at;
      return null;
    },
  };
  return el;
}
interface FakeElement {
  tagName: string;
  parent: FakeElement | null;
  matches: (sel: string) => boolean;
  closest: (sel: string) => FakeElement | null;
}

const space = (target: FakeElement) => {
  const e = { key: ' ', target, preventDefault: vi.fn() };
  const toggle = vi.fn();
  spaceToPlay(e as unknown as KeyboardEvent, toggle);
  return { toggle, prevented: e.preventDefault.mock.calls.length > 0 };
};

describe('Space in the open run panel', () => {
  useRun.getState().setOpen(true);
  const panel = element('section');

  it('plays and pauses when nothing in particular has the focus', () => {
    const { toggle, prevented } = space(panel);
    expect(toggle).toHaveBeenCalledOnce();
    expect(prevented).toBe(true);
  });

  it('leaves a focused [data-push] button alone, so Space presses it as on any button', () => {
    for (const target of [element('button', ['data-push'], panel), element('span', [], element('button', ['data-push'], panel))]) {
      const { toggle, prevented } = space(target);
      expect(toggle).not.toHaveBeenCalled();
      expect(prevented).toBe(false);
    }
  });
});
