import { describe, expect, it, vi } from 'vitest';

// The stores only need storage and an address here; there is no browser.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, removeEventListener: () => {}, localStorage: storage });
const { useRun } = await import('../store/useRun');
const { spaceToPlay } = await import('./simulation');

/** Just enough of an element for `closest`: a tag and attributes, matched by `tag`, `[attr]`, `[attr="v"]` and `tag[attr]` selectors. */
function element(tag: string, attrs: string[] | Record<string, string> = [], parent: FakeElement | null = null): FakeElement {
  const values: Record<string, string> = Array.isArray(attrs) ? Object.fromEntries(attrs.map((a) => [a, ''])) : attrs;
  const el: FakeElement = {
    tagName: tag.toUpperCase(),
    parent,
    matches: (sel) =>
      sel.split(',').some((part) => {
        const m = /^([\w-]*)(?:\[([\w-]+)(?:="([^"]*)")?\])?$/.exec(part.trim());
        if (!m) throw new Error(`fake closest cannot match ${part}`);
        const [, t, attr, value] = m;
        if (t && t.toLowerCase() !== tag.toLowerCase()) return false;
        if (attr && !(attr in values)) return false;
        return value === undefined || values[attr] === value;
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

  // B-136: native control semantics win (WCAG 2.1.1); Space only plays when no control has the focus.
  const controls: [string, FakeElement][] = [
    ['a button (Start, Enlarge, Reset)', element('button', [], panel)],
    ['a button reached through its icon', element('svg', [], element('button', ['data-enlarge'], panel))],
    ['a range input', element('input', { type: 'range' }, panel)],
    ['a checkbox input', element('input', { type: 'checkbox' }, panel)],
    ['a select', element('select', ['data-push-variable'], panel)],
    ['a textarea', element('textarea', [], panel)],
    ['a link', element('a', { href: '#/map' }, panel)],
    ['a summary', element('summary', [], panel)],
    ['a contenteditable element', element('div', { contenteditable: 'true' }, panel)],
    ...['button', 'radio', 'checkbox', 'switch', 'menuitem', 'tab', 'slider', 'option'].map(
      (role): [string, FakeElement] => [`role=${role}`, element('div', { role, tabindex: '0' }, panel)],
    ),
  ];
  for (const [name, target] of controls)
    it(`leaves Space to ${name}`, () => {
      const { toggle, prevented } = space(target);
      expect(toggle).not.toHaveBeenCalled();
      expect(prevented).toBe(false);
    });

  it('still plays from the chart, the panel body and the page body', () => {
    for (const target of [element('svg', ['data-chart'], panel), element('div', { role: 'group' }, panel), element('body'), element('a')]) {
      const { toggle, prevented } = space(target);
      expect(toggle).toHaveBeenCalledOnce();
      expect(prevented).toBe(true);
    }
  });

  it('ignores other keys', () => {
    const e = { key: 'Enter', target: panel, preventDefault: vi.fn() };
    const toggle = vi.fn();
    spaceToPlay(e as unknown as KeyboardEvent, toggle);
    expect(toggle).not.toHaveBeenCalled();
  });
});
