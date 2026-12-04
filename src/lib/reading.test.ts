import { describe, expect, it } from 'vitest';
import type { Factor } from '../engine/types';
import { type Locale, type MessageKey, translate } from '../i18n';
import { formatterFor } from '../i18n/format';
import { exactReading } from './reading';

const factor = (over: Partial<Factor> = {}): Factor => ({
  id: 'f',
  label: 'F',
  role: 'dynamic',
  tint: 'blue',
  initial: 50,
  inertia: 0,
  position: { x: 0, y: 0 },
  pinnedToChart: false,
  ...over,
});

const read = (f: Factor, x: number, locale: Locale) =>
  exactReading(f, x, (key: MessageKey, params) => translate(locale, key, params), formatterFor(locale));

describe('exactReading', () => {
  it('shows an index as its number next to its band', () => {
    expect(read(factor(), 72, 'en')).toBe('72 · High');
    expect(read(factor(), 85, 'en')).toBe('85 · Very high');
    expect(read(factor(), 85, 'nl')).toBe('85 · Zeer hoog');
    expect(read(factor(), 10, 'fr')).toBe('10 · Très bas');
  });

  it('shows a stock with a unit in that unit', () => {
    const stock = factor({ kind: 'stock', unit: 'clients', initial: 40 });
    expect(read(stock, 40, 'en')).toBe('40 clients · As today');
    expect(read(stock, 1200, 'en')).toBe('1,200 clients · Very high');
  });

  it("uses the locale's decimal sign", () => {
    const kg = factor({ unit: 'kg', initial: 5 });
    expect(read(kg, 2.5, 'en')).toBe('2.5 kg · Low');
    expect(read(kg, 2.5, 'nl')).toBe('2,5 kg · Laag');
    expect(read(factor(), 72.25, 'fr')).toBe('72,25 · Élevé');
  });
});
