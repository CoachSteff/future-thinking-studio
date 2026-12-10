import type { FactorTint } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { tintFill, tintLine, TINTS } from '../lib/tints';

/** The pastel swatches shared by variables, comment boxes and driving forces (B-143). */
export function TintPicker({ help, value, onChange }: { help: string; value: FactorTint | undefined; onChange: (tint: FactorTint) => void }) {
  const { t } = useT();
  return (
    <fieldset data-help={help} className="m-0 flex flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 text-xs font-semibold text-fg-soft">{t('inspector.factor.tint')}</legend>
      <div className="flex flex-wrap gap-1.5">
        {TINTS.map((tint) => {
          const chosen = (value ?? 'none') === tint;
          return (
            <button
              key={tint}
              type="button"
              aria-pressed={chosen}
              title={t(`tint.${tint}` as MessageKey)}
              aria-label={t(`tint.${tint}` as MessageKey)}
              onClick={() => !chosen && onChange(tint)}
              className={[
                'relative size-7 rounded-full border transition-transform hover:scale-110',
                chosen ? 'ring-2 ring-brand ring-offset-2 ring-offset-[var(--color-surface)]' : '',
                tint === 'none' ? 'border-dashed border-line-strong bg-card' : 'border-transparent',
              ].join(' ')}
              style={tint === 'none' ? undefined : { background: tintFill(tint), borderColor: tintLine(tint) }}
            >
              {tint === 'none' && <span className="absolute inset-x-1 top-1/2 h-px -rotate-45 bg-line-strong" aria-hidden />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
