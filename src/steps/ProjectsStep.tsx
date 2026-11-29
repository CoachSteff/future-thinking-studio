import { ArrowLeft, Check, Folder, Info, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getEdition, type StarterFolder } from '../edition';
import { MiniMap } from '../components/MiniMap';
import { engineFor } from '../engine/engine';
import type { ScenarioModel } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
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
  // An edition can add folders of models (the hosted edition's system archetypes); one opens in place.
  const folders = getEdition().starterFolders ?? [];
  const [folderId, setFolderId] = useState<string | null>(null);
  const folder = folders.find((f) => f.id === folderId);
  const folderModels = useMemo(() => folder?.models(locale) ?? [], [folder, locale]);

  if (folder) {
    return (
      <div className="mx-auto flex max-w-[var(--container-max)] flex-col gap-6 px-5 py-6 lg:py-8">
        <section className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setFolderId(null)}
            className="flex items-center gap-1.5 self-start rounded-md px-1.5 py-1 text-sm text-fg-soft hover:bg-canvas-alt hover:text-fg"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t('frame.folder.back')}
          </button>
          <h2 className="m-0 font-serif text-2xl font-semibold tracking-tight">{t(folder.label as MessageKey)}</h2>
          <p className="m-0 text-fg-soft">{t(folder.description as MessageKey)}</p>
        </section>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {folderModels.map((m) => (
            <StarterCard key={m.meta.id} model={m} selected={current === m.meta.id} onPick={() => open(m)} />
          ))}
        </div>
      </div>
    );
  }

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
        {folders.map((f) => (
          <FolderCard key={f.id} folder={f} locale={locale} onOpen={() => setFolderId(f.id)} />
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

/** A folder of models in the gallery: a stack of previews, its name, what it holds, and how many models. */
function FolderCard({ folder, locale, onOpen }: { folder: StarterFolder; locale: Parameters<StarterFolder['models']>[0]; onOpen: () => void }) {
  const { t } = useT();
  const models = useMemo(() => folder.models(locale), [folder, locale]);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-card text-left shadow-[var(--shadow-sm)] transition-[transform,box-shadow,border-color] duration-[var(--duration)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]"
    >
      <div className="relative h-28 border-b border-line bg-canvas-alt">
        {models.slice(0, 3).reverse().map((m, i, arr) => (
          <div
            key={m.meta.id}
            className="absolute inset-y-2 rounded-md border border-line bg-card shadow-sm"
            style={{ left: `${10 + (arr.length - 1 - i) * 6}%`, right: `${10 + i * 6}%`, top: `${8 + i * 6}px` }}
          >
            <MiniMap model={m} className="block h-full w-full" />
          </div>
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-faint">
          <Folder className="size-3.5" aria-hidden />
          {t('frame.folder.kind')}
        </span>
        <span className="text-base font-semibold leading-snug">{t(folder.label as MessageKey)}</span>
        <span className="line-clamp-2 text-sm text-fg-soft">{t(folder.description as MessageKey)}</span>
        <span className="mt-auto pt-2 text-xs tabular text-fg-faint">{t('frame.folder.count', { n: models.length })}</span>
      </div>
    </button>
  );
}
