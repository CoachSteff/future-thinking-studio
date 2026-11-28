import { Trash2, Wand2, X } from 'lucide-react';
import type { CausalLink, Factor, FactorRole, LinkDelay, LinkStrength } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { useReading } from '../lib/reading';
import { useStudio } from '../store/useStudio';
import { Choice } from './Choice';
import { ModelPanel } from './ModelPanel';

const field = 'w-full rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg';

/** The side panel of the Map step: edit the selected factor or arrow. Every change is one undo step. */
export function Inspector() {
  const { t } = useT();
  const selection = useStudio((s) => s.selection);
  const model = useStudio((s) => s.model);
  const select = useStudio((s) => s.select);
  const factor = selection?.kind === 'factor' ? model.factors.find((f) => f.id === selection.id) : undefined;
  const link = selection?.kind === 'link' ? model.links.find((l) => l.id === selection.id) : undefined;
  // With nothing selected the panel frames the model itself; on small screens it then stays out of the way.
  const framing = !factor && !link;

  return (
    <aside
      data-ui
      className={[
        'absolute inset-y-0 right-0 z-10 w-[19rem] max-w-full flex-col border-l border-line bg-card shadow-[var(--shadow-lg)] lg:static lg:flex lg:shadow-none',
        framing ? 'hidden' : 'flex',
      ].join(' ')}
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="m-0 flex-1 truncate text-sm font-semibold">
          {factor ? t('inspector.factor.title') : link ? t('inspector.link.title') : t('frame.model.title')}
        </h2>
        {!framing && (
          <button
            type="button"
            onClick={() => select(null)}
            title={t('inspector.close')}
            aria-label={t('inspector.close')}
            className="flex size-7 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
        {factor && <FactorPanel factor={factor} />}
        {link && <LinkPanel link={link} />}
        {framing && <ModelPanel />}
        {framing && <p className="m-0 mt-auto border-t border-line pt-4 text-xs leading-relaxed text-fg-faint">{t('map.hint')}</p>}
      </div>
    </aside>
  );
}

function FactorPanel({ factor }: { factor: Factor }) {
  const { t } = useT();
  const reading = useReading();
  const update = useStudio((s) => s.updateFactor);
  const remove = useStudio((s) => s.deleteFactor);
  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-fg-soft">{t('inspector.factor.name')}</span>
        {/* key: a new factor gets a fresh field, so the cursor lands in the right one */}
        <input
          key={`${factor.id}-${factor.label}`}
          className={field}
          defaultValue={factor.label}
          autoFocus={factor.label === t('canvas.newFactor')}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => e.currentTarget.value.trim() !== factor.label && update(factor.id, { label: e.currentTarget.value.trim() || factor.label })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      <Choice<FactorRole>
        vertical
        label={t('inspector.factor.role')}
        value={factor.role}
        onChange={(role) => update(factor.id, { role })}
        options={[
          { value: 'dynamic', label: t('role.dynamic') },
          { value: 'lever', label: t('role.lever') },
          { value: 'external', label: t('role.external') },
        ]}
      />
      <p className="-mt-3 m-0 text-xs text-fg-faint">{t(`role.${factor.role}.hint` as MessageKey)}</p>
      <label className="flex flex-col gap-1.5">
        <span className="flex text-xs font-semibold text-fg-soft">
          <span className="flex-1">{t('inspector.factor.start')}</span>
          <span className="font-normal tabular">{reading(factor, factor.initial)}</span>
        </span>
        <input
          key={`${factor.id}-start-${factor.initial}`}
          type="range"
          min={5}
          max={95}
          step={5}
          defaultValue={Math.round(factor.initial * 100)}
          className="accent-[var(--color-signature)]"
          onPointerUp={(e) => update(factor.id, { initial: Number(e.currentTarget.value) / 100 })}
          onKeyUp={(e) => update(factor.id, { initial: Number(e.currentTarget.value) / 100 })}
        />
      </label>
      <Choice<-1 | 0 | 1>
        label={t('inspector.factor.indicator')}
        value={factor.desirability ?? 0}
        onChange={(desirability) => update(factor.id, { desirability })}
        options={[
          { value: 0, label: t('indicator.none') },
          { value: 1, label: t('indicator.higher') },
          { value: -1, label: t('indicator.lower') },
        ]}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={factor.pinnedToChart}
          onChange={(e) => update(factor.id, { pinnedToChart: e.currentTarget.checked })}
          className="size-4 accent-[var(--color-signature)]"
        />
        {t('inspector.factor.chart')}
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-fg-soft">{t('inspector.factor.note')}</span>
        <textarea
          key={`${factor.id}-note-${factor.note ?? ''}`}
          className={`${field} min-h-20 resize-y`}
          defaultValue={factor.note ?? ''}
          onBlur={(e) => (e.currentTarget.value || undefined) !== factor.note && update(factor.id, { note: e.currentTarget.value || undefined })}
        />
      </label>
      <DeleteButton label={t('inspector.factor.delete')} onClick={() => remove(factor.id)} />
    </>
  );
}

function LinkPanel({ link }: { link: CausalLink }) {
  const { t } = useT();
  const factors = useStudio((s) => s.model.factors);
  const update = useStudio((s) => s.updateLink);
  const remove = useStudio((s) => s.deleteLink);
  const a = factors.find((f) => f.id === link.source)?.label ?? '';
  const b = factors.find((f) => f.id === link.target)?.label ?? '';
  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="text-sm font-semibold">
          {a} <span className="text-fg-faint">→</span> {b}
        </div>
        <p className="m-0 rounded-[var(--radius-md)] bg-brand-soft px-3 py-2 text-sm text-fg">
          {t('inspector.link.sentence', {
            a,
            b,
            dir: link.polarity === 1 ? 'same' : 'opposite',
            strength: link.strength,
            delay: link.delay,
          })}
        </p>
      </div>
      <Choice<1 | -1>
        label={t('inspector.link.direction')}
        value={link.polarity}
        onChange={(polarity) => update(link.id, { polarity })}
        options={[
          { value: 1, label: <>+ {t('link.positive')}</> },
          { value: -1, label: <>{'−'} {t('link.negative')}</> },
        ]}
      />
      <p className="-mt-3 m-0 text-xs text-fg-faint">
        {link.polarity === 1 ? t('link.positive.hint') : t('link.negative.hint')}
      </p>
      <Choice<LinkStrength>
        label={t('inspector.link.strength')}
        value={link.strength}
        onChange={(strength) => update(link.id, { strength })}
        options={[
          { value: 'gentle', label: t('link.weak') },
          { value: 'normal', label: t('link.moderate') },
          { value: 'strong', label: t('link.strong') },
        ]}
      />
      <Choice<LinkDelay>
        label={t('inspector.link.delay')}
        value={link.delay}
        onChange={(delay) => update(link.id, { delay })}
        options={[
          { value: 'instant', label: t('link.instant') },
          { value: 'short', label: <>|| {t('link.short')}</> },
          { value: 'long', label: <>||| {t('link.long')}</> },
        ]}
      />
      <p className="m-0 text-xs text-fg-faint">{t('inspector.link.reshape')}</p>
      {(link.sourcePort || link.targetPort) && (
        <button
          type="button"
          onClick={() => update(link.id, { sourcePort: undefined, targetPort: undefined })}
          className="flex items-center gap-2 self-start rounded-md border border-line px-2.5 py-1.5 text-xs text-fg-soft hover:border-line-strong hover:text-fg"
        >
          <Wand2 className="size-3.5" aria-hidden />
          {t('inspector.link.autoPorts')}
        </button>
      )}
      <DeleteButton label={t('inspector.link.delete')} onClick={() => remove(link.id)} />
    </>
  );
}

function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-auto flex items-center gap-2 self-start rounded-md px-2 py-1.5 text-sm text-fg-soft hover:bg-canvas-alt hover:text-warn"
    >
      <Trash2 className="size-4" aria-hidden />
      {label}
    </button>
  );
}
