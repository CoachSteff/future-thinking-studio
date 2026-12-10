import { Plus, Signpost as SignpostIcon, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { scaleOf } from '../engine/quantity';
import { type Factor, MAX_SIGNPOSTS, type ScenarioModel, type Signpost } from '../engine/types';
import { type Formatter, type Translate, useT } from '../i18n';

/** What a tied signpost watches, in words: "Client budgets rising above 70 EUR". Empty without a variable. */
export function signpostWatch(s: Signpost, factors: Factor[], t: Translate, fmt: Formatter): string {
  const f = s.factorId === undefined ? undefined : factors.find((x) => x.id === s.factorId);
  if (!f || s.threshold === undefined) return '';
  const value = fmt.number(s.threshold, { maximumFractionDigits: 2 });
  return t('futures.signpost.watch', {
    variable: f.label,
    direction: t(s.direction === 'below' ? 'futures.signpost.below' : 'futures.signpost.above'),
    value: f.unit ? `${value} ${f.unit}` : value,
  });
}

/** The signposts worth showing: a line with text or a variable; an empty line is still being written. */
export const shownSignposts = (list?: Signpost[]) => (list ?? []).filter((s) => s.text.trim() || s.factorId);

/** A scenario's signposts, read only: on the enlarged view and in the Presentation step. */
export function SignpostList({ signposts, model, large = false }: { signposts?: Signpost[]; model: ScenarioModel; large?: boolean }) {
  const { t, fmt } = useT();
  const lines = shownSignposts(signposts);
  if (lines.length === 0) return null;
  return (
    <ul data-signpost-list="" aria-label={t('futures.signposts')} className={`m-0 flex list-none flex-col gap-1 p-0 ${large ? 'text-lg' : 'text-sm'}`}>
      {lines.map((s, i) => {
        const watch = signpostWatch(s, model.factors, t, fmt);
        return (
          <li key={i} className="flex items-start gap-1.5">
            <SignpostIcon className={`mt-0.5 shrink-0 text-brand ${large ? 'size-5' : 'size-3.5'}`} aria-hidden />
            <span className="min-w-0">
              <span className="text-fg">{s.text.trim() || watch}</span>
              {watch && s.text.trim() && <span className="block text-fg-faint">{watch}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const field = 'min-w-0 rounded-[var(--radius-md)] border border-line bg-canvas px-2 py-1 text-sm text-fg';

/**
 * Up to five signposts for one scenario (B-116): an observable event, optionally tied to a variable crossing a
 * threshold in its own unit. Nothing matches them automatically; they are what participants watch for.
 */
export function SignpostEditor({ signposts = [], factors, onChange }: { signposts?: Signpost[]; factors: Factor[]; onChange: (next: Signpost[]) => void }) {
  const { t, fmt } = useT();
  const list = useRef<HTMLUListElement>(null);
  const added = useRef(false);
  // A line just added takes the focus, so a keyboard user types straight on.
  useEffect(() => {
    if (!added.current) return;
    added.current = false;
    list.current?.querySelector<HTMLInputElement>('li:last-child input[data-signpost-text]')?.focus();
  }, [signposts.length]);

  const set = (i: number, next: Signpost) => onChange(signposts.map((s, j) => (j === i ? next : s)));
  const tie = (i: number, factorId: string) => {
    const s = signposts[i];
    const f = factors.find((x) => x.id === factorId);
    if (!f) return set(i, { text: s.text });
    // A first tie starts at three quarters of the variable's scale: a sign is something that stands out.
    const threshold = s.factorId === undefined || s.threshold === undefined ? Math.round(scaleOf(f) * 0.75 * 100) / 100 : s.threshold;
    set(i, { text: s.text, factorId, direction: s.direction ?? 'above', threshold });
  };
  const full = signposts.length >= MAX_SIGNPOSTS;

  return (
    <section data-help="scenario.signposts" data-signposts="" className="flex flex-col gap-1.5 border-t border-line pt-2">
      <h4 className="m-0 flex items-center gap-1.5 text-xs font-semibold text-fg-soft">
        <SignpostIcon className="size-3.5" aria-hidden />
        {t('futures.signposts')}
      </h4>
      {signposts.length > 0 && (
        <ul ref={list} className="m-0 flex list-none flex-col gap-2 p-0">
          {signposts.map((s, i) => {
            const f = s.factorId === undefined ? undefined : factors.find((x) => x.id === s.factorId);
            return (
              <li key={i} data-signpost={i} className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <input
                    key={`text-${s.text}`}
                    data-signpost-text=""
                    defaultValue={s.text}
                    maxLength={200}
                    aria-label={t('futures.signpost.text', { n: i + 1 })}
                    placeholder={t('futures.signpost.placeholder')}
                    onBlur={(e) => e.currentTarget.value !== s.text && set(i, { ...s, text: e.currentTarget.value })}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    className={`${field} flex-1`}
                  />
                  <button
                    type="button"
                    data-signpost-remove=""
                    onClick={() => onChange(signposts.filter((_, j) => j !== i))}
                    title={t('futures.signpost.remove')}
                    aria-label={t('futures.signpost.remove')}
                    className="flex size-7 shrink-0 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-warn"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1 text-xs">
                  <select
                    data-signpost-variable=""
                    value={f?.id ?? ''}
                    aria-label={t('futures.signpost.variable')}
                    onChange={(e) => tie(i, e.currentTarget.value)}
                    className={`${field} max-w-full text-xs ${f ? 'min-w-36 flex-[1_1_9rem]' : 'border-transparent bg-transparent text-fg-faint hover:border-line'}`}
                  >
                    <option value="">{t('futures.signpost.noVariable')}</option>
                    {factors.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                  {f && (
                    <>
                      <select
                        data-signpost-direction=""
                        value={s.direction ?? 'above'}
                        aria-label={t('futures.signpost.direction')}
                        onChange={(e) => set(i, { ...s, direction: e.currentTarget.value === 'below' ? 'below' : 'above' })}
                        className={`${field} text-xs`}
                      >
                        <option value="above">{t('futures.signpost.above')}</option>
                        <option value="below">{t('futures.signpost.below')}</option>
                      </select>
                      <span className="flex items-center gap-1">
                        <input
                          key={`threshold-${s.threshold}`}
                          data-signpost-threshold=""
                          type="number"
                          inputMode="decimal"
                          step="any"
                          defaultValue={s.threshold}
                          aria-label={t('futures.signpost.threshold', { unit: f.unit || t('futures.signpost.index') })}
                          onBlur={(e) => {
                            const v = e.currentTarget.valueAsNumber;
                            if (Number.isFinite(v) && v !== s.threshold) set(i, { ...s, threshold: v });
                            else e.currentTarget.value = String(s.threshold ?? '');
                          }}
                          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                          className={`${field} w-20 text-xs tabular`}
                        />
                        {f.unit && <span className="text-fg-faint">{f.unit}</span>}
                      </span>
                    </>
                  )}
                </div>
                {f && !s.text.trim() && <span className="text-[11px] text-fg-faint">{signpostWatch(s, factors, t, fmt)}</span>}
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        data-signpost-add=""
        disabled={full}
        onClick={() => {
          added.current = true;
          onChange([...signposts, { text: '' }]);
        }}
        title={full ? t('futures.signpost.full', { n: MAX_SIGNPOSTS }) : t('futures.signposts.hint')}
        className="flex items-center gap-1 self-start rounded-md px-1.5 py-1 text-xs font-semibold text-brand hover:bg-canvas-alt disabled:text-fg-faint disabled:hover:bg-transparent"
      >
        <Plus className="size-3.5" aria-hidden />
        {full ? t('futures.signpost.full', { n: MAX_SIGNPOSTS }) : t('futures.signpost.add')}
      </button>
    </section>
  );
}
