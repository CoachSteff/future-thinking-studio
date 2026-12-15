import { ArrowDownToLine, ArrowUpToLine } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { HELD_NEAR, heldSpans, limitsOf } from '../engine/limits';
import { scaleOf } from '../engine/quantity';
import type { ScenarioModel, SimulationResult } from '../engine/types';
import { useT } from '../i18n';
import { useLimitCue, useReading } from '../lib/reading';
import type { ChartRange } from '../lib/preferences';
import { tintLine } from '../lib/tints';

/** The plot height in the panel; full screen it grows to fill the dialog. */
const BASE_H = 150;
/** The loop dominance strip under the time axis, when given. */
const BAND_H = 14;

export interface Band {
  key: string | null;
  from: number;
  to: number;
  color?: string;
  label?: string;
  title?: string;
}
const PAD = { left: 44, right: 96, top: 10, bottom: 22 };
/** End labels: font size, line height, and the room between a line's tip and its label plus the edge. */
const LABEL_SIZE = 10.5;
const LINE_H = 12;
const LABEL_GAP = 8;

let measureCtx: CanvasRenderingContext2D | null | undefined;
/** The width of a label in px, measured with the chart's own font; a rough estimate where there is no canvas. */
function textWidth(text: string, weight: number, family: string): number {
  if (measureCtx === undefined) measureCtx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!measureCtx) return text.length * LABEL_SIZE * 0.56;
  measureCtx.font = `${weight} ${LABEL_SIZE}px ${family}`;
  return measureCtx.measureText(text).width;
}

/** The longest start of `text` that fits `room` with an ellipsis. */
function shorten(text: string, room: number, weight: number, family: string): string {
  for (let k = text.length - 1; k > 1; k--) {
    const s = `${text.slice(0, k).trimEnd()}…`;
    if (textWidth(s, weight, family) <= room) return s;
  }
  return `${text.slice(0, 1)}…`;
}

/** A name over two lines at a word break, when both halves fit `room`. */
function wrapName(text: string, room: number, weight: number, family: string): [string, string] | null {
  const words = text.split(' ');
  for (let i = words.length - 1; i > 0; i--) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    if (textWidth(a, weight, family) <= room && textWidth(b, weight, family) <= room) return [a, b];
  }
  return null;
}

/**
 * Behaviour over time. Lines draw as time passes. The watched factor is the accent line, the others are quiet
 * and labelled at their tip. The prediction, when there is one, is a dashed ghost across the whole horizon.
 */
/** The most reference dots drawn per uploaded series; a longer series shows every n-th row. */
const REFERENCE_DOTS = 160;

