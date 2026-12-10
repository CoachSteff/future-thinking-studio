import { dominanceSegments } from '../engine/dominance';
import { engineFor } from '../engine/engine';
import { scaleOf } from '../engine/quantity';
import { type DetectedLoop, type Factor, QUADRANTS, type Quadrant, type ScenarioModel, type SimulationResult } from '../engine/types';
import type { TunnelResult } from '../engine/windtunnel';
import type { Formatter, MessageKey, Translate } from '../i18n';
import { shownSignposts } from '../components/Signposts';
import { unitKey } from './timeReading';

/**
 * The Presentation's story, in one order (B-129): driving forces, the map (built up by the walkthrough when there
 * is one), one slide per feedback loop, behaviour over time per strategy, the four futures and their signposts,
 * the wind tunnel, and a conclusion. The slideshow, its Steps panel and the PDF all take their slides from here,
 * so the three can never tell the story differently. A part the model has nothing for is left out, not shown
 * empty. Every word comes from the model or from the interface catalogue; nothing is made up.
 */

export type SlideKind = 'forces' | 'build' | 'map' | 'loop' | 'run' | 'futures' | 'signposts' | 'tunnel' | 'conclusion';

export interface Slide {
  kind: SlideKind;
  title: string;
  note: string;
  /** build, map, loop: the variables shown. */
  factorIds?: string[];
  /** loop: the loop drawn highlighted. */
  loopKey?: string;
  /** run: which of `PresentationData.runs` the chart shows. */
  run?: number;
  /** signposts: the scenarios that have any, in matrix order. */
  quadrants?: Quadrant[];
  /** conclusion: its findings, one line each. */
  points?: string[];
}

/** One strategy's run over the whole horizon (a model without strategies has one, its base run). */
export interface StrategyRun {
  strategyId: string | null;
  name: string;
  result: SimulationResult;
}

export interface PresentationData {
  loops: DetectedLoop[];
  runs: StrategyRun[];
  tunnel: TunnelResult | null;
}

/** The runs the slides are built from: every strategy over the whole horizon, without pushes, plus the wind tunnel. */
export function presentationData(model: ScenarioModel): PresentationData {
  const engine = engineFor(model);
  const loops = engine.loops(model);
  if (model.factors.length === 0) return { loops, runs: [], tunnel: null };
  const runs: StrategyRun[] =
    model.scenarios.length > 0
      ? model.scenarios.map((s) => ({ strategyId: s.id, name: s.name, result: engine.run(model, { overrides: s.overrides, loops }) }))
      : [{ strategyId: null, name: '', result: engine.run(model, { loops }) }];
  return { loops, runs, tunnel: engine.windtunnel(model) };
}

/** The variables a run's chart draws: those pinned to the chart, else the first dynamic one. */
export function chartFactors(model: ScenarioModel): Factor[] {
  const pinned = model.factors.filter((f) => f.pinnedToChart);
  if (pinned.length > 0) return pinned;
  const first = model.factors.find((f) => f.role === 'dynamic') ?? model.factors[0];
  return first ? [first] : [];
}

export const loopTitle = (loop: DetectedLoop, t: Translate) =>
  `${loop.code} ${loop.label || t(`loops.type.${loop.type}` as MessageKey)}`;

/** How long each loop dominates a run, in time units. */
function dominanceTime(result: SimulationResult): Map<string, number> {
  const time = new Map<string, number>();
  for (const seg of dominanceSegments(result)) for (const key of seg.keys) time.set(key, (time.get(key) ?? 0) + seg.to - seg.from);
  return time;
}

const list = (items: string[]) => items.join(', ');

