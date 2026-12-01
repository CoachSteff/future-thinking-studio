import { useEffect, useRef, useState } from 'react';
import { scaleOf } from '../engine/quantity';
import type { ScenarioModel, SimulationResult } from '../engine/types';
import { useT } from '../i18n';
import { useReading } from '../lib/reading';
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

/**
 * Behaviour over time. Lines draw as time passes. The watched factor is the accent line, the others are quiet
 * and labelled at their tip. The prediction, when there is one, is a dashed ghost across the whole horizon.
 */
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
}: {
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
  const { t } = useT();
  const reading = useReading();
  const ref = useRef<HTMLDivElement>(null);
  const stopScrub = useRef<(() => void) | null>(null);
  useEffect(() => () => stopScrub.current?.(), []);
  const [width, setWidth] = useState(600);
  const [height, setHeight] = useState(BASE_H);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setWidth(Math.max(240, entry.contentRect.width));
      setHeight(entry.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const horizon = model.meta.horizon;
  const plotH = fill ? Math.max(BASE_H, Math.floor(height) - (bands ? BAND_H + 6 : 0)) : BASE_H;
  // Automatic puts the real value beside each label, which needs more room at the right.
  const innerW = width - PAD.left - (range === 'auto' ? 150 : PAD.right);
  const H = plotH + (bands ? BAND_H + 6 : 0);
  const innerH = plotH - PAD.top - PAD.bottom;
  const sx = (time: number) => PAD.left + (time / horizon) * innerW;
  const shown = model.factors.filter((f) => f.pinnedToChart || f.id === watchId || f.id === selectedId);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const focusId = hoverId ?? selectedId;
  // Automatic: every line spans its own range over the run. Otherwise each line is a share of its variable's
  // scale, so variables in different units still share one axis.
  const own = (raw: number[]) => {
    let min = Math.min(...raw);
    let max = Math.max(...raw);
    if (max - min < 1e-9 * Math.max(1, Math.abs(max))) (min -= 1), (max += 1);
    const pad = (max - min) * 0.06;
    return raw.map((v) => (v - (min - pad)) / (max - min + 2 * pad));
  };
  const values: Record<string, number[] | undefined> = Object.fromEntries(
    shown.map((f) => {
      const raw = result.values[f.id];
      return [f.id, raw && (range === 'auto' ? own(raw) : raw.map((v) => v / scaleOf(f)))];
    }),
  );
  const series = shown.flatMap((f) => values[f.id] ?? []);
  const [lo, hi] =
    range === 'auto'
      ? [0, 1]
      : range === 'full'
      ? [Math.min(0, ...series.map((v) => Math.floor(v))), Math.max(1, ...series.map((v) => Math.ceil(v)))]
      : fitRange(shown.flatMap((f) => (values[f.id] ? [values[f.id]!] : [])), ghost);
  const sy = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * innerH;
  const mid = (lo + hi) / 2;
  // The watched line is drawn on top, and the selected or hovered one above that.
  const rank = (id: string) => (id === focusId ? 2 : id === watchId ? 1 : 0);
  shown.sort((a, b) => rank(a.id) - rank(b.id));
  const last = Math.min(stepIndex, result.times.length - 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((u) => Math.round(u * horizon));

  // Tip labels are pushed apart vertically so lines that end close together stay readable.
  const labelY = new Map<string, number>();
  if (last > 0) {
    const tips = shown
      .filter((f) => values[f.id])
      .map((f) => ({ id: f.id, y: sy(values[f.id]![last]) + 3.5 }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < tips.length; i++) tips[i].y = Math.max(tips[i].y, tips[i - 1].y + 12);
    // Pushed below the plot, the stack is shifted up again so no label runs into the axis or the loop band.
    const floor = plotH - PAD.bottom - 2;
    const top = PAD.top + 8;
    for (let i = tips.length - 1; i >= 0; i--) {
      const limit = i === tips.length - 1 ? floor : tips[i + 1].y - 12;
      tips[i].y = Math.max(top, Math.min(tips[i].y, limit));
    }
    for (const tip of tips) labelY.set(tip.id, tip.y);
  }

  const scrub = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !onScrub) return;
    const u = (clientX - r.left - PAD.left) / innerW;
    onScrub(Math.max(0, Math.min(1, u)) * horizon);
  };

  return (
    <div ref={ref} className={fill ? 'size-full overflow-hidden' : 'w-full'}>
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
                  x={tipX + 6}
                  y={labelY.get(f.id) ?? tipY + 3.5}
                  fontSize={10.5}
                  fontWeight={watched ? 600 : 400}
                  fill={watched ? 'var(--color-ink)' : 'var(--color-ink-faint)'}
                >
                  {f.label.length > 16 ? `${f.label.slice(0, 15)}…` : f.label}
                  {range === 'auto' && (
                    <tspan fill="var(--color-ink-faint)" fontWeight={400}>
                      {` ${reading(f, result.values[f.id][last])}`}
                    </tspan>
                  )}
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
