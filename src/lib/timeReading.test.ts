import { describe, expect, it } from 'vitest';
import { type Locale, type MessageKey, translate } from '../i18n';
import type { Params } from '../i18n';
import { timeAxisLabel, timeReading } from './timeReading';

const tr = (locale: Locale) => (key: MessageKey, params?: Params) => translate(locale, key, params);
const months = { timeUnit: 'Months', horizon: 36 };

describe('timeReading', () => {
  it('says where the run is, in the model unit, in each language', () => {
    expect(timeReading(tr('en'), months, 26.7)).toBe('Month 26 of 36');
    expect(timeReading(tr('nl'), months, 26.7)).toBe('Maand 26 van 36');
    expect(timeReading(tr('fr'), months, 26.7)).toBe('Mois 26 sur 36');
  });

  it('reads the end of the run as the horizon', () => {
    expect(timeReading(tr('en'), months, 36)).toBe('Month 36 of 36');
  });

  it('follows units other than months', () => {
    const years = { timeUnit: 'years', horizon: 20 };
    expect(timeReading(tr('en'), years, 5)).toBe('Year 5 of 20');
    expect(timeReading(tr('nl'), { timeUnit: 'Weeks', horizon: 52 }, 3)).toBe('Week 3 van 52');
    expect(timeReading(tr('fr'), years, 5)).toBe('Année 5 sur 20');
    expect(timeReading(tr('en'), { timeUnit: 'Days', horizon: 10 }, 4)).toBe('Time step 4 of 10');
  });
});

describe('timeAxisLabel', () => {
  it('names the unit of the time axis', () => {
    expect(timeAxisLabel(tr('en'), months)).toBe('Time (months)');
    expect(timeAxisLabel(tr('nl'), { timeUnit: 'Years' })).toBe('Tijd (jaren)');
    expect(timeAxisLabel(tr('fr'), { timeUnit: 'Weeks' })).toBe('Temps (semaines)');
    expect(timeAxisLabel(tr('en'), { timeUnit: 'Days' })).toBe('Time (days)');
  });
});
