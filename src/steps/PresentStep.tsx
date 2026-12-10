import { ChevronLeft, ChevronRight, FileDown, Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { HelpBox } from '../components/HelpBox';
import { PresentPanel } from '../components/PresentPanel';
import { Canvas } from '../canvas/Canvas';
import { loopMarker } from '../canvas/geometry';
import { type DetectedLoop, QUADRANTS, type ScenarioModel } from '../engine/types';
import { shownSignposts, SignpostList } from '../components/Signposts';
import { type MessageKey, type Translate, useT } from '../i18n';
import { useLoops } from '../lib/modelKeys';
import { useStudio } from '../store/useStudio';
import { isTyping } from '../lib/keys';
import { usePresentSlide } from '../lib/view';

interface Reveal {
  title: string;
  note: string;
  factorIds: string[];
}

/** Without a prepared walkthrough: build the diagram up feedback loop by feedback loop. */
function loopByLoop(model: ScenarioModel, loops: DetectedLoop[], t: Translate): Reveal[] {
  const shown = new Set<string>();
  return loops.map((l) => {
    for (const id of l.factorIds) shown.add(id);
    const type = t(`loops.type.${l.type}` as MessageKey);
    return {
      title: l.label ? `${l.code} ${l.label}` : `${l.code} ${type}`,
      note: t(`loops.type.${l.type}.explain` as MessageKey),
      factorIds: model.factors.filter((f) => shown.has(f.id)).map((f) => f.id),
    };
  });
}

/** Full screen where the browser allows it; the app hides its own chrome either way. */
async function enterFullscreen() {
  try {
    await document.documentElement.requestFullscreen();
  } catch {
    // Inside some frames full screen is refused; the app still hides sidebar and top bar.
  }
}

export function PresentStep() {
  const { t } = useT();
  const model = useStudio((s) => s.model);
  const presenting = useStudio((s) => s.presenting);
  const setPresenting = useStudio((s) => s.setPresenting);
  const loops = useLoops(model);
  const reveals: Reveal[] = useMemo(
    () =>
      model.walkthrough.length > 0
        ? model.walkthrough.map((w) => ({ title: w.title, note: w.note, factorIds: w.visibleFactorIds }))
        : loopByLoop(model, loops, t),
    [model, loops, t],
  );
  // After the walkthrough comes the complete diagram; then, when the scenarios have any, their signposts (B-116).
  const matrix = model.scenarioMatrix;
  const withSignposts = matrix ? QUADRANTS.filter((q) => shownSignposts(matrix.scenarios[q].signposts).length > 0) : [];
  const mapTotal = reveals.length + 1;
  const total = mapTotal + (withSignposts.length > 0 ? 1 : 0);
  const [index, setIndex] = useState(0);
  // Another model loaded while presenting starts its walkthrough from the top.
  useEffect(() => setIndex(0), [model.meta.id]);
  const request = usePresentSlide((s) => s.request);
  useEffect(() => {
    if (request === null) return;
    setIndex(Math.max(0, Math.min(total - 1, request - 1)));
    usePresentSlide.setState({ request: null });
  }, [request, total]);
  const at = Math.min(index, total - 1);
  const isLast = at === total - 1;
  const isSignposts = at === mapTotal;
  const isComplete = at >= mapTotal - 1;
  const visible = new Set(isComplete ? model.factors.map((f) => f.id) : reveals[at].factorIds);
  const hidden = new Set(model.factors.filter((f) => !visible.has(f.id)).map((f) => f.id));
  const slideTitle = isSignposts ? t('present.signposts') : isComplete ? t('present.complete') : reveals[at].title;
  // An assistant beside the step can tell which slide is showing.
  useEffect(() => {
    usePresentSlide.setState({ slide: { number: at + 1, of: total, title: slideTitle } });
    return () => usePresentSlide.setState({ slide: null });
  }, [at, total, slideTitle]);
  const markers = loops.filter((l) => l.factorIds.every((id) => visible.has(id))).flatMap((l) => loopMarker(model, l) ?? []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault();
        setIndex((i) => Math.min(total - 1, i + 1));
      } else if (['ArrowLeft', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === 'f') {
        if (useStudio.getState().presenting) exit();
        else start();
      } else if (e.key === 'Escape' && useStudio.getState().presenting && !document.fullscreenElement) {
        // Where full screen was refused, the browser's own Escape does nothing, so leave present mode here.
        exit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      setPresenting(false);
    };
  }, [setPresenting]);

  const start = () => {
    setPresenting(true);
    void enterFullscreen();
  };
  const exit = () => {
    setPresenting(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  };
  const [saving, setSaving] = useState(false);
  const downloadPdf = async () => {
    setSaving(true);
    try {
      const { downloadPresentationPdf } = await import('../lib/exportPdf');
      const complete = { title: t('present.complete'), note: t('present.complete.note', { n: loops.length }), factorIds: model.factors.map((f) => f.id) };
      await downloadPresentationPdf(model, [...reveals, complete], (n, of) => t('present.progress', { n, total: of }));
    } finally {
      setSaving(false);
    }
  };

  if (model.factors.length === 0) {
    return (
      <div className="mx-auto max-w-[var(--measure)] px-5 py-12">
        <p className="m-0 text-lg text-fg-soft">{t('run.empty')}</p>
      </div>
    );
  }

  const title = slideTitle;
  const note = isSignposts
    ? t('present.signposts.note')
    : isComplete
      ? t('present.complete.note', { n: loops.length })
      : reveals[at].note;

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative min-h-0 min-w-0 flex-1">
          {isSignposts && matrix ? (
            <div data-present-signposts="" className="grid h-full auto-rows-min grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2 lg:p-8">
              {withSignposts.map((q) => (
                <section key={q} className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-line bg-card p-4 shadow-[var(--shadow-sm)]">
                  <h3 className={`m-0 font-serif font-semibold tracking-tight ${presenting ? 'text-2xl' : 'text-xl'}`}>
                    {matrix.scenarios[q].name || `Q${QUADRANTS.indexOf(q) + 1}`}
                  </h3>
                  <SignpostList signposts={matrix.scenarios[q].signposts} model={model} large={presenting} />
                </section>
              ))}
            </div>
          ) : (
            <Canvas
              model={model}
              mode="run"
              selection={null}
              onSelect={() => undefined}
              fitKey={`${model.meta.id}-${presenting}`}
              maxZoom={presenting ? 1.9 : 1.4}
              hidden={hidden}
              markers={markers}
            />
          )}
        </div>
        <PresentPanel
          steps={[
            ...reveals,
            { title: t('present.complete'), note: t('present.complete.note', { n: loops.length }) },
            ...(withSignposts.length > 0 ? [{ title: t('present.signposts'), note: t('present.signposts.note') }] : []),
          ]}
          at={at}
          presenting={presenting}
          onJump={setIndex}
        />
      </div>
      <section className="shrink-0 border-t border-line bg-card px-5 py-4 lg:px-8">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-1 text-xs font-semibold uppercase tracking-[0.06em] text-fg-faint tabular">
              {t('present.progress', { n: at + 1, total })}
            </div>
            <h2 className={`m-0 font-serif font-semibold tracking-tight ${presenting ? 'text-3xl' : 'text-2xl'}`}>{title}</h2>
            <p className={`m-0 mt-1 text-fg-soft ${presenting ? 'text-xl' : 'text-base'}`}>{note}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIndex(Math.max(0, at - 1))}
              disabled={at === 0}
              title={t('present.prev')}
              aria-label={t('present.prev')}
              className="flex size-10 items-center justify-center rounded-full border border-line text-fg-soft hover:text-fg disabled:opacity-35"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setIndex(Math.min(total - 1, at + 1))}
              disabled={isLast}
              title={t('present.next')}
              aria-label={t('present.next')}
              className="flex size-10 items-center justify-center rounded-full bg-brand text-white hover:bg-fg hover:text-canvas disabled:opacity-35"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
            {!presenting && (
              <button
                type="button"
                onClick={() => void downloadPdf()}
                disabled={saving}
                title={t('present.pdf')}
                aria-label={t('present.pdf')}
                data-present-pdf=""
                className="ml-2 flex size-10 items-center justify-center rounded-full border border-line text-fg-soft hover:text-fg disabled:opacity-35"
              >
                <FileDown className="size-4" aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={presenting ? exit : start}
              title={presenting ? t('present.exit') : t('present.start')}
              aria-label={presenting ? t('present.exit') : t('present.start')}
              className="ml-2 flex size-10 items-center justify-center rounded-full border border-line text-fg-soft hover:text-fg"
            >
              {presenting ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}
            </button>
          </div>
        </div>
        <div className="mt-3 flex gap-1" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i <= at ? 'bg-brand' : 'bg-canvas-alt'}`} />
          ))}
        </div>
        {!presenting && <HelpBox topic="step.present" hint={t('present.keys')} className="-mx-5 -mb-4 mt-3 lg:-mx-8" />}
      </section>
    </div>
  );
}
