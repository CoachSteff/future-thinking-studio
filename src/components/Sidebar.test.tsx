import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
const storage = {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => void stored.set(k, v),
  removeItem: (k: string) => void stored.delete(k),
};
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '', search: '' }, addEventListener: () => {}, localStorage: storage });

// Rendering to a string reads a store's initial state; read the live one instead, as a mounted sidebar does.
vi.mock('../lib/preferences', async (original) => {
  const real = await original<typeof import('../lib/preferences')>();
  const live = <T,>(select: (s: ReturnType<typeof real.usePreferences.getState>) => T) => select(real.usePreferences.getState());
  return { ...real, usePreferences: Object.assign(live, real.usePreferences) };
});

let Sidebar: typeof import('./Sidebar').Sidebar;
let usePreferences: typeof import('../lib/preferences').usePreferences;
let GUIDE_URL: string;
beforeAll(async () => {
  ({ Sidebar } = await import('./Sidebar'));
  ({ usePreferences } = await import('../lib/preferences'));
  ({ GUIDE_URL } = await import('../lib/guide'));
});

/** The Documentation link in the rendered sidebar, as markup. */
const guideLink = () => {
  const html = renderToStaticMarkup(<Sidebar />);
  const links = [...html.matchAll(/<a [^>]*>.*?<\/a>/g)].map((m) => m[0]).filter((a) => a.includes('Documentation'));
  expect(links).toHaveLength(1);
  return links[0];
};

describe('the Documentation link in the sidebar', () => {
  it('opens the one guide URL in a new tab, safely, and says so', () => {
    expect(GUIDE_URL).toBe('https://futurethinkingstudio.coachsteff.live/docs/');
    const a = guideLink();
    expect(a).toContain(`href="${GUIDE_URL}"`);
    expect(a).toContain('target="_blank"');
    expect(a).toContain('rel="noopener"');
    expect(a).toContain('aria-label="Documentation (opens in a new tab)"');
    expect(a).toContain('<span class="hidden flex-1 md:inline">Documentation');
  });

  it('stays on the icon rail with a tooltip', () => {
    usePreferences.getState().setSidebarCollapsed(true);
    const a = guideLink();
    expect(a).toContain(`href="${GUIDE_URL}"`);
    expect(a).toContain('title="Documentation (opens in a new tab)"');
    expect(a).toContain('<span class="hidden">Documentation');
    usePreferences.getState().setSidebarCollapsed(false);
  });
});