export function Timeline({
  model,
  result,
  stepIndex,
  watchId,
  ghost,
  range = 'auto',
  bands,
  bandsLabel,
  onBand,
  onScrub,
  selectedId,
  onSelectLine,
  fill = false,
  limits = false,
  marks,
  expected,
  timeLabel,
}: {
  /**
   * The textbook curve of a recognised archetype on the variable that carries it, as [time 0..1, share of its scale]
   * points: a dotted line, apart from the prediction's dashed one.
   */
  expected?: { factorId: string; curve: Array<[number, number]>; title?: string };
  /** The time axis's name with its unit, written after its last tick. */
  timeLabel?: string;
  /** Moments the run was disturbed (pulses and the disturbance test), marked on the time axis. */
  marks?: Array<{ time: number; title: string }>;
  /** Mark where a variable is held at its lower or upper limit (off when the run ignores limits). */
  limits?: boolean;
  /** Fill the parent's height as well as its width, for the full-screen view. */
  fill?: boolean;
  bands?: Band[];
  bandsLabel?: string;
  onBand?: (key: string) => void;
  model: ScenarioModel;
  result: SimulationResult;
  stepIndex: number;
  watchId?: string;
  ghost?: Array<[number, number]>;
  range?: ChartRange;
  onScrub?: (time: number) => void;
  /** The variable selected on the map: its line is drawn on top and the others step back. */
  selectedId?: string;
  /** Clicking a line or its label selects that variable. */
  onSelectLine?: (id: string) => void;
}) {
  const { t, fmt } = useT();
  const reading = useReading();
  const limitCue = useLimitCue();
  const [tip, setTip] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const stopScrub = useRef<(() => void) | null>(null);
  useEffect(() => () => stopScrub.current?.(), []);
  const [width, setWidth] = useState(600);
  const [height, setHeight] = useState(BASE_H);
  const [font, setFont] = useState('sans-serif');
  const [, setFontsLoaded] = useState(0);
  // A shortened end label shows its full name and reading on tap, focus and hover (B-109).
  const [labelTip, setLabelTip] = useState<string | null>(null);
  // Above the label when there is little room below it in the viewport.
  const [tipUp, setTipUp] = useState(false);
  const openLabelTip = (id: string, el: Element) => {
    const r = el.getBoundingClientRect();
    setTipUp(window.innerHeight - r.bottom < 110 && r.top > window.innerHeight - r.bottom);
    setLabelTip(id);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Labels are measured in the chart's own font, again once the web font has loaded.
    setFont(getComputedStyle(el).fontFamily);
    let alive = true;
    document.fonts?.ready.then(() => alive && setFontsLoaded((n) => n + 1));
    const ro = new ResizeObserver(([entry]) => {
      setWidth(Math.max(240, entry.contentRect.width));
      setHeight(entry.contentRect.height);
    });
    ro.observe(el);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, []);

  const horizon = model.meta.horizon;
  const plotH = fill ? Math.max(BASE_H, Math.floor(height) - (bands ? BAND_H + 6 : 0)) : BASE_H;
  const H = plotH + (bands ? BAND_H + 6 : 0);
  const innerH = plotH - PAD.top - PAD.bottom;
  // Uploaded series shown as reference data (B-048): the rows inside the run, at most REFERENCE_DOTS per variable.
  const references = new Map(
    model.factors.flatMap((f) => {
      const points = f.data?.showOnChart ? f.data.points?.filter(([time]) => time >= 0 && time <= horizon) : undefined;
      if (!points?.length) return [];
      const every = Math.ceil(points.length / REFERENCE_DOTS);
      return [[f.id, points.filter((_, i) => i % every === 0)] as const];
    }),
  );
  const shown = model.factors.filter(
    (f) => f.pinnedToChart || f.id === watchId || f.id === selectedId || f.id === expected?.factorId || references.has(f.id),
  );
  const carrier = expected && model.factors.find((f) => f.id === expected.factorId);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const focusId = hoverId ?? selectedId;
  // Automatic: every line spans its own range over the run. Otherwise each line is a share of its variable's
  // scale, so variables in different units still share one axis.
  const own = (raw: number[], extra: number[] = []) => {
    let min = Math.min(...raw, ...extra);
    let max = Math.max(...raw, ...extra);
    if (max - min < 1e-9 * Math.max(1, Math.abs(max))) (min -= 1), (max += 1);
    const pad = (max - min) * 0.06;
    return (v: number) => (v - (min - pad)) / (max - min + 2 * pad);
  };
  const toAxis: Record<string, ((v: number) => number) | undefined> = Object.fromEntries(
    shown.map((f) => {
      const raw = result.values[f.id];
      const extra = [...(f === carrier ? expected!.curve.map(([, v]) => v * scaleOf(f)) : []), ...(references.get(f.id) ?? []).map(([, v]) => v)];
      return [f.id, raw && (range === 'auto' ? own(raw, extra) : (v: number) => v / scaleOf(f))];
    }),
  );
  const values: Record<string, number[] | undefined> = Object.fromEntries(
    shown.map((f) => [f.id, toAxis[f.id] && result.values[f.id].map(toAxis[f.id]!)]),
  );
  const series = shown.flatMap((f) => values[f.id] ?? []);
  const [lo, hi] =
    range === 'auto'
      ? [0, 1]
      : range === 'full'
      ? [Math.min(0, ...series.map((v) => Math.floor(v))), Math.max(1, ...series.map((v) => Math.ceil(v)))]
      : fitRange(shown.flatMap((f) => (values[f.id] ? [values[f.id]!] : [])), [
          ...(ghost ?? []),
          ...(carrier ? expected!.curve : []),
          ...[...references].flatMap(([id, points]) => {
            const f = model.factors.find((x) => x.id === id)!;
            return points.map(([time, v]): [number, number] => [time / horizon, v / scaleOf(f)]);
          }),
        ]);
  const sy = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * innerH;
  const mid = (lo + hi) / 2;
  // The watched line is drawn on top, and the selected or hovered one above that.
  const rank = (id: string) => (id === focusId ? 2 : id === watchId ? 1 : 0);
  shown.sort((a, b) => rank(a.id) - rank(b.id));
  const last = Math.min(stepIndex, result.times.length - 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((u) => Math.round(u * horizon));

  // B-109: end labels get room before they are shortened. Automatic puts the real value beside each name, so its
  // base margin is wider. A label that does not fit on one line goes onto two (name, then reading); the full-screen
  // chart widens its margin first so it stays on one line, the panel widens it only when two lines are not enough.
  // The margin is measured over readings across the whole run, so it stays put while the lines draw.
  const base = range === 'auto' ? 150 : PAD.right;
  const cap = Math.max(base, Math.floor(width * (fill ? 0.4 : 0.3)));
  const labelled = shown.filter((f) => values[f.id]);
  const samples = Array.from(new Set([...Array.from({ length: 13 }, (_, i) => Math.round((i / 12) * (result.times.length - 1))), last]));
  let need = base - LABEL_GAP;
  for (const f of labelled) {
    const nameW = textWidth(f.label, 600, font);
    const readW = range === 'auto' ? Math.max(...samples.map((i) => textWidth(reading(f, result.values[f.id][i] ?? 0), 400, font))) : 0;
    const one = nameW + (readW ? textWidth(' ', 400, font) + readW : 0);
    const two = range === 'auto' ? Math.max(nameW, readW) : nameW;
    if (fill) need = Math.max(need, one);
    else if (one > base - LABEL_GAP) need = Math.max(need, two);
  }
  const margin = Math.min(cap, Math.max(base, Math.ceil(need + LABEL_GAP)));
  const innerW = width - PAD.left - margin;
  const sx = (time: number) => PAD.left + (time / horizon) * innerW;
  const room = margin - LABEL_GAP;
  // Each label as lines of [name, reading]; `short` when the name had to be shortened after all.
  const labels = new Map<string, { lines: Array<[string, string]>; short: boolean; full: string }>();
  if (last > 0)
    for (const f of labelled) {
      const weight = f.id === watchId || f.id === focusId ? 600 : 400;
      const read = range === 'auto' ? reading(f, result.values[f.id][last]) : '';
      const full = read ? `${f.label} ${read}` : f.label;
      const nameW = textWidth(f.label, weight, font);
      const readW = read ? textWidth(read, 400, font) : 0;
      let lines: Array<[string, string]>;
      let short = false;
      if (nameW + (read ? textWidth(` ${read}`, 400, font) : 0) <= room) lines = [[f.label, read ? ` ${read}` : '']];
      else if (read && nameW <= room) lines = [[f.label, ''], ['', readW <= room ? read : shorten(read, room, 400, font)]];
      else if (!read && wrapName(f.label, room, weight, font)) lines = wrapName(f.label, room, weight, font)!.map((x): [string, string] => [x, '']);
      else {
        short = true;
        lines = [[shorten(f.label, room, weight, font), '']];
        if (read) lines.push(['', readW <= room ? read : shorten(read, room, 400, font)]);
      }
      labels.set(f.id, { lines, short, full });
    }

  // Tip labels are pushed apart vertically so lines that end close together stay readable.
  const labelY = new Map<string, number>();
  if (last > 0) {
    const tips = labelled
      .map((f) => ({ id: f.id, y: sy(values[f.id]![last]) + 3.5, h: LINE_H * (labels.get(f.id)?.lines.length ?? 1) }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < tips.length; i++) tips[i].y = Math.max(tips[i].y, tips[i - 1].y + tips[i - 1].h);
    // Pushed below the plot, the stack is shifted up again so no label runs into the axis or the loop band.
    const floor = plotH - PAD.bottom - 2;
    const top = PAD.top + 8;
    for (let i = tips.length - 1; i >= 0; i--) {
      const limit = i === tips.length - 1 ? floor - (tips[i].h - LINE_H) : tips[i + 1].y - tips[i].h;
      tips[i].y = Math.max(top, Math.min(tips[i].y, limit));
    }
    for (const tip of tips) labelY.set(tip.id, tip.y);
  }

  // Where a variable sits against its limit, so a line cut off at 100 does not read as a balancing plateau. Only
  // variables with causes: one that never moves is not held by anything.
  const caused = new Set(model.links.map((l) => l.target));
  const held = limits
    ? shown.flatMap((f) => {
        const raw = result.values[f.id];
        if (!raw || !(caused.has(f.id) || f.formula?.trim())) return [];
        const { lo: min, hi: max } = limitsOf(f);
        const span = Number.isFinite(max - min) ? max - min : scaleOf(f);
        return heldSpans(raw, min, max, { near: HELD_NEAR * span })
          .filter((h) => h.start <= last)
          .map((h) => ({ ...h, factor: f, key: `${f.id}-${h.start}` }));
      })
    : [];
  // B-112: with No limits a line can run past its variable's limits; each such reading is said in words.
  const beyond = limits
    ? []
    : shown.flatMap((f) => {
        const v = result.values[f.id]?.[last];
        const cue = v === undefined ? null : limitCue(f, v);
        return cue ? [{ factor: f, ...cue }] : [];
      });
  useEffect(() => {
    if (!tip) return;
    const close = (e: PointerEvent) => !(e.target as Element).closest?.('[data-held]') && setTip(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [tip]);

  useEffect(() => {
    if (!labelTip) return;
    const close = (e: PointerEvent) => !(e.target as Element).closest?.('[data-end-label-button]') && setLabelTip(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [labelTip]);

  const scrub = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !onScrub) return;
    const u = (clientX - r.left - PAD.left) / innerW;
    onScrub(Math.max(0, Math.min(1, u)) * horizon);
  };

  return (
    <div ref={ref} className={`relative ${fill ? 'size-full overflow-hidden' : 'w-full'}`}>
      <svg
        width={width}
        height={H}
        className="block touch-none"
        onPointerDown={(e) => {
          scrub(e.clientX);
          const fromGrip = (e.target as Element).hasAttribute?.('data-playhead');
          if (fromGrip) document.body.style.cursor = 'col-resize';
          const move = (ev: PointerEvent) => scrub(ev.clientX);
          const end = () => {
            if (fromGrip) document.body.style.cursor = '';
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', end);
            window.removeEventListener('pointercancel', end);
            stopScrub.current = null;
          };
          stopScrub.current = end;
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', end);
          window.addEventListener('pointercancel', end);
        }}
        role="img"
        aria-label={t('run.chart.title')}
      >
        {[lo, mid, hi].map((v) => (
          <line key={v} x1={PAD.left} x2={PAD.left + innerW} y1={sy(v)} y2={sy(v)} stroke="var(--color-border)" strokeWidth={1} />
        ))}
        {/* Automatic has no shared axis: every line has its own range and carries its real value at its tip. */}
        {range !== 'auto' && (
          <>
            <text x={PAD.left - 8} y={sy(hi) + 4} textAnchor="end" fontSize={10} fill="var(--color-ink-faint)" className="tabular">
              {range === 'full' && hi === 1 ? t('level.high') : `${Math.round(hi * 100)}%`}
            </text>
            <text x={PAD.left - 8} y={sy(lo) + 1} textAnchor="end" fontSize={10} fill="var(--color-ink-faint)" className="tabular">
              {range === 'full' && lo === 0 ? t('level.low') : `${Math.round(lo * 100)}%`}
            </text>
          </>
        )}
        {ticks.map((tick) => (
          <text key={tick} x={sx(tick)} y={plotH - 6} textAnchor="middle" fontSize={10} fill="var(--color-ink-faint)" className="tabular">
            {tick}
          </text>
        ))}
        {timeLabel && (
          <text data-time-axis x={sx(horizon) + 12} y={plotH - 6} textAnchor="start" fontSize={10} fill="var(--color-ink-faint)">
            {timeLabel}
          </text>
        )}

        {ghost && (
          <polyline
            points={ghost.map(([u, v]) => `${sx(u * horizon)},${sy(v)}`).join(' ')}
            fill="none"
            stroke="var(--color-signature)"
            strokeOpacity={0.45}
            strokeWidth={2}
            strokeDasharray="5 5"
          />
        )}

        {carrier && toAxis[carrier.id] && (
          <polyline
            data-expected={carrier.id}
            points={expected!.curve
              .map(([u, v]) => `${sx(u * horizon).toFixed(1)},${sy(range === 'auto' ? toAxis[carrier.id]!(v * scaleOf(carrier)) : v).toFixed(1)}`)
              .join(' ')}
            fill="none"
            stroke="var(--color-ink-soft)"
            strokeOpacity={0.55}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray="0.1 5"
          >
            {expected!.title && <title>{expected!.title}</title>}
          </polyline>
        )}

        {[...references].map(([id, points]) => {
          const f = model.factors.find((x) => x.id === id)!;
          const axis = toAxis[id];
          if (!axis) return null;
          const name = t('data.chart.reference', { name: f.data!.column || f.label });
          return (
            <g key={id} data-reference={id} fill="var(--color-surface)" stroke={tintLine(f.tint) ?? 'var(--color-ink-soft)'} strokeWidth={1.5}>
              <title>{name}</title>
              {points.map(([time, v]) => (
                <circle key={time} cx={sx(time).toFixed(1)} cy={sy(axis(v)).toFixed(1)} r={2.5} />
              ))}
            </g>
          );
        })}

        {last > 0 &&
          shown.map((f) => {
            const series = values[f.id];
            if (!series) return null;
            const focused = f.id === focusId;
            const watched = f.id === watchId || focused;
            // While a line is selected or hovered, the others step back.
            const dimmed = focusId !== undefined && !focused && shown.some((x) => x.id === focusId);
            // A coloured variable keeps its colour; a neutral one is the accent when watched, quiet otherwise.
            const color = tintLine(f.tint) ?? (watched ? 'var(--color-signature)' : 'var(--color-ink-faint)');
            const pick = onSelectLine
              ? {
                  style: { cursor: 'pointer' },
                  onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && setHoverId(f.id),
                  onPointerLeave: () => setHoverId((h) => (h === f.id ? null : h)),
                  onPointerDown: (e: React.PointerEvent) => {
                    e.stopPropagation();
                    onSelectLine(f.id);
                  },
                }
              : {};
            const stride = Math.max(1, Math.floor(last / 240));
            const pts: string[] = [];
            for (let i = 0; i <= last; i += stride) pts.push(`${sx(result.times[i]).toFixed(1)},${sy(series[i]).toFixed(1)}`);
            pts.push(`${sx(result.times[last]).toFixed(1)},${sy(series[last]).toFixed(1)}`);
            const tipX = sx(result.times[last]);
            const tipY = sy(series[last]);
            return (
              <g key={f.id} opacity={dimmed ? 0.3 : 1} data-line={f.id} data-focused={focused || undefined}>
                <polyline
                  points={pts.join(' ')}
                  fill="none"
                  style={{ stroke: color }}
                  strokeWidth={focused ? 3.5 : watched ? 3 : 1.8}
                  strokeLinejoin="round"
                />
                <circle cx={tipX} cy={tipY} r={watched ? 3.5 : 2.5} style={{ fill: color }} />
                {onSelectLine && (
                  <polyline points={pts.join(' ')} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" {...pick} />
                )}
                <text
                  {...pick}
                  data-end-label={f.id}
                  data-short={labels.get(f.id)?.short || undefined}
                  x={tipX + 6}
                  y={labelY.get(f.id) ?? tipY + 3.5}
                  fontSize={LABEL_SIZE}
                  fontWeight={watched ? 600 : 400}
                  fill={watched ? 'var(--color-ink)' : 'var(--color-ink-faint)'}
                >
                  {labels.get(f.id)?.lines.map(([name, read], i) => (
                    <tspan key={i} x={tipX + 6} dy={i ? LINE_H : 0}>
                      {name}
                      {read && (
                        <tspan fill="var(--color-ink-faint)" fontWeight={400}>
                          {read}
                        </tspan>
                      )}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}

        {bands && (
          <g aria-label={bandsLabel}>
            <text x={PAD.left + innerW + 6} y={plotH + 10} textAnchor="start" fontSize={9.5} fill="var(--color-ink-faint)">
              {bandsLabel}
            </text>
            {bands.map((b, i) => {
              const x = sx(b.from);
              const w = Math.max(0, sx(b.to) - x);
              return (
                <g
                  key={`${b.key}-${i}`}
                  style={{ cursor: b.key && onBand ? 'pointer' : 'default' }}
                  onPointerDown={(e) => {
                    if (!b.key || !onBand) return;
                    e.stopPropagation();
                    onBand(b.key);
                  }}
                >
                  <rect x={x} y={plotH} width={w} height={BAND_H} fill={b.color ?? 'var(--color-paper-alt)'} opacity={b.key ? 0.85 : 1} />
                  {b.label && w > Math.max(26, b.label.length * 6 + 8) && (
                    <text x={x + w / 2} y={plotH + 10.5} textAnchor="middle" fontSize={9.5} fontWeight={700} style={{ fill: 'var(--on-loop)' }}>
                      {b.label}
                    </text>
                  )}
                  {b.title && <title>{b.title}</title>}
                </g>
              );
            })}
          </g>
        )}

        {marks?.map((m, i) => {
          const x = sx(Math.min(horizon, m.time));
          const y = PAD.top + innerH;
          return (
            <g key={`${m.time}-${i}`} data-mark={m.time}>
              <line x1={x} x2={x} y1={PAD.top} y2={y} stroke="var(--color-signature)" strokeOpacity={0.35} strokeWidth={1} strokeDasharray="2 3" />
              <path d={`M${x},${y - 7} l5,7 h-10 z`} fill="var(--color-signature)" />
              <title>{m.title}</title>
            </g>
          );
        })}

        {held.map((h) => {
          const y = sy(toAxis[h.factor.id]!(h.bound));
          const color = tintLine(h.factor.tint) ?? (h.factor.id === watchId ? 'var(--color-signature)' : 'var(--color-ink-faint)');
          const x1 = sx(result.times[h.start]);
          const x2 = sx(result.times[Math.min(h.end, last)]);
          return (
            <g key={h.key} data-held-line={h.factor.id} pointerEvents="none">
              <line x1={x1} x2={Math.max(x1 + 1, x2)} y1={y} y2={y} style={{ stroke: color }} strokeWidth={2.5} strokeDasharray="1 4" strokeLinecap="round" />
              <line x1={x1} x2={x1} y1={y - 6} y2={y + 6} style={{ stroke: color }} strokeWidth={2} strokeLinecap="round" />
            </g>
          );
        })}

        <line
          x1={sx(result.times[last] ?? 0)}
          x2={sx(result.times[last] ?? 0)}
          y1={PAD.top}
          y2={PAD.top + innerH}
          stroke="var(--color-signature)"
          strokeOpacity={0.6}
          strokeWidth={1}
        />
        {onScrub && (
          // A wider, invisible grip on the time line: the resize cursor says it can be dragged back and forth.
          <rect
            data-playhead
            x={sx(result.times[last] ?? 0) - 7}
            y={PAD.top}
            width={14}
            height={innerH}
            fill="transparent"
            style={{ cursor: 'col-resize' }}
          >
            <title>{t('run.chart.scrub')}</title>
          </rect>
        )}
      </svg>
      {beyond.length > 0 && (
        <ul data-limit-cues className="pointer-events-none absolute m-0 flex list-none flex-wrap items-start gap-1 p-0" style={{ left: PAD.left + 4, top: PAD.top + 2, maxWidth: innerW - 8 }}>
          {beyond.map((b) => {
            const Icon = b.side === 'above' ? ArrowUpToLine : ArrowDownToLine;
            const color = tintLine(b.factor.tint) ?? 'var(--color-ink-soft)';
            const text = t('run.limit.line', { name: b.factor.label, cue: b.text });
            return (
              <li
                key={b.factor.id}
                data-limit-cue={b.factor.id}
                data-side={b.side}
                title={text}
                className="flex items-center gap-1 rounded-full border border-line bg-card/90 px-2 py-0.5 text-[11px] text-fg shadow-[var(--shadow-sm)]"
              >
                <Icon className="size-3 shrink-0" style={{ color }} strokeWidth={2.5} aria-hidden />
                <span className="tabular">{text}</span>
              </li>
            );
          })}
        </ul>
      )}
      {held.map((h) => {
        const x = sx(result.times[h.start]);
        const y = sy(toAxis[h.factor.id]!(h.bound));
        const color = tintLine(h.factor.tint) ?? 'var(--color-signature)';
        const unit = ['months', 'weeks', 'quarters', 'years'].includes(model.meta.timeUnit.toLowerCase()) ? model.meta.timeUnit.toLowerCase() : 'other';
        const bound = `${fmt.number(h.bound, { maximumFractionDigits: 2 })}${h.factor.unit ? ` ${h.factor.unit}` : ''}`;
        const text = t('run.chart.held', { name: h.factor.label, bound, unit, t: fmt.number(result.times[h.start], { maximumFractionDigits: 1 }) });
        const Icon = h.side === 'upper' ? ArrowUpToLine : ArrowDownToLine;
        const open = tip === h.key;
        const right = x > width / 2;
        return (
          <span key={h.key} data-held={h.factor.id} className="absolute" style={{ left: x, top: y }}>
            <button
              type="button"
              aria-label={text}
              aria-describedby={open ? `held-${h.key}` : undefined}
              aria-expanded={open}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setTip(h.key)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setTip((k) => (k === h.key ? null : k))}
              onFocus={() => setTip(h.key)}
              onBlur={() => setTip((k) => (k === h.key ? null : k))}
              onClick={() => setTip(h.key)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && open) {
                  e.stopPropagation();
                  setTip(null);
                }
              }}
              className="absolute left-0 top-0 flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-card shadow-[var(--shadow-sm)] outline-offset-2 before:absolute before:-inset-1 before:content-[''] pointer-coarse:before:-inset-3"
              style={{ borderColor: color, color }}
            >
              <Icon className="size-3" strokeWidth={2.5} aria-hidden />
            </button>
            {open && (
              <span
                id={`held-${h.key}`}
                role="tooltip"
                className={`pointer-events-none absolute z-10 w-64 rounded-[var(--radius-md)] border border-line bg-card px-2.5 py-1.5 text-xs text-fg shadow-[var(--shadow-menu)] ${right ? 'right-3' : 'left-3'} ${h.side === 'upper' ? 'top-3' : 'bottom-3'}`}
              >
                {text}
              </span>
            )}
          </span>
        );
      })}
      {last > 0 &&
        labelled.map((f) => {
          const label = labels.get(f.id);
          if (!label?.short) return null;
          // One reachable element per shortened label: its full name and reading on tap, focus and hover (B-109).
          const x = sx(result.times[last]) + 6;
          const y = (labelY.get(f.id) ?? 0) - LABEL_SIZE;
          const h = label.lines.length * LINE_H + 3;
          const open = labelTip === f.id;
          return (
            <span key={f.id} className="absolute" style={{ left: x - 2, top: y, width: room + 4, height: h }}>
              <button
                type="button"
                data-end-label-button={f.id}
                aria-label={label.full}
                aria-describedby={open ? `end-label-${f.id}` : undefined}
                aria-expanded={open}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  openLabelTip(f.id, e.currentTarget);
                  if (onSelectLine) setHoverId(f.id);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  setLabelTip((k) => (k === f.id ? null : k));
                  setHoverId((k) => (k === f.id ? null : k));
                }}
                onFocus={(e) => openLabelTip(f.id, e.currentTarget)}
                onBlur={() => setLabelTip((k) => (k === f.id ? null : k))}
                onClick={(e) => {
                  openLabelTip(f.id, e.currentTarget);
                  onSelectLine?.(f.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && open) {
                    e.stopPropagation();
                    setLabelTip(null);
                  }
                }}
                className="absolute inset-0 rounded-sm bg-transparent outline-offset-1"
              />
              {open && (
                <span
                  id={`end-label-${f.id}`}
                  role="tooltip"
                  data-end-label-tip={f.id}
                  className={`pointer-events-none absolute right-0 z-10 w-max max-w-64 rounded-[var(--radius-md)] border border-line bg-card px-2.5 py-1.5 text-xs text-fg shadow-[var(--shadow-menu)] ${
                    tipUp ? 'bottom-full mb-1' : 'top-full mt-1'
                  }`}
                >
                  {label.full}
                </span>
              )}
            </span>
          );
        })}
    </div>
  );
}

/**
 * The vertical range the lines use over the whole run, so the axis stays put while the lines draw. Padded a little,
 * never narrower than 20 points, and never below zero unless a line goes there; growth beyond "high" is shown.
 */
function fitRange(series: number[][], ghost?: Array<[number, number]>): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const values of series) for (const v of values) (min = Math.min(min, v)), (max = Math.max(max, v));
  for (const [, v] of ghost ?? []) (min = Math.min(min, v)), (max = Math.max(max, v));
  if (min > max) return [0, 1];
  const pad = Math.max(0.03, (max - min) * 0.1);
  let lo = Math.floor((min - pad) * 20) / 20;
  let hi = Math.ceil((max + pad) * 20) / 20;
  if (hi - lo < 0.2) {
    const c = (lo + hi) / 2;
    (lo = c - 0.1), (hi = c + 0.1);
  }
  if (lo < 0 && min >= 0) (hi -= lo), (lo = 0);
  return [lo, hi];
}
