import type { ScenarioModel } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { useStudio } from '../store/useStudio';

const UNITS = ['Weeks', 'Months', 'Quarters', 'Years'] as const;
const field = 'w-full rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg placeholder:text-fg-faint';

/** The framing of the current model, in the side panel beside the canvas: title, question, horizon, boundary. */
export function ModelPanel() {
  const { t } = useT();
  const meta = useStudio((s) => s.model.meta);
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
      {text('boundary', t('frame.field.boundary'), t('frame.field.boundary.placeholder'), 4)}
      {text('description', t('frame.field.description'), t('frame.field.description.placeholder'), 3)}
    </>
  );
}
