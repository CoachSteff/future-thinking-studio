import { ArrowRight, CircleCheck, Lightbulb, Minus, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Canvas } from '../canvas/Canvas';
import { Segmented, SegmentedOption } from '../components/Segmented';
import { Timeline } from '../components/Timeline';
import { engineFor } from '../engine/engine';
import { classifyShape, type Shape, SHAPES, shapeCurve } from '../engine/shape';
import type { Factor, ScenarioModel } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { usePreferences } from '../lib/preferences';
import { useRun } from '../store/useRun';
import { useStudio } from '../store/useStudio';
import { isTyping } from './MapStep';

const NUDGE = 0.15;
/** Seconds of real time for a whole run at 1x. */
const RUN_SECONDS = 12;

const primary =
  'inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-sm font-bold text-white transition-colors hover:bg-fg hover:text-canvas disabled:opacity-40 disabled:hover:bg-brand disabled:hover:text-white';
const secondary =
  'inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-sm text-fg-soft transition-colors hover:border-line-strong hover:text-fg';

function defaultWatch(model: ScenarioModel): Factor | undefined {
  return (
    model.factors.find((f) => f.pinnedToChart && f.desirability === 1) ??
    model.factors.find((f) => f.role === 'dynamic') ??
    model.factors[0]
  );
}

const unitKey = (timeUnit: string) => {
  const u = timeUnit.toLowerCase();
  return ['months', 'weeks', 'quarters', 'years'].includes(u) ? u : 'other';
};

