import { ArrowDown, ArrowRight, ArrowUp, ChevronDown, CircleCheck, Dices, Lightbulb, Maximize2, Minus, Pause, Play, Plus, RotateCcw, Scale, X, Zap } from 'lucide-react';
import { scaleOf } from '../engine/quantity';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChartDialog } from '../components/ChartDialog';
import { timeAxisLabel, timeReading, unitKey } from '../lib/timeReading';
import { Segmented, SegmentedOption } from '../components/Segmented';
import { Timeline } from '../components/Timeline';
import { dominanceSegments } from '../engine/dominance';
import { engineFor } from '../engine/engine';
import { expectedFor } from '../engine/expected';
import { isFlatRun, restingLoops, STEP_POINTS, STEP_TIME } from '../engine/flat';
import { earlyLimitHit, MAX_SLOWDOWN, slowdownOf, slowdownToFit, withSlowdown } from '../engine/pace';
import { usesRandom } from '../engine/formula';
import { newSeed } from '../engine/random';
import { classifyShape, type Shape, SHAPES, shapeCurve, shapeVerdict } from '../engine/shape';
import type { DetectedLoop, Factor, ScenarioModel } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { usePreferences } from '../lib/preferences';
import { closeFlatHint, flatHintClosed, pushSize, pushTarget } from '../lib/push';
import { useRun } from '../store/useRun';
import { useStudio } from '../store/useStudio';
import { isTyping } from '../lib/keys';
import { behaviourKey } from '../lib/modelKeys';

/** A pulse moves a variable by this share of its scale. */
const NUDGE = 0.15;
/** Seconds of real time for a whole run at 1x. */
const RUN_SECONDS = 12;

const primary =
  'inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-sm font-bold text-white transition-colors hover:bg-fg hover:text-canvas disabled:opacity-40 disabled:hover:bg-brand disabled:hover:text-white';
const headerIcon = 'flex size-7 shrink-0 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg';
const field = 'rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1 text-sm text-fg';
const secondary =
  'inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-sm text-fg-soft transition-colors hover:border-line-strong hover:text-fg disabled:opacity-40';

function defaultWatch(model: ScenarioModel): Factor | undefined {
  return (
    model.factors.find((f) => f.pinnedToChart && f.desirability === 1) ??
    model.factors.find((f) => f.role === 'dynamic') ??
    model.factors[0]
  );
}


export type Simulation = ReturnType<typeof useSimulation>;

/** The run of the current model at the current time, shared by the canvas and the panel under it. */
export function useSimulation() {
  const model = useStudio((s) => s.model);
  const run = useRun();
  const noLimits = usePreferences((s) => s.noLimits);
  const key = behaviourKey(model);
  const modelRef = useRef(model);
  modelRef.current = model;

  const { result, loops, archetypes } = useMemo(() => {
    const m = modelRef.current;
    const engine = engineFor(m);
    const found = engine.loops(m);
    return { result: engine.run(m, { nudges: run.nudges, loops: found, noLimits }), loops: found, archetypes: engine.archetypes(m, found) };
  }, [key, run.nudges, noLimits]);
  const segments = useMemo(() => dominanceSegments(result), [result]);

  // A model that behaves differently makes the old run meaningless. A new pace keeps the run's pushes (B-090):
  // slowing time is how a participant reads the push they just gave.
  const resetKey = behaviourKey({ ...model, meta: { ...model.meta, paceHorizon: undefined } });
  useEffect(() => useRun.getState().reset(), [resetKey]);

  const horizon = model.meta.horizon;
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

  const dt = result.times[1] - result.times[0] || 0.1;
  const stepIndex = Math.min(result.times.length - 1, Math.round(run.time / dt));
  const live = run.open && run.time > 0;
  const values = live ? Object.fromEntries(model.factors.flatMap((f) => (result.values[f.id] ? [[f.id, result.values[f.id][stepIndex]]] : []))) : undefined;
  const signals = live ? Object.fromEntries(model.links.map((l) => [l.id, result.linkSignals[l.id]?.[stepIndex] ?? 0])) : undefined;
  const watch = model.factors.find((f) => f.id === run.prediction?.factorId) ?? defaultWatch(model);
  const watchSeries = watch ? result.values[watch.id] : undefined;
  // Shapes are read on the 0..1 share of the variable's scale (values are in its own units); the chart draws the ghost on that share too.
  const scale = watch ? scaleOf(watch) : 1;
  const ghost = run.prediction && watchSeries ? shapeCurve(run.prediction.shape, watchSeries[0] / scale) : undefined;
  const actual = watchSeries ? classifyShape(watchSeries.map((v) => v / scale)) : 'flat';
  const done = run.time >= horizon - 1e-6;
  const flat = useMemo(() => isFlatRun(modelRef.current, result), [result]);
  // Loops that rest while the rest of the run moves (B-108); none in a flat run.
  const resting = useMemo(() => (flat ? [] : restingLoops(modelRef.current, result, loops)), [result, flat, loops]);
  // A variable carried to the edge of its scale early in the run (B-090): with no limits shown there is no edge.
  const earlyHit = useMemo(() => (noLimits || flat ? null : earlyLimitHit(modelRef.current, result)), [result, flat, noLimits]);

  // The textbook curve of a recognised archetype: the one of the selected loop, else the first one found.
  const selection = useStudio((s) => s.selection);
  const archetype = archetypes.find((a) => selection?.kind === 'loop' && Object.values(a.roles).includes(selection.id)) ?? archetypes[0];
  const expected = useMemo(() => {
    if (!archetype) return undefined;
    const first = Math.min(...run.nudges.map((n) => n.time));
    const from = Number.isFinite(first) ? Math.round(first / dt) : 0;
    return expectedFor(modelRef.current, loops, archetype, result, flat, from);
  }, [archetype, loops, result, flat, run.nudges, dt]);

  const toggle = () => {
    const st = useRun.getState();
    if (!st.open) st.setOpen(true);
    if (st.time >= horizon - 1e-6) st.setTime(0);
    st.setPlaying(!st.playing);
  };

  // The loop that drives the behaviour at the end of the run, for the comparison card.
  const finalLoop = segments.at(-1)?.key ?? undefined;

  return { model, run, result, loops, resting, segments, finalLoop, stepIndex, values, signals, watch, ghost, actual, done, flat, toggle, expected, earlyHit };
}

