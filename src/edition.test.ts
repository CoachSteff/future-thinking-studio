import { afterEach, describe, expect, it } from 'vitest';
import { communityEdition, getEdition, setEdition } from './edition';
import { translate } from './i18n';
import type { MessageKey } from './i18n';
import type { Factor } from './engine/types';
import { createElement } from 'react';

describe('Editions', () => {
  afterEach(() => setEdition(communityEdition));

  it('starts as the community edition, which keeps work in the browser and adds nothing', () => {
    expect(getEdition()).toEqual(communityEdition);
    expect(getEdition().persistLocally).toBe(true);
    expect(getEdition().screens).toEqual([]);
  });

  it('keeps the community defaults for fields an edition leaves out', () => {
    setEdition({ id: 'hosted', persistLocally: false });
    expect(getEdition()).toMatchObject({ id: 'hosted', persistLocally: false, screens: [] });
  });

  it('translates the edition’s own keys, with NL as fallback, without touching the studio’s keys', () => {
    setEdition({ id: 'hosted', messages: { nl: { 'x.hello': 'Hallo {name}' }, en: { 'x.hello': 'Hello {name}' } } });
    expect(translate('en', 'x.hello' as MessageKey, { name: 'Steff' })).toBe('Hello Steff');
    expect(translate('fr', 'x.hello' as MessageKey, { name: 'Steff' })).toBe('Hallo Steff');
    expect(translate('en', 'sim.open')).toBe('Simulate');
  });
});

describe('Mounting an edition after the store exists', () => {
  it('loads saved work from the storage the edition chose, and finds its screen in the address', async () => {
    const store = new Map<string, string>();
    const fake = (m: Map<string, string>) =>
      ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }) as Storage;
    const tab = new Map<string, string>();
    Object.assign(globalThis, { localStorage: fake(store), sessionStorage: fake(tab), window: { location: { hash: '#/x-settings' }, addEventListener: () => undefined } });
    const { useStudio } = await import('./store/useStudio');
    tab.set('fts-studio', JSON.stringify({ state: { model: { ...useStudio.getState().model, meta: { ...useStudio.getState().model.meta, title: 'In this tab' } } }, version: 0 }));
    store.set('fts-studio', JSON.stringify({ state: { model: { ...useStudio.getState().model, meta: { ...useStudio.getState().model.meta, title: 'From before' } } }, version: 0 }));
    setEdition({ id: 'hosted', persistLocally: false, screens: [{ id: 'settings', icon: (() => null) as never, label: 'x', render: () => null }] });
    await useStudio.persist.rehydrate();
    useStudio.getState().syncAddress();
    expect(useStudio.getState().model.meta.title).toBe('In this tab');
    expect(useStudio.getState().screen).toBe('settings');
  });
});

describe('The data upload hook (B-048)', () => {
  const sales = { id: 'sales', label: 'Sales', role: 'dynamic', tint: 'none', initial: 50, inertia: 2, position: { x: 0, y: 0 }, pinnedToChart: false } as const;
  const panel = async () => {
    if (typeof window === 'undefined') {
      const fake = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as Storage; };
      Object.assign(globalThis, { localStorage: fake(), sessionStorage: fake(), window: { location: { hash: '' }, addEventListener: () => undefined } });
    }
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { FactorPanel } = await import('./components/Inspector');
    return (factor: Factor) => renderToStaticMarkup(createElement(FactorPanel, { factor }));
  };
  afterEach(() => setEdition(communityEdition));

  it('renders no upload control in the community edition', async () => {
    const render = await panel();
    expect(getEdition().FactorData).toBeUndefined();
    const html = render(sales);
    expect(html).toContain('Sales');
    expect(html).not.toContain('type="file"');
    expect(html).not.toContain('data-factor-data');
  });

  it('renders the edition’s own section in the variable’s panel', async () => {
    const render = await panel();
    setEdition({
      id: 'hosted',
      FactorData: ({ factor }) => createElement('input', { type: 'file', 'data-factor-data': factor.id }),
    });
    expect(render(sales)).toContain('data-factor-data="sales"');
  });

  it('says on a data variable without its series that it runs at its starting value', async () => {
    const render = await panel();
    const html = render({ ...sales, data: { mode: 'follow', source: 'a.csv', column: 'A' } });
    expect(html).toContain('data-data-missing');
  });
});
