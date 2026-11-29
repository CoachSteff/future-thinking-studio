import { readFactor } from '../engine/quantity';
import type { Factor } from '../engine/types';
import { type MessageKey, useT } from '../i18n';

/**
 * Turns a value into the text a person reads: with a unit the number ("32 clients"), without one a band
 * ("High"), and beyond the scale how many times it is ("Very high ×3.2"), so growth is never hidden.
 */
export function useReading() {
  const { t, fmt } = useT();
  return (factor: Factor, x: number): string => {
    const r = readFactor(factor, x);
    if (r.unit) return `${fmt.number(r.value, { maximumFractionDigits: Math.abs(r.value) < 10 ? 1 : 0 })} ${r.unit}`;
    const band = t(`level.${r.band}` as MessageKey);
    return r.beyond ? `${band} ×${fmt.number(r.beyond, { maximumFractionDigits: r.beyond < 10 ? 1 : 0 })}` : band;
  };
}