/** Space plays and pauses while the simulation panel is open. */
export function spaceToPlay(e: KeyboardEvent, toggle: () => void) {
  if (isTyping(e) || e.key !== ' ' || !useRun.getState().open) return;
  // Space presses a focused Push button, as on any button (B-104).
  if ((e.target as HTMLElement | null)?.closest?.('[data-push]')) return;
  e.preventDefault();
  toggle();
}

export function useSimulationKeys(sim: Simulation) {
  const toggle = useRef(sim.toggle);
  toggle.current = sim.toggle;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => spaceToPlay(e, () => toggle.current());
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** The closed state: one button on the canvas that opens the panel and starts the run. */
export function SimulateButton({ sim }: { sim: Simulation }) {
  const { t } = useT();
  return (
    // The strip spans the canvas only to centre the button; the rest of it lets taps through to the zoom buttons.
    // On a phone the centre lies over the zoom buttons, so it keeps to the right.
    <div data-ui data-run-button className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3 max-sm:justify-end" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" className={`${primary} pointer-events-auto shadow-[var(--shadow-md)]`} onClick={sim.toggle} disabled={sim.model.factors.length === 0}>
        <Play className="size-3.5" aria-hidden />
        {t('sim.open')}
      </button>
    </div>
  );
}

/** Under the canvas: play controls, pulses for the selected variable, and the behaviour-over-time chart. */
export function SimulationPanel({ sim }: { sim: Simulation }) {
  const { t } = useT();
  const { chartRange, setChartRange, noLimits, setNoLimits, expectedCurve, setExpectedCurve } = usePreferences();
  const selection = useStudio((s) => s.selection);
  const select = useStudio((s) => s.select);
  const { model, run, done } = sim;
  const unit = unitKey(model.meta.timeUnit);
  const bands = sim.loops.length
    ? sim.segments.map((seg) => {
        // Tied loops share a polarity, so the first one sets the colour.
        const tied = seg.keys.map((k) => sim.loops.find((l) => l.key === k)).filter((l) => l !== undefined);
        const loop = tied[0];
        const name = loop ? tied.map((l) => (l.label ? `${l.code} ${l.label}` : l.code)).join(' + ') : t('loops.dominance.none');
        return {
          key: seg.key,
          from: seg.from,
          to: seg.to,
          color: loop ? `var(--loop-${loop.type === 'R' ? 'reinforcing' : 'balancing'})` : undefined,
          label: loop ? tied.map((l) => l.code).join('+') : undefined,
          title: `${name}: ${t('loops.dominance.period', { unit, from: Math.round(seg.from), to: Math.round(seg.to) })}`,
        };
      })
    : undefined;
  const selected = selection?.kind === 'factor' ? model.factors.find((f) => f.id === selection.id) : undefined;
  const [fullScreen, setFullScreen] = useState(false);
  const enlargeButton = useRef<HTMLButtonElement>(null);
  const shrink = () => {
    setFullScreen(false);
    requestAnimationFrame(() => enlargeButton.current?.focus({ preventScroll: true }));
  };
  const patchModel = useStudio((s) => s.patchModel);
  const random = useMemo(() => usesRandom(model), [model.factors]);
  const [testing, setTesting] = useState(false);
  const testButton = useRef<HTMLButtonElement>(null);
  const closeTest = () => {
    setTesting(false);
    testButton.current?.focus();
  };
  const marks = run.nudges.flatMap((n) => {
    const f = model.factors.find((x) => x.id === n.factorId);
    if (!f) return [];
    const change = `${n.delta > 0 ? '+' : ''}${Number(n.delta.toPrecision(4))}${f.unit ? ` ${f.unit}` : ''}`;
    return [{ time: n.time, title: t('run.test.mark', { name: f.label, change, unit, t: Number(n.time.toFixed(1)) }) }];
  });
  const expected = expectedCurve ? sim.expected : undefined;
  // The push points at a resting loop's first variable (B-108). It keeps that variable once the push sets the loop
  // going, so the list does not jump under the hand that just used it.
  const restingLoop = sim.resting[0];
  const restingPick = restingLoop && (model.factors.find((f) => f.role === 'dynamic' && restingLoop.factorIds.includes(f.id)) ?? model.factors.find((f) => restingLoop.factorIds.includes(f.id)));
  const [pushPick, setPushPick] = useState<string>();
  useEffect(() => {
    if (restingPick) setPushPick(restingPick.id);
  }, [restingPick?.id]);
  const chart = {
    marks,
    expected: expected && { factorId: expected.factorId, curve: expected.curve, title: t('run.expected.toggle') },
    model,
    result: sim.result,
    stepIndex: sim.stepIndex,
    watchId: sim.watch?.id,
    ghost: sim.ghost,
    range: chartRange,
    limits: !noLimits,
    bands,
    bandsLabel: t('loops.dominance.title'),
    onBand: (key: string) => select({ kind: 'loop', id: key }),
    onScrub: (time: number) => (run.setPlaying(false), run.setTime(time)),
    selectedId: selected?.id,
    onSelectLine: (id: string) => select({ kind: 'factor', id }),
  };

  return (
    <section data-ui className="shrink-0 border-t border-line bg-card px-4 pb-2 pt-3">
      {/* B-131: the controls wrap on the left; Start and the header icons keep the top right. */}
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <button
            type="button"
            className="flex size-7 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg"
            onClick={() => {
              run.reset();
              run.setOpen(false);
            }}
            title={t('sim.close')}
            aria-label={t('sim.close')}
          >
            <ChevronDown className="size-4" aria-hidden />
          </button>
          <h2 className="m-0 text-sm font-semibold">{t('run.chart.title')}</h2>
          <Segmented label={t('run.chart.range')}>
            {(['auto', 'fit', 'full'] as const).map((value) => (
              <SegmentedOption
                key={value}
                pressed={chartRange === value}
                title={t(`run.chart.${value}Hint`)}
                onClick={() => setChartRange(value)}
              >
                {t(`run.chart.${value}`)}
              </SegmentedOption>
            ))}
          </Segmented>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-fg-soft" title={t('run.chart.noLimitsHint')}>
            <input type="checkbox" className="accent-[var(--color-brand)]" checked={noLimits} onChange={(e) => setNoLimits(e.target.checked)} />
            {t('run.chart.noLimits')}
          </label>
          {sim.expected && (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-fg-soft" title={t('run.expected.hint')}>
              <input
                type="checkbox"
                data-expected-toggle
                className="accent-[var(--color-brand)]"
                checked={expectedCurve}
                onChange={(e) => setExpectedCurve(e.target.checked)}
              />
              {t('run.expected.toggle')}
            </label>
          )}
          <span className="mr-auto" />
          {selected ? (
            <span className="flex items-center gap-1.5">
              <span className="max-w-36 truncate text-xs font-semibold">{selected.label}</span>
              <button type="button" className={secondary} disabled={done} onClick={() => run.nudge(selected.id, -NUDGE * scaleOf(selected))} title={t('run.nudge.title')}>
                <Minus className="size-3.5" aria-hidden />
                {t('run.nudge.less')}
              </button>
              <button type="button" className={secondary} disabled={done} onClick={() => run.nudge(selected.id, NUDGE * scaleOf(selected))} title={t('run.nudge.title')}>
                <Plus className="size-3.5" aria-hidden />
                {t('run.nudge.more')}
              </button>
            </span>
          ) : (
            <span className="hidden text-xs text-fg-faint xl:inline">{t('run.nudge.hint')}</span>
          )}
          <PushControl sim={sim} preselectId={pushPick} />
          <button
            ref={testButton}
            type="button"
            className={secondary}
            aria-expanded={testing}
            aria-controls="disturbance-test"
            onClick={() => (testing ? setTesting(false) : (run.setPlaying(false), setTesting(true)))}
            title={t('run.test.hint')}
          >
            <Zap className="size-3.5" aria-hidden />
            {t('run.test.open')}
          </button>
          {!run.prediction && run.time === 0 && !run.predicting && (
            <button type="button" className={secondary} onClick={() => run.setPredicting(true)} title={t('run.predict.optional')}>
              <Lightbulb className="size-3.5" aria-hidden />
              {t('run.predict.title')}
            </button>
          )}
          <span data-time-reading className="text-xs tabular text-fg-soft">
            {timeReading(t, model.meta, run.time)}
          </span>
          <button type="button" className={secondary} onClick={() => run.setSpeed(run.speed === 1 ? 2 : 1)} title={t('run.speed')}>
            <span className="tabular">{run.speed}×</span>
          </button>
          {random && (
            <button
              type="button"
              className={secondary}
              onClick={() => patchModel({ meta: { ...model.meta, seed: newSeed() } })}
              title={t('run.newDrawHint')}
            >
              <Dices className="size-3.5" aria-hidden />
              {t('run.newDraw')}
            </button>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            className={primary}
            onClick={() => {
              run.setPredicting(false);
              sim.toggle();
            }}
          >
            {run.playing ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
            {run.playing ? t('run.pause') : t('run.play')}
          </button>
          {/* B-131: icon-only, like the top-right icons of the other panels. */}
          <span className="flex items-center">
            <button
              ref={enlargeButton}
              type="button"
              data-enlarge
              className={headerIcon}
              onClick={() => setFullScreen(true)}
              title={t('run.chart.fullscreen')}
              aria-label={t('run.chart.fullscreen')}
            >
              <Maximize2 className="size-4" aria-hidden />
            </button>
            <button type="button" data-reset className={headerIcon} onClick={run.reset} title={t('run.reset')} aria-label={t('run.reset')}>
              <RotateCcw className="size-4" aria-hidden />
            </button>
          </span>
        </div>
      </div>
      {sim.flat && !testing && <FlatHint />}
      {restingLoop && !testing && <RestingHint loop={restingLoop} onShow={() => select({ kind: 'loop', id: restingLoop.key })} />}
      {testing && (
        <DisturbanceForm
          model={model}
          initialId={selected?.id ?? sim.watch?.id ?? model.factors[0]?.id}
          onClose={closeTest}
          onRun={(factorId, delta, at) => {
            run.disturb(factorId, delta, at);
            setTesting(false);
          }}
        />
      )}
      <div className="relative">
        <Timeline {...chart} />
      </div>
      <PaceNote sim={sim} onNoLimits={() => setNoLimits(true)} />
      {expected && <ExpectedNote sim={sim} />}
      {fullScreen && (
        <ChartDialog
          title={t('run.chart.title')}
          onClose={shrink}
          back={{ label: t('run.chart.shrink'), title: t('run.chart.shrinkHint') }}
          status={
            <span data-time-reading className="text-sm tabular text-fg-soft">
              {timeReading(t, model.meta, run.time)}
            </span>
          }
        >
          <div className="relative size-full">
            <Timeline {...chart} fill timeLabel={timeAxisLabel(t, model.meta)} />
          </div>
        </ChartDialog>
      )}
    </section>
  );
}

/**
 * Under the chart (B-090): when a variable reaches the edge of its scale early, one sentence that says so and offers
 * to slow time down so the loop shows its curve, or to show the run without limits; once slowed, how much, with the
 * way back. Appears when the run reaches that moment.
 */
function PaceNote({ sim, onNoLimits }: { sim: Simulation; onNoLimits: () => void }) {
  const { t, fmt } = useT();
  const patchModel = useStudio((s) => s.patchModel);
  const { model, run, earlyHit } = sim;
  const slowdown = slowdownOf(model.meta);
  const unit = unitKey(model.meta.timeUnit);
  const slowed = slowdown !== 1;
  const show = earlyHit && run.open && (run.time >= earlyHit.time || sim.done);
  if (!show && !slowed) return null;
  const setSlowdown = (n: number) => patchModel({ meta: withSlowdown(model, n).meta });
  const normal = (
    <button type="button" data-pace-normal className={`${secondary} whitespace-nowrap`} onClick={() => setSlowdown(1)}>
      {t('run.pace.normal')}
    </button>
  );
  const name = earlyHit ? (model.factors.find((f) => f.id === earlyHit.factorId)?.label ?? '') : '';
  return (
    <div data-pace-note className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-fg-soft">
      {show && (
        <>
          <p className="m-0 min-w-0">
            <strong data-limit-hit={earlyHit.factorId} className="font-semibold text-fg">
              {t('run.limit.hit', { name, side: earlyHit.side, unit, t: Math.max(1, Math.round(earlyHit.time)) })}
            </strong>{' '}
            {t('run.limit.why')}
          </p>
          <span className="flex flex-wrap gap-2">
            <button
              type="button"
              data-pace-slow
              className={`${secondary} whitespace-nowrap`}
              title={t('run.limit.slowHint')}
              disabled={slowdown >= MAX_SLOWDOWN}
              onClick={() => setSlowdown(slowdownToFit(model, run.nudges))}
            >
              {t('run.limit.slow')}
            </button>
            <button type="button" data-pace-nolimits className={`${secondary} whitespace-nowrap`} onClick={onNoLimits}>
              {t('run.limit.noLimits')}
            </button>
            {slowed && normal}
          </span>
        </>
      )}
      {slowed && !show && (
        <>
          <p className="m-0 min-w-0" data-pace-slowed={slowdown}>
            {t('run.pace.slowed', { n: fmt.number(Math.round(slowdown * 10) / 10) })}
          </p>
          {normal}
        </>
      )}
    </div>
  );
}

/**
 * Under the chart, with the expected curve: what the archetype's shape means and, once the run is over and it went
 * another way, which loop or delay makes the difference (from loop dominance).
 */
function ExpectedNote({ sim }: { sim: Simulation }) {
  const { t } = useT();
  const e = sim.expected!;
  const name = sim.model.factors.find((f) => f.id === e.factorId)?.label ?? '';
  const loopName = (key?: string) => {
    const l = sim.loops.find((x) => x.key === key);
    return l ? (l.label ? `${l.code} (${l.label})` : l.code) : 'none';
  };
  const unit = unitKey(sim.model.meta.timeUnit);
  const why = e.why;
  const turn =
    why && why.kind !== 'flat'
      ? t(`run.expected.turn.${e.archetype.type}` as MessageKey, {
          loop: loopName(why.turn),
          role: e.archetype.roles.side === why.turn ? 'side' : 'other',
        })
      : '';
  const reason = !why
    ? ''
    : why.kind === 'flat'
      ? t('run.expected.why.flat')
      : why.kind === 'never'
        ? t('run.expected.why.never', { turn, dominant: loopName(why.dominant), delayed: why.delayed ? 'yes' : 'no' })
        : why.kind === 'late'
          ? t('run.expected.why.late', { turn, unit, t: Math.round(why.at), dominant: loopName(why.dominant) })
          : why.kind === 'weak'
            ? t('run.expected.why.weak', { turn, unit, t: Math.round(why.at), delayed: why.delayed ? 'yes' : 'no' })
            : t(`run.expected.why.${why.kind}`, { turn, unit, t: Math.round(why.at) });
  const verdict = e.verdict === 'match' ? t('run.expected.match') : t(`run.expected.${e.verdict}`, { actual: t(shapeKey(e.actual)).toLowerCase() });
  return (
    <p data-expected-note className="m-0 mt-1 flex items-start gap-2 text-xs text-fg-soft">
      <svg width={22} height={10} aria-hidden className="mt-1 shrink-0">
        <line x1={2} x2={20} y1={5} y2={5} stroke="var(--color-ink-soft)" strokeWidth={2.5} strokeLinecap="round" strokeDasharray="0.1 5" />
      </svg>
      <span>
        <strong className="font-semibold text-fg">
          {t('run.expected.lead', { archetype: t(`archetype.${e.archetype.type}.name` as MessageKey), name })}
        </strong>{' '}
        {t(`run.expected.${e.archetype.type}` as MessageKey)}
        {sim.done && (
          <>
            {' '}
            <span data-expected-verdict={e.verdict}>{why?.kind === 'flat' ? '' : verdict}</span>
            {e.verdict !== 'match' && reason && <> {reason}</>}
          </>
        )}
      </span>
    </p>
  );
}

/**
 * The push (B-092, B-104): one variable up or down by STEP_POINTS, now, in one click. It lives in the run controls
 * and is always there; when nothing moves it lights up. It offers a variable in a loop; `preselectId` lets the panel
 * point it at another one (B-108), and the list changes it.
 */
export function PushControl({ sim, preselectId }: { sim: Simulation; preselectId?: string }) {
  const { t } = useT();
  const { model, run } = sim;
  const [chosenId, setChosenId] = useState<string>();
  useEffect(() => setChosenId(undefined), [preselectId]);
  const target =
    model.factors.find((f) => f.id === chosenId) ?? model.factors.find((f) => f.id === preselectId) ?? pushTarget(model, sim.loops);
  if (!target) return null;
  const push = (sign: 1 | -1) => run.push(target.id, sign * pushSize(target), model.meta.horizon);
  const icon = 'inline-flex size-7 items-center justify-center rounded-full border border-line bg-card text-fg-soft transition-colors hover:border-line-strong hover:text-fg';
  return (
    <div
      data-push
      data-flat={sim.flat || undefined}
      data-resting={(!sim.flat && sim.resting.length > 0) || undefined}
      role="group"
      aria-label={t('run.push.title')}
      className={`flex items-center gap-1 rounded-full py-0.5 pl-2.5 pr-0.5 transition-colors ${
        sim.flat ? 'bg-brand/10 ring-2 ring-brand' : sim.resting.length ? 'ring-2 ring-brand/60' : 'ring-1 ring-line'
      }`}
    >
      <span className="text-xs font-semibold text-fg">{t('run.push.short')}</span>
      {model.factors.length > 1 ? (
        <select
          data-push-variable
          aria-label={t('run.push.variable')}
          value={target.id}
          onChange={(e) => setChosenId(e.currentTarget.value)}
          className={`${field} max-w-36 py-0.5`}
        >
          {model.factors.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      ) : (
        <span className="max-w-36 truncate text-xs">{target.label}</span>
      )}
      <button
        type="button"
        data-push-up
        className={icon}
        onClick={() => push(1)}
        title={t('run.push.upHint', { name: target.label, n: STEP_POINTS })}
        aria-label={t('run.push.upHint', { name: target.label, n: STEP_POINTS })}
      >
        <ArrowUp className="size-3.5" aria-hidden />
      </button>
      <button
        type="button"
        data-push-down
        className={icon}
        onClick={() => push(-1)}
        title={t('run.push.downHint', { name: target.label, n: STEP_POINTS })}
        aria-label={t('run.push.downHint', { name: target.label, n: STEP_POINTS })}
      >
        <ArrowDown className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

/** One line under the run controls while nothing moves, pointing at the push. Closed once, it stays closed for the model. */
function FlatHint() {
  const { t } = useT();
  const modelId = useStudio((s) => s.docId);
  const [closed, setClosed] = useState(() => flatHintClosed(modelId));
  useEffect(() => setClosed(flatHintClosed(modelId)), [modelId]);
  if (closed) return null;
  return (
    <div data-flat-hint role="status" className="mt-1.5 flex min-w-0 items-center gap-2 text-xs text-fg-soft">
      <Scale className="size-3.5 shrink-0 text-brand" aria-hidden />
      <span className="min-w-0 truncate" title={t('run.flat.hint')}>
        {t('run.flat.hint')}
      </span>
      <button
        type="button"
        data-flat-hint-close
        className="flex size-6 shrink-0 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg"
        onClick={() => {
          closeFlatHint(modelId);
          setClosed(true);
          // The button goes away with the line; focus moves on to what the line pointed at.
          document.querySelector<HTMLElement>('[data-push-variable], [data-push-up]')?.focus();
        }}
        title={t('run.flat.close')}
        aria-label={t('run.flat.close')}
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

/**
 * One line under the run controls while a loop rests in a run that moves (B-108). Neutral on purpose: a balancing loop
 * at rest may simply sit at its goal. The loop's code shows it on the map; closed, the line stays away for that loop.
 */
function RestingHint({ loop, onShow }: { loop: DetectedLoop; onShow: () => void }) {
  const { t } = useT();
  const [closedKey, setClosedKey] = useState<string>();
  if (closedKey === loop.key) return null;
  const name = loop.label ? `${loop.code} (${loop.label})` : loop.code;
  return (
    <div data-resting-hint={loop.key} role="status" className="mt-1.5 flex min-w-0 items-center gap-2 text-xs text-fg-soft">
      <button
        type="button"
        data-resting-show
        className="shrink-0 rounded-full border border-dashed px-1.5 text-[11px] font-bold leading-4"
        style={{ borderColor: `var(--loop-${loop.type === 'R' ? 'reinforcing' : 'balancing'})`, color: `var(--loop-${loop.type === 'R' ? 'reinforcing' : 'balancing'})` }}
        onClick={onShow}
        title={t('run.resting.show', { loop: loop.code })}
        aria-label={t('run.resting.show', { loop: loop.code })}
      >
        {loop.code}
      </button>
      <span className="min-w-0 truncate" title={t('run.resting.hint', { loop: name })}>
        {t('run.resting.hint', { loop: name })}
      </span>
      <button
        type="button"
        data-resting-close
        className="flex size-6 shrink-0 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg"
        onClick={() => {
          setClosedKey(loop.key);
          document.querySelector<HTMLElement>('[data-push-variable], [data-push-up]')?.focus();
        }}
        title={t('run.resting.close')}
        aria-label={t('run.resting.close')}
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

/** The disturbance test: pick a variable and give it a step. Only the run changes, never the model. */
function DisturbanceForm({
  model,
  initialId,
  onClose,
  onRun,
}: {
  model: ScenarioModel;
  initialId?: string;
  onClose: () => void;
  onRun: (factorId: string, delta: number, at: number) => void;
}) {
  const { t } = useT();
  const [factorId, setFactorId] = useState(initialId ?? '');
  const f = model.factors.find((x) => x.id === factorId) ?? model.factors[0];
  // Ten points of the variable's own scale: 10 on an index.
  const [change, setChange] = useState(String(f ? Number(((STEP_POINTS / 100) * scaleOf(f)).toPrecision(4)) : STEP_POINTS));
  const [at, setAt] = useState(String(Math.min(STEP_TIME, model.meta.horizon)));
  const first = useRef<HTMLSelectElement>(null);
  useEffect(() => first.current?.focus(), []);
  const delta = Number(change.replace(',', '.'));
  const time = Number(at.replace(',', '.'));
  const valid = !!f && Number.isFinite(delta) && delta !== 0 && Number.isFinite(time) && time >= 0 && time <= model.meta.horizon;
  return (
    <form
      id="disturbance-test"
      data-disturbance
      aria-label={t('run.test.open')}
      className="mt-2 flex flex-wrap items-end gap-2 rounded-[var(--radius-md)] border border-line bg-canvas-alt px-3 py-2"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onRun(f.id, delta, time);
      }}
    >
      <p className="m-0 w-full text-xs text-fg-soft">{t('run.test.hint')}</p>
      <label className="flex min-w-0 flex-col gap-1">
        <span className="text-xs font-semibold text-fg-soft">{t('run.test.variable')}</span>
        <select
          ref={first}
          value={f?.id ?? ''}
          onChange={(e) => {
            const next = model.factors.find((x) => x.id === e.currentTarget.value);
            setFactorId(e.currentTarget.value);
            if (next) setChange(String(Number(((STEP_POINTS / 100) * scaleOf(next)).toPrecision(4))));
          }}
          className={`${field} max-w-56`}
        >
          {model.factors.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-fg-soft">
          {t('run.test.change')}
          {f?.unit ? ` (${f.unit})` : ''}
        </span>
        <input type="number" inputMode="decimal" step="any" value={change} onChange={(e) => setChange(e.currentTarget.value)} className={`${field} w-24 tabular`} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-fg-soft">{t('run.test.at', { unit: unitKey(model.meta.timeUnit) })}</span>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          min={0}
          max={model.meta.horizon}
          value={at}
          onChange={(e) => setAt(e.currentTarget.value)}
          className={`${field} w-20 tabular`}
        />
      </label>
      <button type="submit" className={primary} disabled={!valid}>
        <Play className="size-3.5" aria-hidden />
        {t('run.test.go')}
      </button>
      <button type="button" className="flex size-8 items-center justify-center rounded-md text-fg-faint hover:bg-canvas hover:text-fg" onClick={onClose} title={t('run.test.close')} aria-label={t('run.test.close')}>
        <X className="size-4" aria-hidden />
      </button>
    </form>
  );
}

/** Cards over the canvas: the optional prediction before a run, the comparison after it. */
export function SimulationCards({ sim }: { sim: Simulation }) {
  const select = useStudio((s) => s.select);
  const { run, watch, model, finalLoop } = sim;
  if (!run.open) return null;
  if (run.predicting && watch) return <PredictCard model={model} initialWatch={watch.id} onClose={() => run.setPredicting(false)} />;
  if (sim.done && run.prediction)
    return (
      <CompareCard
        predicted={run.prediction.shape}
        actual={sim.actual}
        onLoops={finalLoop ? () => select({ kind: 'loop', id: finalLoop }) : undefined}
        onAgain={run.reset}
      />
    );
  return null;
}

function ShapeIcon({ shape }: { shape: Shape }) {
  const curve = shapeCurve(shape, 0.5, 24);
  const ys = curve.map(([, v]) => v);
  const lo = Math.min(...ys);
  const span = Math.max(...ys) - lo;
  // Each sketch fills its box, so the curvature (straight, speeding up, levelling off) is visible.
  const pts = curve.map(([u, v]) => `${2 + u * 28},${span > 0.01 ? 2 + (1 - (v - lo) / span) * 16 : 10}`).join(' ');
  return (
    <svg width={32} height={20} viewBox="0 0 32 20" aria-hidden className="shrink-0">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const shapeKey = (s: Shape) => `shape.${s}` as MessageKey;
const card =
  'absolute right-3 top-14 z-10 flex w-[20rem] max-w-[calc(100%-1.5rem)] flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-card p-4 shadow-[var(--shadow-menu)]';

/** Desirable friction, by choice: say what you expect before you see it. */
function PredictCard({ model, initialWatch, onClose }: { model: ScenarioModel; initialWatch: string; onClose: () => void }) {
  const { t } = useT();
  const predict = useRun((s) => s.predict);
  const [factorId, setFactorId] = useState(initialWatch);
  const [shape, setShape] = useState<Shape | null>(null);
  const watchable = model.factors.filter((f) => f.role === 'dynamic');

  return (
    <div data-ui className={card} onPointerDown={(e) => e.stopPropagation()}>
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
      <fieldset className="m-0 grid grid-cols-2 gap-1 border-0 p-0">
        <legend className="mb-1.5 p-0 text-xs font-semibold text-fg-soft">
          {t('run.predict.question', { h: model.meta.horizon, unit: unitKey(model.meta.timeUnit) })}
        </legend>
        {SHAPES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={shape === s}
            data-shape={s}
            onClick={() => setShape(s)}
            className={[
              'flex items-center gap-2 rounded-[var(--radius-md)] border px-2 py-1.5 text-left text-xs leading-tight transition-colors',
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
        <button
          type="button"
          className={primary}
          disabled={!shape}
          onClick={() => {
            if (!shape) return;
            predict({ factorId, shape });
            onClose();
          }}
        >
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
  onLoops?: () => void;
  onAgain: () => void;
}) {
  const { t } = useT();
  const verdict = shapeVerdict(predicted, actual);
  const match = verdict === 'match';
  return (
    <div data-ui className={card} onPointerDown={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2">
        {match ? (
          <CircleCheck className="size-4 text-[var(--rating-good)]" aria-hidden />
        ) : (
          <Lightbulb className="size-4 text-[var(--series-2)]" aria-hidden />
        )}
        <h2 className="m-0 font-serif text-lg font-semibold tracking-tight">
          {match ? t('run.compare.match') : verdict === 'direction' ? t('run.compare.direction') : t('run.compare.miss')}
        </h2>
      </div>
      <p className="m-0 text-sm text-fg-soft">{t('run.compare.line', { p: t(shapeKey(predicted)), a: t(shapeKey(actual)) })}</p>
      {verdict === 'direction' && <p className="m-0 text-sm text-fg-soft">{t('run.compare.direction.hint')}</p>}
      <p className="m-0 text-sm font-semibold">{t('run.compare.question')}</p>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={secondary} onClick={onAgain}>
          <RotateCcw className="size-3.5" aria-hidden />
          {t('run.reset')}
        </button>
        {onLoops && (
          <button type="button" className={primary} onClick={onLoops}>
            {t('run.compare.toLoops')}
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
