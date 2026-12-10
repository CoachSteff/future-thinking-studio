import { useState } from 'react';
import { slowdownOf, withSlowdown } from '../engine/pace';
import type { ScenarioModel } from '../engine/types';
import { ForcesSummary } from './ForcesSection';
import { FxToggle, NumberField } from './FxFields';
import { type MessageKey, useT } from '../i18n';
import { useStudio } from '../store/useStudio';

const UNITS = ['Weeks', 'Months', 'Quarters', 'Years'] as const;
const field = 'w-full rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg placeholder:text-fg-faint';

/** The framing of the current model, in the side panel beside the canvas: title, question, horizon, boundary, a line to the driving forces. */
export function ModelPanel() {
  const { t, fmt } = useT();
  const model = useStudio((s) => s.model);
  const meta = model.meta;
  const [fx, setFx] = useState(meta.paceHorizon !== undefined);
  const slowdown = slowdownOf(meta);
  const patchModel = useStudio((s) => s.patchModel);
  const set = (patch: Partial<ScenarioModel['meta']>) => patchModel({ meta: { ...meta, ...patch } });
  const text = (key: 'title' | 'question' | 'boundary' | 'description', label: string, placeholder: string, rows = 0) => {
    const value = meta[key] ?? '';
    const fieldKey = `${meta.id}-${key}-${value}`;
    const common = {
      defaultValue: value,
      placeholder,
      className: field,
      onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        e.currentTarget.value !== value && set({ [key]: e.currentTarget.value }),
    };
    return (
      <label data-help={`frame.${key}`} className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-fg-soft">{label}</span>
        {rows ? (
          <textarea key={fieldKey} rows={rows} {...common} className={`${field} resize-y`} />
        ) : (
          <input key={fieldKey} {...common} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        )}
      </label>
    );
  };

  return (
    <>
      <p className="m-0 text-sm text-fg-soft">{t('frame.model.intro')}</p>
      {text('title', t('frame.field.title'), t('frame.field.title.placeholder'))}
      {text('question', t('frame.field.question'), t('frame.field.question.placeholder'), 3)}
      <div data-help="frame.horizon" className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-fg-soft">{t('frame.field.horizon')}</span>
        <div className="flex gap-2">
          <input
            key={`${meta.id}-h-${meta.horizon}`}
            type="number"
            min={4}
            max={120}
            defaultValue={meta.horizon}
            aria-label={t('frame.field.horizon')}
            className={`${field} w-20`}
            onBlur={(e) => {
              const h = Math.round(Number(e.currentTarget.value));
              if (Number.isFinite(h) && h !== meta.horizon) set({ horizon: Math.max(4, Math.min(120, h)) });
            }}
          />
          <select
            value={meta.timeUnit}
            onChange={(e) => set({ timeUnit: e.currentTarget.value })}
            aria-label={t('frame.field.unit')}
            className={field}
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {t(`frame.unit.${u.toLowerCase()}` as MessageKey)}
              </option>
            ))}
            {/* A model from elsewhere may count in its own unit; it stays visible and selectable as it is. */}
            {!UNITS.includes(meta.timeUnit as (typeof UNITS)[number]) && <option value={meta.timeUnit}>{meta.timeUnit}</option>}
          </select>
        </div>
      </div>
      <div data-help="frame.pace" className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-fg-soft">{t('frame.field.pace')}</span>
          <span data-pace={slowdown} className="text-xs text-fg">
            {slowdown === 1 ? t('frame.pace.normal') : t('frame.pace.slower', { n: fmt.number(Math.round(slowdown * 10) / 10) })}
          </span>
          {slowdown !== 1 && (
            <button
              type="button"
              className="rounded-md border border-line px-2 py-0.5 text-xs text-fg-soft hover:border-line-strong hover:text-fg"
              onClick={() => patchModel({ meta: withSlowdown(model, 1).meta })}
            >
              {t('run.pace.normal')}
            </button>
          )}
          <span className="ml-auto">
            <FxToggle open={fx} onClick={() => setFx((o) => !o)} help="frame.pace" />
          </span>
        </div>
        {fx && (
          <div className="flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-line bg-canvas-alt/50 p-3">
            <NumberField
              label={t('frame.pace.horizon')}
              value={meta.paceHorizon}
              placeholder={t('fx.default', { n: fmt.number(meta.horizon) })}
              onCommit={(v) => {
                const { paceHorizon: _old, ...rest } = meta;
                patchModel({ meta: v === undefined || !(v > 0) ? rest : { ...rest, paceHorizon: Math.max(0.1, Math.min(120, v)) } });
              }}
            />
            <p className="m-0 text-xs text-fg-faint">{t('frame.pace.note')}</p>
          </div>
        )}
      </div>
      {text('boundary', t('frame.field.boundary'), t('frame.field.boundary.placeholder'), 4)}
      <ForcesSummary />
      {text('description', t('frame.field.description'), t('frame.field.description.placeholder'), 3)}
    </>
  );
}
