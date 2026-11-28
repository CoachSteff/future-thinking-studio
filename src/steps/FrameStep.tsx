import { Check, Info, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { MiniMap } from '../components/MiniMap';
import { engineFor } from '../engine/engine';
import type { ScenarioModel } from '../engine/types';
import { useT } from '../i18n';
import { blankModel, useStudio } from '../store/useStudio';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { localizeStarter } from '../templates/translations';

function StarterCard({ model, selected, onPick }: { model: ScenarioModel; selected: boolean; onPick: () => void }) {
  const { t } = useT();
  const loopCount = useMemo(() => engineFor(model).loops(model).length, [model]);
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      className={[
        'group flex flex-col overflow-hidden rounded-[var(--radius-lg)] border bg-card text-left shadow-[var(--shadow-sm)] transition-[transform,box-shadow,border-color] duration-[var(--duration)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]',
        selected ? 'border-brand ring-1 ring-brand' : 'border-line',
      ].join(' ')}
    >
      <div className="relative border-b border-line bg-canvas-alt">
        <MiniMap model={model} className="block h-28 w-full" />
        {selected && (
          <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">
            <Check className="size-3" aria-hidden />
            {t('frame.starters.selected')}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        {model.meta.category && (
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-faint">{model.meta.category}</span>
        )}
        <span className="text-base font-semibold leading-snug">{model.meta.title}</span>
        <span className="line-clamp-2 text-sm text-fg-soft">{model.meta.description}</span>
        <span className="mt-auto pt-2 text-xs tabular text-fg-faint">
          {t('frame.starters.factors', { n: model.factors.length })} · {t('frame.starters.loops', { n: loopCount })}
        </span>
      </div>
    </button>
  );
}

export function FrameStep() {
  const { t, locale } = useT();
  const current = useStudio((s) => s.model.meta.id);
  const loadModel = useStudio((s) => s.loadModel);
  const setStep = useStudio((s) => s.setStep);
  // Picking a starter (or the blank canvas) opens it on the canvas straight away.
  const open = (m: ScenarioModel) => {
    loadModel(m);
    setStep('map');
  };
  // Starters show and load in the interface language; once loaded, the words are the participant's own.
  const starters = useMemo(() => BUILTIN_TEMPLATES.map((m) => localizeStarter(m, locale)), [locale]);

  return (
    <div className="mx-auto flex max-w-[var(--container-max)] flex-col gap-6 px-5 py-6 lg:py-8">
      <section className="flex flex-col gap-1">
        <h2 className="m-0 font-serif text-2xl font-semibold tracking-tight">{t('frame.starters.title')}</h2>
        <p className="m-0 text-fg-soft">{t('frame.starters.intro')}</p>
        <p className="m-0 text-xs text-fg-faint">{t('frame.starters.contentLanguage')}</p>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {starters.map((m) => (
          <StarterCard key={m.meta.id} model={m} selected={current === m.meta.id} onPick={() => open(m)} />
        ))}
        <button
          type="button"
          onClick={() => {
            const blank = blankModel();
            open({ ...blank, meta: { ...blank.meta, title: t('frame.blank.untitled') } });
          }}
          aria-pressed={current === 'blank'}
          className={[
            'flex min-h-48 flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] border border-dashed p-4 text-center transition-colors hover:border-line-strong hover:bg-card/60',
            current === 'blank' ? 'border-brand bg-card' : 'border-line',
          ].join(' ')}
        >
          <Plus className="size-5 text-brand" aria-hidden />
          <span className="font-semibold">{t('frame.blank.title')}</span>
          <span className="text-sm text-fg-soft">{t('frame.blank.body')}</span>
        </button>
      </div>

      <aside className="flex items-start gap-3 rounded-[var(--radius-lg)] bg-brand-soft p-4">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-strong" aria-hidden />
        <div>
          <div className="text-sm font-semibold">{t('frame.honest.title')}</div>
          <div className="text-sm text-fg-soft">{t('frame.honest.body')}</div>
        </div>
      </aside>
    </div>
  );
}