export function RunStep() {
  const { t } = useT();
  const { chartRange, setChartRange } = usePreferences();
  const model = useStudio((s) => s.model);
  const selection = useStudio((s) => s.selection);
  const select = useStudio((s) => s.select);
  const setStep = useStudio((s) => s.setStep);
  const run = useRun();

  const engine = engineFor(model);
  const loops = useMemo(() => engine.loops(model), [engine, model]);
  const result = useMemo(() => engine.run(model, { nudges: run.nudges, loops }), [engine, model, run.nudges, loops]);

  // A changed model makes the old run meaningless.
  useEffect(() => run.reset(), [model]);

  const horizon = model.meta.horizon;
  // Predicting first is an option, not a gate: the simulation starts straight away.
  const [predicting, setPredicting] = useState(false);
  const done = run.time >= horizon - 1e-6;

  useEffect(() => {
    if (!run.playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const st = useRun.getState();
      const next = Math.min(horizon, st.time + ((now - last) / 1000) * (horizon / RUN_SECONDS) * st.speed);
      last = now;
      st.setTime(next);
      if (next >= horizon) st.setPlaying(false);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run.playing, horizon]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.key !== ' ') return;
      e.preventDefault();
      const st = useRun.getState();
      if (st.time >= horizon) st.setTime(0);
      st.setPlaying(!st.playing);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [horizon]);

  if (model.factors.length === 0) {
    return (
      <div className="mx-auto max-w-[var(--measure)] px-5 py-12">
        <p className="m-0 text-lg text-fg-soft">{t('run.empty')}</p>
      </div>
    );
  }

  const dt = result.times[1] - result.times[0] || 0.1;
  const stepIndex = Math.min(result.times.length - 1, Math.round(run.time / dt));
  const values = Object.fromEntries(model.factors.map((f) => [f.id, result.values[f.id][stepIndex]]));
  const signals = Object.fromEntries(model.links.map((l) => [l.id, result.linkSignals[l.id]?.[stepIndex] ?? 0]));
  const watch = model.factors.find((f) => f.id === run.prediction?.factorId) ?? defaultWatch(model);
  const ghost = run.prediction && watch ? shapeCurve(run.prediction.shape, result.values[watch.id][0]) : undefined;
  const selected = selection?.kind === 'factor' ? model.factors.find((f) => f.id === selection.id) : undefined;
  const actual = watch ? classifyShape(result.values[watch.id]) : 'flat';

  return (
    <div className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        <Canvas
          model={model}
          mode="run"
          selection={selection}
          onSelect={select}
          values={values}
          signals={run.time > 0 ? signals : undefined}
          flowing={run.playing}
          watchId={watch?.id}
          fitKey={model.meta.id}
          reserveRight={predicting || (done && run.prediction) ? 344 : 0}
        />

        {predicting && watch && <PredictCard model={model} initialWatch={watch.id} onClose={() => setPredicting(false)} />}
        {done && run.prediction && <CompareCard predicted={run.prediction.shape} actual={actual} onLoops={() => setStep('loops')} onAgain={run.reset} />}

        {!predicting && (
          <div
            data-ui
            className="absolute inset-x-0 bottom-3 flex justify-center px-3"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {selected ? (
              <div className="flex items-center gap-2 rounded-full border border-line bg-card py-1 pl-4 pr-1 shadow-[var(--shadow-md)]">
                <span className="max-w-40 truncate text-sm font-semibold">{selected.label}</span>
                <span className="hidden text-xs text-fg-faint sm:inline">{t('run.nudge.title')}</span>
                <button type="button" className={secondary} disabled={done} onClick={() => run.nudge(selected.id, -NUDGE)}>
                  <Minus className="size-3.5" aria-hidden />
                  {t('run.nudge.less')}
                </button>
                <button type="button" className={secondary} disabled={done} onClick={() => run.nudge(selected.id, NUDGE)}>
                  <Plus className="size-3.5" aria-hidden />
                  {t('run.nudge.more')}
                </button>
              </div>
            ) : (
              <p className="pointer-events-none m-0 hidden text-xs text-fg-faint md:block">{t('run.nudge.hint')}</p>
            )}
          </div>
        )}
      </div>

      <section className="shrink-0 border-t border-line bg-card px-4 pb-2 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 text-sm font-semibold">{t('run.chart.title')}</h2>
          <Segmented label={t('run.chart.range')}>
            {(['fit', 'full'] as const).map((value) => (
              <SegmentedOption
                key={value}
                pressed={chartRange === value}
                title={t(value === 'fit' ? 'run.chart.fitHint' : 'run.chart.fullHint')}
                onClick={() => setChartRange(value)}
              >
                {t(value === 'fit' ? 'run.chart.fit' : 'run.chart.full')}
              </SegmentedOption>
            ))}
          </Segmented>
          <span className="mr-auto" />
          {!run.prediction && run.time === 0 && !predicting && (
            <button type="button" className={secondary} onClick={() => setPredicting(true)} title={t('run.predict.optional')}>
              <Lightbulb className="size-3.5" aria-hidden />
              {t('run.predict.title')}
            </button>
          )}
          <span className="text-xs tabular text-fg-soft">
            {t('run.clock', { unit: unitKey(model.meta.timeUnit), t: Math.floor(run.time), h: horizon })}
          </span>
          <button
            type="button"
            className={secondary}
            onClick={() => run.setSpeed(run.speed === 1 ? 2 : 1)}
            title={t('run.speed')}
          >
            <span className="tabular">{run.speed}×</span>
          </button>
          <button
            type="button"
            className={secondary}
            onClick={run.reset}
            title={t('run.reset')}
            aria-label={t('run.reset')}
          >
            <RotateCcw className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            className={primary}
            onClick={() => {
              setPredicting(false);
              if (done) run.setTime(0);
              run.setPlaying(!run.playing);
            }}
          >
            {run.playing ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
            {run.playing ? t('run.pause') : t('run.play')}
          </button>
        </div>
        <Timeline
          model={model}
          result={result}
          stepIndex={stepIndex}
          watchId={watch?.id}
          ghost={ghost}
          range={chartRange}
          onScrub={(time) => (run.setPlaying(false), run.setTime(time))}
        />
      </section>
    </div>
  );
}

function ShapeIcon({ shape }: { shape: Shape }) {
  const pts = shapeCurve(shape, shape === 'fall' || shape === 'fall-rise' ? 0.7 : shape === 'flat' ? 0.5 : 0.3, 16)
    .map(([u, v]) => `${2 + u * 28},${2 + (1 - v) * 16}`)
    .join(' ');
  return (
    <svg width={32} height={20} viewBox="0 0 32 20" aria-hidden className="shrink-0">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const shapeKey = (s: Shape) => `shape.${s}` as MessageKey;

/** Desirable friction: say what you expect before you see it. */
function PredictCard({ model, initialWatch, onClose }: { model: ScenarioModel; initialWatch: string; onClose: () => void }) {
  const { t } = useT();
  const predict = useRun((s) => s.predict);
  const [factorId, setFactorId] = useState(initialWatch);
  const [shape, setShape] = useState<Shape | null>(null);
  const watchable = model.factors.filter((f) => f.role === 'dynamic');

  return (
    <div
      data-ui
      className="absolute right-3 top-3 z-10 flex w-[20rem] max-w-[calc(100%-1.5rem)] flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-card p-4 shadow-[var(--shadow-lg)]"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2">
        <Lightbulb className="size-4 text-brand" aria-hidden />
        <h2 className="m-0 font-serif text-lg font-semibold tracking-tight">{t('run.predict.title')}</h2>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-fg-soft">{t('run.predict.factor')}</span>
        <select
          value={factorId}
          onChange={(e) => setFactorId(e.currentTarget.value)}
          className="rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg"
        >
          {(watchable.length ? watchable : model.factors).map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
        <legend className="mb-1.5 p-0 text-xs font-semibold text-fg-soft">
          {t('run.predict.question', { h: model.meta.horizon, unit: unitKey(model.meta.timeUnit) })}
        </legend>
        {SHAPES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={shape === s}
            onClick={() => setShape(s)}
            className={[
              'flex items-center gap-3 rounded-[var(--radius-md)] border px-2.5 py-1.5 text-left text-sm transition-colors',
              shape === s ? 'border-brand bg-brand-soft text-fg' : 'border-line text-fg-soft hover:border-line-strong hover:text-fg',
            ].join(' ')}
          >
            <span className={shape === s ? 'text-brand-strong' : 'text-fg-faint'}>
              <ShapeIcon shape={s} />
            </span>
            {t(shapeKey(s))}
          </button>
        ))}
      </fieldset>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onClose} className="text-xs text-fg-faint underline-offset-2 hover:text-fg hover:underline">
          {t('run.predict.skip')}
        </button>
        <button type="button" className={primary} disabled={!shape} onClick={() => {
            if (!shape) return;
            predict({ factorId, shape });
            onClose();
          }}>
          <Play className="size-3.5" aria-hidden />
          {t('run.predict.go')}
        </button>
      </div>
    </div>
  );
}

function CompareCard({
  predicted,
  actual,
  onLoops,
  onAgain,
}: {
  predicted: Shape;
  actual: Shape;
  onLoops: () => void;
  onAgain: () => void;
}) {
  const { t } = useT();
  const match = predicted === actual;
  return (
    <div
      data-ui
      className="absolute right-3 top-3 z-10 flex w-[20rem] max-w-[calc(100%-1.5rem)] flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-card p-4 shadow-[var(--shadow-lg)]"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2">
        {match ? (
          <CircleCheck className="size-4 text-[var(--color-leaf)]" aria-hidden />
        ) : (
          <Lightbulb className="size-4 text-[var(--color-orange)]" aria-hidden />
        )}
        <h2 className="m-0 font-serif text-lg font-semibold tracking-tight">
          {match ? t('run.compare.match') : t('run.compare.miss')}
        </h2>
      </div>
      <p className="m-0 text-sm text-fg-soft">
        {t('run.compare.line', { p: t(shapeKey(predicted)), a: t(shapeKey(actual)) })}
      </p>
      <p className="m-0 text-sm font-semibold">{t('run.compare.question')}</p>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={secondary} onClick={onAgain}>
          <RotateCcw className="size-3.5" aria-hidden />
          {t('run.reset')}
        </button>
        <button type="button" className={primary} onClick={onLoops}>
          {t('run.compare.toLoops')}
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
