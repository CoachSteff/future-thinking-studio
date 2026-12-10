import { readFactor } from '../engine/quantity';
import { limitCue, type LimitCue } from '../engine/limits';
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

/**
 * Past a limit (B-112): the actual value and the limit it went past, as a full sentence for the chart and for
 * screen readers, and the value with a short phrase for a card. Null inside the range or at a limit.
 */
export function useLimitCue() {
  const { t, fmt } = useT();
  return (factor: Factor, x: number): { side: LimitCue['side']; value: string; text: string; short: string } | null => {
    const cue = limitCue(factor, x);
    if (!cue) return null;
    const unit = factor.unit ? ` ${factor.unit}` : '';
    const limit = fmt.number(cue.limit, { maximumFractionDigits: 2 });
    let value = fmt.number(x, { maximumFractionDigits: Math.abs(x) < 10 ? 1 : 0 });
    // 100.3 would round to the very limit it is past.
    if (value === limit) value = fmt.number(x, { maximumFractionDigits: 2 });
    const args = { value: `${value}${unit}`, limit: `${limit}${unit}` };
    return { side: cue.side, value: args.value, text: t(`run.limit.${cue.side}`, args), short: t(`run.limit.${cue.side}Short`, args) };
  };
}
