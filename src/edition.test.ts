import { afterEach, describe, expect, it } from 'vitest';
import { communityEdition, getEdition, setEdition } from './edition';
import { translate } from './i18n';
import type { MessageKey } from './i18n';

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
