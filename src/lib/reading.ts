import { readFactor } from '../engine/quantity';
import type { Factor } from '../engine/types';
import { type MessageKey, useT } from '../i18n';

/** Turns an engine value into the text a person reads: a band ("High") or a quantity ("32 clients"). */
export function useReading() {
  const { t, fmt } = useT();
  return (factor: Factor, x: number): string => {
    const r = readFactor(factor, x);
    if (r.kind === 'quantity') return `${fmt.number(r.value, { maximumFractionDigits: r.decimals })} ${r.unit}`;
    return t(`level.${r.band}` as MessageKey);
  };
}
