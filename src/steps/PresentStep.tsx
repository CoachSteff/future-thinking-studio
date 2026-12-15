import { ChevronLeft, ChevronRight, Clapperboard, Download, FileCode2, FileDown, GalleryHorizontal, Maximize2, Minimize2, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { HelpBox } from '../components/HelpBox';
import { PresentPanel } from '../components/PresentPanel';
import { ForcesRadar } from '../components/ForcesSection';
import { ratingColor, ratingSymbol } from '../components/Sparkline';
import { Timeline } from '../components/Timeline';
import { Canvas } from '../canvas/Canvas';
import { loopMarker } from '../canvas/geometry';
import { QUADRANTS, type ScenarioModel } from '../engine/types';
import { SignpostList } from '../components/Signposts';
import { type MessageKey, useLocale, useT } from '../i18n';
import { type PresentationData, presentationData, presentationSlides, type Slide } from '../lib/presentationSlides';
import { IDLE, LOOP_STEP_MS, type Playback, playFrames, RUN_TICK_MS, tick, toggle } from '../lib/presentPlay';
import { timeAxisLabel, timeReading } from '../lib/timeReading';
import { useStudio } from '../store/useStudio';
import { isTyping } from '../lib/keys';
import { fileName, save } from '../lib/exportImage';
import { videoScript } from '../lib/videoScript';
import { usePresentSlide } from '../lib/view';
import { usePreferences } from '../lib/preferences';

const DIAGRAM: Slide['kind'][] = ['build', 'map', 'loop'];

/** Full screen where the browser allows it; the app hides its own chrome either way. */
async function enterFullscreen() {
  try {
    await document.documentElement.requestFullscreen();
  } catch {
    // Inside some frames full screen is refused; the app still hides sidebar and top bar.
  }
}

export function PresentStep() {
  const { t, fmt } = useT();
  const model = useStudio((s) => s.model);
  const presenting = useStudio((s) => s.presenting);
  const setPresenting = useStudio((s) => s.setPresenting);
  // The whole story from one list (B-129): the slideshow, its Steps panel and the PDF all show these slides.
  const data = useMemo(() => presentationData(model), [model]);
  const slides = useMemo(() => presentationSlides(model, data, t, fmt), [model, data, t, fmt]);
  const total = Math.max(1, slides.length);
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
  const slide: Slide | undefined = slides[at];
  const slideTitle = slide?.title ?? '';
  // Playing the slide (B-130): view state only, back to rest whenever the slide changes.
  const [play, setPlay] = useState<Playback>(IDLE);
  useEffect(() => setPlay(IDLE), [at, slide?.kind, slide?.loopKey, slide?.run, model]);
  const frames = playFrames(slide, data);
  const kind = slide?.kind;
  useEffect(() => {
    if (play.mode !== 'playing' || !kind || frames === 0) return;
    const id = window.setInterval(() => setPlay((p) => tick(p, kind, frames)), kind === 'loop' ? LOOP_STEP_MS : RUN_TICK_MS);
    return () => window.clearInterval(id);
  }, [play.mode, kind, frames]);
  const togglePlay = () => {
    if (!kind || frames === 0) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setPlay((p) => toggle(p, kind, frames, reduced));
  };
  const toggleRef = useRef<(() => void) | undefined>(undefined);
  toggleRef.current = frames > 0 ? togglePlay : undefined;

  // An assistant beside the step can tell which slide is showing.
  useEffect(() => {
    usePresentSlide.setState({ slide: { number: at + 1, of: total, title: slideTitle } });
    return () => usePresentSlide.setState({ slide: null });
  }, [at, total, slideTitle]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (e.key === ' ' && toggleRef.current) {
        // A slide that plays takes Space for Play and Pause; the arrow keys still change slide.
        e.preventDefault();
        toggleRef.current();
      } else if (['ArrowRight', 'PageDown', ' '].includes(e.key)) {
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
    // A focused button would also take Space as a click on key up, playing or changing slide twice.
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' && !isTyping(e)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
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
      await downloadPresentationPdf(model, slides, (n, of) => t('present.progress', { n, total: of }), { data, t, fmt });
    } finally {
      setSaving(false);
    }
  };
  const downloadCarousel = async () => {
    setSaving(true);
    try {
      const { downloadCarouselPdf } = await import('../lib/exportCarousel');
      await downloadCarouselPdf(model, slides, { data, t, fmt });
    } finally {
      setSaving(false);
    }
  };
  const downloadHtml = async () => {
    const { downloadPresentationHtml } = await import('../lib/exportHtml');
    const { polarityNotation } = usePreferences.getState();
    downloadPresentationHtml(model, slides, { data, t, fmt, locale: useLocale.getState().locale, notation: polarityNotation });
  };

  if (!slide) {
    return (
      <div className="mx-auto max-w-[var(--measure)] px-5 py-12">
        <p className="m-0 text-lg text-fg-soft">{t('run.empty')}</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col short-land:flex-row">
      <div className="short-row flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative min-h-0 min-w-0 flex-1" data-present-slide={slide.kind}>
          <SlideBody model={model} slide={slide} data={data} presenting={presenting} play={play} />
        </div>
        <PresentPanel
          steps={slides}
          at={at}
          presenting={presenting}
          onJump={setIndex}
        />
      </div>
      <section className="shrink-0 border-t border-line bg-card px-5 py-4 lg:px-8 short-land:flex short-land:w-64 short-land:flex-col short-land:overflow-y-auto short-land:border-l short-land:border-t-0">
        <div className="flex items-start gap-4 short-land:flex-wrap">
          <div className="min-w-0 flex-1 short-land:basis-full">
            <div className="mb-1 text-xs font-semibold uppercase tracking-[0.06em] text-fg-faint tabular">
              {t('present.progress', { n: at + 1, total })}
            </div>
            <h2 className={`m-0 font-serif font-semibold tracking-tight ${presenting ? 'text-3xl' : 'text-2xl'} short-land:text-xl`}>{slide.title}</h2>
            <p className={`m-0 mt-1 text-fg-soft ${presenting ? 'text-xl' : 'text-base'} short-land:text-sm`}>{slide.note}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 short-land:order-first short-land:flex-wrap">
            {frames > 0 && (
              <button
                type="button"
                onClick={togglePlay}
                title={t(playLabel(play))}
                aria-label={t(playLabel(play))}
                data-present-play={play.mode}
                className="mr-2 flex size-10 items-center justify-center rounded-full border border-line text-fg-soft hover:text-fg"
              >
                {play.mode === 'playing' ? (
                  <Pause className="size-4" aria-hidden />
                ) : play.mode === 'done' ? (
                  <RotateCcw className="size-4" aria-hidden />
                ) : (
                  <Play className="size-4" aria-hidden />
                )}
              </button>
            )}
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
              <ExportMenu
                saving={saving}
                onPdf={() => void downloadPdf()}
                onScript={() =>
                  save(new Blob([videoScript(slides, model, { data, t, fmt })], { type: 'text/markdown;charset=utf-8' }), fileName(model, 'md'))
                }
                onHtml={() => void downloadHtml()}
                onCarousel={() => void downloadCarousel()}
              />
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
        {!presenting && <HelpBox topic="step.present" hint={t('present.keys')} className="-mx-5 -mb-4 mt-3 lg:-mx-8 short-land:order-first short-land:-mt-4 short-land:mb-3 short-land:shrink-0 short-land:border-t-0 short-land:border-b" foldable />}
      </section>
    </div>
  );
}

/**
 * The Presentation's downloads, one Export button (B-134): a menu that opens above it and works from the keyboard
 * (arrows, Home, End, Enter or Space, Escape back to the button). Its keys stay inside the menu, so the arrows do
 * not also change slide.
 */
function ExportMenu({
  saving,
  onPdf,
  onScript,
  onHtml,
  onCarousel,
}: {
  saving: boolean;
  onPdf: () => void;
  onScript: () => void;
  onHtml: () => void;
  onCarousel: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = () => [...(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const close = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  const choose = (action: () => void) => {
    setOpen(false);
    button.current?.focus();
    action();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    const move: Record<string, number> = { ArrowDown: (i + 1) % list.length, ArrowUp: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1 };
    if (e.key in move) list[move[e.key]]?.focus();
    else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
      if (e.key === 'Escape') button.current?.focus();
      if (e.key === 'Tab') return;
    } else if ((e.key === ' ' || e.key === 'Enter') && i >= 0) list[i].click();
    else if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation();
  };

  const item = 'flex w-full items-center gap-2.5 whitespace-nowrap rounded-[5px] px-2.5 py-1.5 text-left text-sm text-fg hover:bg-canvas-alt focus:bg-canvas-alt focus:outline-none';
  return (
    <div ref={root} className="relative ml-2" onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={saving}
        aria-expanded={open}
        aria-haspopup="menu"
        title={t('present.export')}
        aria-label={t('present.export')}
        data-present-export=""
        className="flex size-10 items-center justify-center rounded-full border border-line text-fg-soft hover:text-fg disabled:opacity-35"
      >
        <Download className="size-4" aria-hidden />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={t('present.export')}
          className="absolute bottom-full right-0 z-30 mb-1.5 w-max min-w-56 short-land:fixed short-land:bottom-2 short-land:right-2 short-land:mb-0 rounded-[var(--radius-md)] border border-line bg-card p-1 shadow-[var(--shadow-menu)]"
        >
          <button type="button" role="menuitem" tabIndex={-1} className={item} onClick={() => choose(onPdf)} data-present-export-item="pdf" data-present-pdf="">
            <FileDown className="size-4 text-fg-soft" aria-hidden />
            {t('present.pdf')}
          </button>
          <button type="button" role="menuitem" tabIndex={-1} className={item} onClick={() => choose(onScript)} data-present-export-item="script">
            <Clapperboard className="size-4 text-fg-soft" aria-hidden />
            {t('present.script')}
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={item}
            onClick={() => choose(onHtml)}
            title={t('present.html.hint')}
            data-present-export-item="html"
          >
            <FileCode2 className="size-4 text-fg-soft" aria-hidden />
            {t('present.html')}
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={item}
            onClick={() => choose(onCarousel)}
            title={t('present.carousel.hint')}
            data-present-export-item="carousel"
          >
            <GalleryHorizontal className="size-4 text-fg-soft" aria-hidden />
            {t('present.carousel')}
          </button>
        </div>
      )}
    </div>
  );
}

const playLabel = (p: Playback): MessageKey => (p.mode === 'playing' ? 'present.pause' : p.mode === 'done' ? 'present.replay' : 'present.play');

/** What a slide shows above its title and note. */
function SlideBody({
  model,
  slide,
  data,
  presenting,
  play,
}: {
  model: ScenarioModel;
  slide: Slide;
  data: PresentationData;
  presenting: boolean;
  play: Playback;
}) {
  const { t } = useT();
  const card = 'flex min-w-0 flex-col gap-2 rounded-[var(--radius-lg)] border border-line bg-card p-4 shadow-[var(--shadow-sm)]';
  const heading = `m-0 font-serif font-semibold tracking-tight ${presenting ? 'text-2xl' : 'text-xl'}`;
  const matrix = model.scenarioMatrix;

  if (DIAGRAM.includes(slide.kind)) {
    const visible = new Set(slide.factorIds ?? model.factors.map((f) => f.id));
    const hidden = new Set(model.factors.filter((f) => !visible.has(f.id)).map((f) => f.id));
    const loop = slide.loopKey ? data.loops.find((l) => l.key === slide.loopKey) : undefined;
    const markers = data.loops.filter((l) => l.factorIds.every((id) => visible.has(id))).flatMap((l) => loopMarker(model, l) ?? []);
    const highlight = loop
      ? { links: new Map(loop.linkIds.map((id) => [id, `var(--loop-${loop.type === 'R' ? 'reinforcing' : 'balancing'})`])), factors: new Set(loop.factorIds) }
      : undefined;
    return (
      <Canvas
        model={model}
        mode="run"
        selection={null}
        onSelect={() => undefined}
        fitKey={`${model.meta.id}-${presenting}`}
        maxZoom={presenting ? 1.9 : 1.4}
        hidden={hidden}
        markers={markers}
        highlight={highlight}
        activeMarker={loop?.key}
        lit={loop && (play.mode === 'playing' || play.mode === 'paused') ? loop.linkIds[play.frame % loop.linkIds.length] : undefined}
      />
    );
  }

  if (slide.kind === 'forces')
    return (
      <div data-present-forces="" className="flex h-full items-center justify-center overflow-y-auto p-5 lg:p-8">
        <ForcesRadar forces={model.forces ?? []} factors={model.factors} />
      </div>
    );

  if (slide.kind === 'run') {
    const run = data.runs[slide.run ?? 0];
    // At rest the whole run shows; playing draws it up to the current step.
    const step = run ? (play.mode === 'idle' ? run.result.times.length - 1 : Math.min(play.frame, run.result.times.length - 1)) : 0;
    return (
      <div data-present-run="" className="flex h-full flex-col p-5 lg:p-8">
        {run && (
          <span data-time-reading className={`self-end tabular text-fg-soft ${presenting ? 'text-lg' : 'text-sm'}`}>
            {timeReading(t, model.meta, run.result.times[step] ?? 0)}
          </span>
        )}
        <div className="relative min-h-0 flex-1">
          {run && <Timeline model={model} result={run.result} stepIndex={step} fill timeLabel={timeAxisLabel(t, model.meta)} />}
        </div>
      </div>
    );
  }

  if (slide.kind === 'futures' && matrix) {
    const name = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
    return (
      <div data-present-futures="" className="flex h-full flex-col gap-2 overflow-y-auto p-5 lg:p-8">
        <div className="grid flex-1 auto-rows-fr grid-cols-1 gap-4 md:grid-cols-2">
          {QUADRANTS.map((q, i) => (
            <section key={q} data-present-quadrant={q} className={card}>
              <h3 className={heading}>
                <span className="mr-2 rounded-full bg-brand-soft px-1.5 py-0.5 align-middle text-[10px] font-bold text-brand-strong">Q{i + 1}</span>
                {matrix.scenarios[q].name || `Q${i + 1}`}
              </h3>
              <p className={`m-0 text-fg-soft ${presenting ? 'text-lg' : 'text-sm'}`}>{matrix.scenarios[q].narrative}</p>
            </section>
          ))}
        </div>
        <p className="m-0 text-center text-xs text-fg-faint">
          {name(matrix.x.factorId)}: {matrix.x.lowLabel} → {matrix.x.highLabel} · {name(matrix.y.factorId)}: {matrix.y.lowLabel} → {matrix.y.highLabel}
        </p>
      </div>
    );
  }

  if (slide.kind === 'signposts' && matrix)
    return (
      <div data-present-signposts="" className="grid h-full auto-rows-min grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2 lg:p-8">
        {(slide.quadrants ?? []).map((q) => (
          <section key={q} className={card}>
            <h3 className={heading}>{matrix.scenarios[q].name || `Q${QUADRANTS.indexOf(q) + 1}`}</h3>
            <SignpostList signposts={matrix.scenarios[q].signposts} model={model} large={presenting} />
          </section>
        ))}
      </div>
    );

  if (slide.kind === 'tunnel' && matrix && data.tunnel) {
    const tunnel = data.tunnel;
    return (
      <div data-present-tunnel="" className="h-full overflow-auto p-5 lg:p-8">
        <table className={`w-full table-fixed border-separate border-spacing-0 ${presenting ? 'text-lg' : 'text-sm'}`}>
          <thead>
            <tr>
              <th className="border-b-2 border-line p-2 text-left text-xs font-semibold text-fg-soft">{t('tunnel.table.scenario')}</th>
              {model.scenarios.map((s) => (
                <th key={s.id} className="border-b-2 border-line p-2 text-left font-semibold">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {QUADRANTS.map((q, i) => (
              <tr key={q}>
                <td className="border-b border-line p-2 font-semibold">{matrix.scenarios[q].name || `Q${i + 1}`}</td>
                {model.scenarios.map((s) => {
                  const cell = tunnel.cells.find((c) => c.quadrant === q && c.strategyId === s.id);
                  return (
                    <td key={s.id} className="border-b border-line p-2">
                      {cell && (
                        <span className="flex items-baseline gap-2">
                          <span className="w-8 font-bold tabular" style={{ color: ratingColor(cell.rating) }}>
                            {ratingSymbol(cell.rating)}
                          </span>
                          <span className="text-fg-soft">{t(`rating.${cell.rating}` as MessageKey)}</span>
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <td className="p-2 font-semibold">{t('tunnel.table.robustness')}</td>
              {model.scenarios.map((s) => (
                <td key={s.id} data-present-robustness={tunnel.robustness[s.id]} className="p-2 font-semibold">
                  {t(`robust.${tunnel.robustness[s.id]}` as MessageKey)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  if (slide.kind === 'conclusion')
    return (
      <div data-present-conclusion="" className="flex h-full items-center overflow-y-auto p-5 lg:p-10">
        <ul className={`mx-auto m-0 flex max-w-4xl list-none flex-col gap-4 p-0 ${presenting ? 'text-2xl' : 'text-lg'}`}>
          {(slide.points ?? []).map((p, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="mt-2.5 size-2 shrink-0 rounded-full bg-brand" aria-hidden />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </div>
    );

  return null;
}