export function presentationSlides(model: ScenarioModel, data: PresentationData, t: Translate, fmt: Formatter): Slide[] {
  if (model.factors.length === 0) return [];
  const slides: Slide[] = [];
  const name = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
  const allIds = model.factors.map((f) => f.id);
  const unit = unitKey(model.meta.timeUnit);
  const num = (v: number) => fmt.number(v, { maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0 });

  // 1. Driving forces, on their radar.
  const forces = model.forces ?? [];
  if (forces.length > 0) {
    const top = forces.filter((f) => f.name.trim()).sort((a, b) => b.impact - a.impact);
    const best = top.length > 0 ? top.filter((f) => f.impact === top[0].impact).map((f) => f.name.trim()) : [];
    slides.push({
      kind: 'forces',
      title: t('present.forces'),
      note: t('present.forces.note', {
        n: forces.length,
        u: forces.filter((f) => f.kind === 'uncertainty').length,
        p: forces.filter((f) => f.kind === 'predetermined').length,
        top: best.length > 0 ? list(best.slice(0, 3)) : 'none',
      }),
    });
  }

  // 2. The map: the walkthrough's build-up when there is one, then the whole diagram.
  for (const w of model.walkthrough) slides.push({ kind: 'build', title: w.title, note: w.note, factorIds: w.visibleFactorIds });
  slides.push({ kind: 'map', title: t('present.complete'), note: t('present.complete.note', { n: data.loops.length }), factorIds: allIds });

  // 3. One slide per feedback loop: its type, its chain of variables, and when it drives the base run.
  const base = data.runs[0]?.result;
  const segments = base ? dominanceSegments(base) : [];
  for (const loop of data.loops) {
    const chain = [...loop.factorIds, loop.factorIds[0]].map(name).join(' → ');
    const periods = segments
      .filter((s) => s.keys.includes(loop.key))
      .map((s) => t('loops.dominance.period', { unit, from: Math.round(s.from), to: Math.round(s.to) }));
    const parts = [
      t('present.loop.chain', { type: t(`loops.type.${loop.type}` as MessageKey), chain }),
      t(`loops.type.${loop.type}.explain` as MessageKey),
      ...(loop.hasDelay ? [t('loops.delay.explain')] : []),
      periods.length > 0 ? t('present.loop.dominant', { periods: list(periods) }) : t('loops.dominance.never'),
    ];
    slides.push({ kind: 'loop', title: loopTitle(loop, t), note: parts.join(' '), factorIds: allIds, loopKey: loop.key });
  }

  // 4. Behaviour over time, one chart per strategy when there are several.
  const charted = chartFactors(model);
  data.runs.forEach((run, i) => {
    const strategy = model.scenarios.find((s) => s.id === run.strategyId);
    const changes = charted.flatMap((f) => {
      const v = run.result.values[f.id];
      if (!v?.length) return [];
      const u = f.unit ? ` ${f.unit}` : '';
      return [t('present.run.change', { name: f.label, from: `${num(v[0])}${u}`, to: `${num(v.at(-1)!)}${u}` })];
    });
    const note = [
      strategy?.description?.trim() ?? '',
      changes.length > 0 ? t('present.run.changes', { changes: list(changes), unit, h: model.meta.horizon }) : '',
    ].filter(Boolean);
    slides.push({
      kind: 'run',
      title: data.runs.length > 1 ? t('present.run.strategy', { name: run.name }) : t('present.run'),
      note: note.join(' '),
      run: i,
    });
  });

  // 5. The four futures, then their signposts.
  const m = model.scenarioMatrix;
  if (m) {
    slides.push({
      kind: 'futures',
      title: t('present.futures'),
      note: t('present.futures.note', {
        x: name(m.x.factorId),
        xLow: m.x.lowLabel,
        xHigh: m.x.highLabel,
        y: name(m.y.factorId),
        yLow: m.y.lowLabel,
        yHigh: m.y.highLabel,
      }),
    });
    const quadrants = QUADRANTS.filter((q) => shownSignposts(m.scenarios[q].signposts).length > 0);
    if (quadrants.length > 0) slides.push({ kind: 'signposts', title: t('present.signposts'), note: t('present.signposts.note'), quadrants });
  }

  // 6. The wind tunnel: how each strategy fares in each future.
  const tunnel = data.tunnel;
  if (tunnel && model.scenarios.length > 0) {
    const verdicts = model.scenarios.map((s) => `${s.name}: ${t(`robust.${tunnel.robustness[s.id]}` as MessageKey).toLowerCase()}`);
    slides.push({
      kind: 'tunnel',
      title: t('present.tunnel'),
      note: `${t('tunnel.indicators', { list: list(tunnel.indicatorIds.map(name)) })} ${list(verdicts)}.`,
    });
  }

  // 7. The conclusion, from the model's own findings only.
  const points: string[] = [];
  if (base && data.loops.length > 0) {
    const time = dominanceTime(base);
    const ranked = data.loops.filter((l) => (time.get(l.key) ?? 0) > 0).sort((a, b) => (time.get(b.key) ?? 0) - (time.get(a.key) ?? 0));
    const key = ranked.length > 0 ? ranked : data.loops;
    points.push(t(ranked.length > 0 ? 'present.conclusion.loops' : 'present.conclusion.loopsAll', { list: list(key.slice(0, 3).map((l) => loopTitle(l, t))) }));
  }
  const uncertain = forces.filter((f) => f.kind === 'uncertainty' && f.name.trim()).sort((a, b) => b.impact - a.impact);
  if (uncertain.length > 0) points.push(t('present.conclusion.forces', { list: list(uncertain.slice(0, 3).map((f) => f.name.trim())) }));
  if (m) points.push(t('present.conclusion.futures', { list: list(QUADRANTS.map((q, i) => m.scenarios[q].name || `Q${i + 1}`)) }));
  if (tunnel && model.scenarios.length > 0) {
    const by = (r: string) => model.scenarios.filter((s) => tunnel.robustness[s.id] === r).map((s) => s.name);
    const robust = by('robust');
    points.push(robust.length > 0 ? t('present.conclusion.robust', { list: list(robust) }) : t('present.conclusion.noRobust'));
    if (by('fragile').length > 0) points.push(t('present.conclusion.fragile', { list: list(by('fragile')) }));
    if (by('not-robust').length > 0) points.push(t('present.conclusion.notRobust', { list: list(by('not-robust')) }));
  }
  if (points.length === 0 && charted.length > 0 && base) {
    // A map with neither loops nor futures: what its run does is all it has to say.
    const f = charted[0];
    const v = base.values[f.id];
    if (v?.length) points.push(t('present.run.change', { name: f.label, from: num(v[0]), to: num(v.at(-1)!) }));
  }
  slides.push({ kind: 'conclusion', title: t('present.conclusion'), note: t('present.conclusion.note'), points });
  return slides;
}

/** A variable's run as shares of the chart's height: its own range over the run, as the chart's automatic range. */
export function chartShares(values: number[], factor: Factor): number[] {
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < 1e-9 * Math.max(1, Math.abs(max))) {
    const s = scaleOf(factor);
    return values.map((v) => Math.max(0, Math.min(1, v / s)));
  }
  const pad = (max - min) * 0.06;
  min -= pad;
  max += pad;
  return values.map((v) => (v - min) / (max - min));
}
