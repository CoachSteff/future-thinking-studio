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
