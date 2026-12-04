import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// A browser's storage and enough of a window for the theme and preference stores.
const fake = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};
const local = fake();
const tab = fake();
vi.stubGlobal('localStorage', local);
vi.stubGlobal('sessionStorage', tab);
vi.stubGlobal('window', {
  localStorage: local,
  sessionStorage: tab,
  matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
});
vi.stubGlobal('document', { documentElement: { lang: '', dataset: {}, classList: { toggle: () => undefined, add: () => undefined, remove: () => undefined } } });

// Rendering to a string reads a store's initial state; read the live one instead, as a mounted panel does.
vi.mock('../i18n/locale', async (original) => {
  const real = await original<typeof import('../i18n/locale')>();
  const live = <T,>(select?: (s: ReturnType<typeof real.useLocale.getState>) => T) => {
    const state = real.useLocale.getState();
    return select ? select(state) : state;
  };
  return { ...real, useLocale: Object.assign(live, real.useLocale) };
});

let SettingsStep: typeof import('./SettingsStep').SettingsStep;
let useLocale: typeof import('../i18n').useLocale;
let translate: typeof import('../i18n').translate;
let setEdition: typeof import('../edition').setEdition;
let communityEdition: typeof import('../edition').communityEdition;
beforeAll(async () => {
  ({ SettingsStep } = await import('./SettingsStep'));
  ({ useLocale, translate } = await import('../i18n'));
  ({ setEdition, communityEdition } = await import('../edition'));
  // With export styling on, the Exporting images section and its toggles show too.
  setEdition({ id: 'test', useExportStyling: () => true });
});
afterAll(() => setEdition(communityEdition));

const SECTIONS = ['appearance', 'language', 'diagram', 'charts', 'export', 'about'];
const LOCALES = ['nl', 'en', 'fr'] as const;

/** Every segmented control on a section: its label and the visible text of its options, in order. */
function controls(html: string) {
  return [...html.matchAll(/<fieldset aria-label="([^"]*)"[^>]*>(.*?)<\/fieldset>/g)].map(([, label, body]) => ({
    label,
    options: [...body.matchAll(/<button[^>]*title="([^"]*)"[^>]*>/g)].map(([, title]) => title),
  }));
}

describe('Two-way choices in Settings', () => {
  for (const locale of LOCALES) {
    it(`put the negative option left and the positive right (${locale})`, () => {
      useLocale.setState({ locale });
      const t = (key: string) => translate(locale, key as never);
      const off = t('settings.off');
      const on = t('settings.on');
      // Two-way choices that are not a yes or no: neither side is the negative one.
      const neutral = new Set([t('settings.polarity'), t('settings.export.theme')]);
      let seen = 0;
      for (const id of SECTIONS) {
        sessionStorage.setItem('fts-settings-section', id);
        for (const c of controls(renderToStaticMarkup(<SettingsStep />))) {
          if (c.options.length !== 2) continue;
          seen++;
          if (neutral.has(c.label)) continue;
          expect(c.options, `${id}: ${c.label}`).toEqual([off, on]);
        }
      }
      // Card shadows, export shadows, the copyright line, plus the two neutral ones.
      expect(seen).toBe(5);
    });
  }
});

/** Unfolds a component's output into plain elements, calling every function component in place, so a test can
 * find a field and call its handlers as the browser would. Call it while React renders, as hooks need. */
function unfold(node: ReactNode, found: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) node.forEach((n) => unfold(n, found));
  else if (isValidElement(node)) {
    const { type, props } = node as ReactElement<{ children?: ReactNode }>;
    if (typeof type === 'function') unfold((type as (p: unknown) => ReactNode)(props), found);
    else {
      found.push(node);
      unfold(props.children, found);
    }
  }
  return found;
}

describe('The Language setting', () => {
  it('is a labelled native select with each language in its own name', () => {
    useLocale.setState({ locale: 'en' });
    sessionStorage.setItem('fts-settings-section', 'language');
    const html = renderToStaticMarkup(<SettingsStep />);
    const id = html.match(/<label for="([^"]+)"[^>]*>Language<\/label>/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`<select id="${id}"`);
    expect([...html.matchAll(/<option value="(\w+)" lang="\w+"[^>]*>([^<]+)<\/option>/g)].map((m) => [m[1], m[2]])).toEqual([
      ['nl', 'Nederlands'],
      ['en', 'English'],
      ['fr', 'Français'],
    ]);
    expect(html).not.toContain('<fieldset');
  });

  it('changes the interface language when another one is picked', () => {
    useLocale.setState({ locale: 'en' });
    sessionStorage.setItem('fts-settings-section', 'language');
    let select: ReactElement<{ onChange: (e: unknown) => void; value: string }> | undefined;
    const Probe = () => {
      select = unfold(<SettingsStep />).find((e) => e.type === 'select') as typeof select;
      return null;
    };
    renderToStaticMarkup(<Probe />);
    expect(select?.props.value).toBe('en');
    select?.props.onChange({ currentTarget: { value: 'fr' } });
    expect(useLocale.getState().locale).toBe('fr');
    // The choice is kept in the browser, so a reload opens in French.
    expect(JSON.parse(localStorage.getItem('fts-locale') ?? '{}').state?.locale).toBe('fr');
  });
});
