import type { Translate } from '../i18n';

/** A model's free-text time unit as the key the messages select on. */
export const unitKey = (timeUnit: string) => {
  const u = timeUnit.toLowerCase();
  return ['months', 'weeks', 'quarters', 'years'].includes(u) ? u : 'other';
};

/**
 * Where the run is in time, in the model's own unit ("Month 26 of 36"). The panel and the enlarged chart both call
 * this, so the two readings can never drift apart (B-111).
 */
export const timeReading = (t: Translate, meta: { timeUnit: string; horizon: number }, time: number) =>
  t('run.clock', { unit: unitKey(meta.timeUnit), t: Math.floor(time), h: meta.horizon });

/** The name of the chart's time axis, with its unit ("Time (months)"). */
export const timeAxisLabel = (t: Translate, meta: { timeUnit: string }) =>
  t('run.chart.timeAxis', { unit: unitKey(meta.timeUnit), name: meta.timeUnit.trim().toLowerCase() });
