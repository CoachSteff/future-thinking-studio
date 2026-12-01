import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// A browser's storage, so the preferences store persists and rehydrates as it does in the studio.
const stored = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => void stored.set(k, v),
    removeItem: (k: string) => void stored.delete(k),
  },
});

// Rendering to a string reads a store's initial state; read the live one instead, as a mounted panel does.
vi.mock('../lib/preferences', async (original) => {
  const real = await original<typeof import('../lib/preferences')>();
  const live = <T,>(select: (s: ReturnType<typeof real.usePreferences.getState>) => T) => select(real.usePreferences.getState());
  return { ...real, usePreferences: Object.assign(live, real.usePreferences) };
});

let usePreferences: typeof import('../lib/preferences').usePreferences;
let SidePanel: typeof import('./SidePanel').SidePanel;
let CollapsedPanel: typeof import('./SidePanel').CollapsedPanel;
beforeAll(async () => {
  ({ usePreferences } = await import('../lib/preferences'));
  ({ SidePanel, CollapsedPanel } = await import('./SidePanel'));
});
afterEach(() => usePreferences.getState().setInspectorCollapsed(false));

const panel = () => renderToStaticMarkup(<SidePanel title="Axes"><p>body</p></SidePanel>);

describe('The shared side panel setting', () => {
  it('shows the panel with its fold button while open', () => {
    const html = panel();
    expect(html).toContain('<aside');
    expect(html).toContain('body');
    expect(html).toMatch(/aria-label="Collapse panel" aria-expanded="true"/);
  });

  it('folds every tab at once: the panel leaves only a button that opens it again', () => {
    usePreferences.getState().setInspectorCollapsed(true);
    const html = panel();
    expect(html).not.toContain('<aside');
    expect(html).not.toContain('body');
    expect(html).toMatch(/aria-label="Expand panel: Axes" aria-expanded="false"/);
    // The Map's inspector reads the same setting, through the same strip.
    expect(renderToStaticMarkup(<CollapsedPanel title="Properties" />)).toContain('aria-label="Expand panel: Properties"');
  });

  it('remembers a folded panel in the browser, so a reload keeps it folded', async () => {
    usePreferences.getState().setInspectorCollapsed(true);
    expect(JSON.parse(stored.get('fts-preferences')!).state.inspectorCollapsed).toBe(true);
    // A reload: a fresh store and fresh panels, reading only what the browser kept.
    vi.resetModules();
    ({ usePreferences } = await import('../lib/preferences'));
    ({ SidePanel } = await import('./SidePanel'));
    expect(usePreferences.getState().inspectorCollapsed).toBe(true);
    expect(panel()).not.toContain('<aside');
  });
});
