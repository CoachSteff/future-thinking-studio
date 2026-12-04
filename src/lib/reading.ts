import { readFactor } from '../engine/quantity';
import type { Factor } from '../engine/types';
import { type Formatter, type MessageKey, type Translate, useT } from '../i18n';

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

/**
 * The exact value next to its band, for a slider's label and aria-valuetext: "72 · Very high", "2.5 kg · Low".
 * The number follows the locale's decimal sign and keeps up to two decimals.
 */
export function exactReading(factor: Factor, x: number, t: Translate, fmt: Formatter): string {
  const r = readFactor(factor, x);
  const n = fmt.number(r.value, { maximumFractionDigits: 2 });
  return t('inspector.factor.startReading', {
    value: r.unit ? `${n} ${r.unit}` : n,
    level: t(`level.${r.band}` as MessageKey),
  });
}
