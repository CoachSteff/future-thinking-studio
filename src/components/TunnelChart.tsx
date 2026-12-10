import { useEffect, useRef, useState } from 'react';
import { scaleOf } from '../engine/quantity';
import type { Factor, FactorTint, Quadrant, ScenarioModel } from '../engine/types';
import { rate, type TunnelCell, type TunnelResult } from '../engine/windtunnel';
import { useT } from '../i18n';
import { tintLine } from '../lib/tints';
import { ChartDialog } from './ChartDialog';
import { shownSignposts, SignpostList } from './Signposts';
import { Segmented, SegmentedOption } from './Segmented';
import { ratingColor, Sparkline } from './Sparkline';

const PALETTE: Exclude<FactorTint, 'none'>[] = ['blue', 'coral', 'teal', 'amber', 'purple', 'green', 'pink', 'yellow'];
const paletteColor = (i: number) => tintLine(PALETTE[i % PALETTE.length])!;
/** One line style per indicator when the colours belong to the strategies. */
const DASHES = ['', '7 4', '2 3', '10 3 2 3'];

/** Good or bad for this indicator alone: its change from start to end, on the wind tunnel's rating scale. */
function indicatorColor(f: Factor, series: number[]) {
  const delta = (series[series.length - 1] - series[0]) / scaleOf(f);
  return ratingColor(rate(f.desirability === -1 ? -delta : delta));
}

/**
 * The small charts of one wind tunnel cell: one per performance indicator, each a button that opens the large
 * chart. Every indicator is drawn on its range over all cells, so the cells can be compared at a glance.
 */
export function TunnelCellCharts({
  model,
  cell,
  ids,
  ranges,
  strategy,
  scenario,
  onOpen,
}: {
  model: ScenarioModel;
  cell: TunnelCell;
  ids: string[];
  ranges: Record<string, [number, number]>;
  strategy: string;
  scenario: string;
  onOpen: () => void;
}) {
  const { t } = useT();
  return (
    <div className="flex flex-col">
      {ids.map((id) => {
        const f = model.factors.find((x) => x.id === id);
        const series = cell.values[id];
        if (!f || !series) return null;
        const name = t('tunnel.chart.open', { indicator: f.label, strategy, scenario });
        return (
          <button
            key={id}
            type="button"
            aria-label={name}
            title={name}
            onClick={onOpen}
            className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-canvas-alt"
          >
            <span className="w-20 shrink-0 truncate text-[10px] text-fg-faint">{f.label}</span>
            <Sparkline series={series} range={ranges[id]} color={indicatorColor(f, series)} className="h-5 min-w-0 flex-1" />
          </button>
        );
      })}
    </div>
  );
}

interface Line {
  key: string;
  label: string;
  color: string;
  dash: string;
  values: number[];
}

/**
 * One wind tunnel scenario full screen: time across, values up, one line per performance indicator, with a
 * legend. The switch puts every strategy in this scenario in the same chart.
 */
export function TunnelChartDialog({
  model,
  tunnel,
  quadrant,
  strategyId,
  scenario,
  onClose,
}: {
  model: ScenarioModel;
  tunnel: TunnelResult;
  quadrant: Quadrant;
  strategyId: string;
  scenario: string;
  onClose: () => void;
}) {
  const { t, fmt } = useT();
  const [all, setAll] = useState(false);
  const indicators = tunnel.indicatorIds.map((id) => model.factors.find((f) => f.id === id)).filter((f) => f !== undefined);
  const strategies = all ? model.scenarios : model.scenarios.filter((s) => s.id === strategyId);
  const strategy = model.scenarios.find((s) => s.id === strategyId);
  // Indicators in one unit on one scale share real values; otherwise each line is a share of its own scale.
  const shared = indicators.every((f) => f.unit === indicators[0]?.unit && scaleOf(f) === scaleOf(indicators[0]));
  const toY = (f: Factor, v: number) => (shared ? v : (v / scaleOf(f)) * 100);

  const lines: Line[] = strategies.flatMap((s) => {
    const cell = tunnel.cells.find((c) => c.quadrant === quadrant && c.strategyId === s.id);
    const si = model.scenarios.indexOf(s);
    return indicators.flatMap((f, fi) => {
      const raw = cell?.values[f.id];
      if (!raw) return [];
      return [
        {
          key: `${s.id}-${f.id}`,
          label: all ? `${s.name}: ${f.label}` : f.label,
          color: all ? paletteColor(si) : tintLine(f.tint) ?? paletteColor(fi),
          dash: all ? DASHES[fi % DASHES.length] : '',
          values: raw.map((v) => toY(f, v)),
        },
      ];
    });
  });
  const direction = (f: Factor) => t(f.desirability === -1 ? 'indicator.lower' : 'indicator.higher').toLowerCase();
  const unit = shared ? indicators[0]?.unit : t('tunnel.chart.share');

  return (
    <ChartDialog
      title={all ? t('tunnel.chart.titleAll', { scenario }) : t('tunnel.chart.title', { scenario, strategy: strategy?.name ?? '' })}
      onClose={onClose}
    >
      <div className="flex size-full flex-col gap-3">
        {model.scenarios.length > 1 && (
          <div className="flex items-center gap-2 text-xs text-fg-soft">
            <span>{t('tunnel.chart.show')}</span>
            <Segmented label={t('tunnel.chart.show')}>
              <SegmentedOption pressed={!all} title={t('tunnel.chart.oneHint')} onClick={() => setAll(false)}>
                {t('tunnel.chart.one')}
              </SegmentedOption>
              <SegmentedOption pressed={all} title={t('tunnel.chart.allHint')} onClick={() => setAll(true)}>
                {t('tunnel.chart.all')}
              </SegmentedOption>
            </Segmented>
          </div>
        )}
        <LineChart
          lines={lines}
          times={tunnel.times}
          xLabel={t('tunnel.chart.time', { unit: model.meta.timeUnit })}
          yLabel={unit}
          format={(v) => fmt.number(v, { maximumFractionDigits: 1 })}
          title={all ? t('tunnel.chart.titleAll', { scenario }) : t('tunnel.chart.title', { scenario, strategy: strategy?.name ?? '' })}
        />
        <div role="group" aria-label={t('tunnel.chart.legend')} className="flex flex-col gap-1.5 text-xs">
          {all && (
            <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
              {model.scenarios.map((s, si) => (
                <li key={s.id} className="flex items-center gap-1.5 font-semibold">
                  <Swatch color={paletteColor(si)} />
                  {s.name}
                </li>
              ))}
            </ul>
          )}
          <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0" aria-label={t('tunnel.chart.indicators')}>
            {indicators.map((f, fi) => (
              <li key={f.id} className="flex items-center gap-1.5">
                <Swatch
                  color={all ? 'var(--color-ink-soft)' : tintLine(f.tint) ?? paletteColor(fi)}
                  dash={all ? DASHES[fi % DASHES.length] : ''}
                />
                <span className="font-semibold">{f.label}</span>
                <span className="text-fg-faint">({direction(f)})</span>
              </li>
            ))}
          </ul>
        </div>
        {shownSignposts(model.scenarioMatrix?.scenarios[quadrant].signposts).length ? (
          <section data-dialog-signposts="" className="flex flex-col gap-1 border-t border-line pt-2">
            <h3 className="m-0 text-xs font-semibold text-fg-soft">{t('futures.signposts')}</h3>
            <SignpostList signposts={model.scenarioMatrix!.scenarios[quadrant].signposts} model={model} />
          </section>
        ) : null}
      </div>
    </ChartDialog>
  );
}

function Swatch({ color, dash = '' }: { color: string; dash?: string }) {
  return (
    <svg width={28} height={10} aria-hidden className="shrink-0">
      <line x1={1} x2={27} y1={5} y2={5} style={{ stroke: color }} strokeWidth={2.5} strokeDasharray={dash || undefined} />
    </svg>
  );
}

const PAD = { left: 56, right: 16, top: 12, bottom: 40 };

/** Round tick values over the lines' range, a little wider than the data. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!(min <= max)) return [0, 1];
  if (max - min < 1e-9) (min -= Math.max(1, Math.abs(min) * 0.1)), (max += Math.max(1, Math.abs(max) * 0.1));
  const raw = (max - min) / (count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v / step) * step);
  return ticks;
}

function LineChart({
  lines,
  times,
  xLabel,
  yLabel,
  format,
  title,
}: {
  lines: Line[];
  times: number[];
  xLabel: string;
  yLabel?: string;
  format: (v: number) => string;
  title: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 320 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: Math.max(240, entry.contentRect.width), h: Math.max(200, entry.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const all = lines.flatMap((l) => l.values);
  const ticks = niceTicks(Math.min(...all), Math.max(...all));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const t0 = times[0] ?? 0;
  const t1 = times[times.length - 1] ?? 1;
  const innerW = size.w - PAD.left - PAD.right;
  const innerH = size.h - PAD.top - PAD.bottom;
  const sx = (time: number) => PAD.left + ((time - t0) / (t1 - t0 || 1)) * innerW;
  const sy = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo || 1)) * innerH;
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((u) => Math.round(t0 + u * (t1 - t0)));

  return (
    <div ref={ref} className="min-h-0 flex-1 overflow-hidden">
      <svg width={size.w} height={size.h} className="block" role="img" aria-label={title}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={PAD.left + innerW} y1={sy(v)} y2={sy(v)} stroke="var(--color-border)" strokeWidth={1} />
            <text x={PAD.left - 8} y={sy(v) + 3.5} textAnchor="end" fontSize={11} fill="var(--color-ink-faint)" className="tabular">
              {format(v)}
            </text>
          </g>
        ))}
        {xTicks.map((tick) => (
          <text key={tick} x={sx(tick)} y={PAD.top + innerH + 16} textAnchor="middle" fontSize={11} fill="var(--color-ink-faint)" className="tabular">
            {tick}
          </text>
        ))}
        <text x={PAD.left + innerW / 2} y={size.h - 4} textAnchor="middle" fontSize={11} fill="var(--color-ink-soft)">
          {xLabel}
        </text>
        {yLabel && (
          <text
            x={12}
            y={PAD.top + innerH / 2}
            textAnchor="middle"
            fontSize={11}
            fill="var(--color-ink-soft)"
            transform={`rotate(-90 12 ${PAD.top + innerH / 2})`}
          >
            {yLabel}
          </text>
        )}
        {lines.map((l) => (
          <polyline
            key={l.key}
            points={l.values.map((v, i) => `${sx(times[i]).toFixed(1)},${sy(v).toFixed(1)}`).join(' ')}
            fill="none"
            style={{ stroke: l.color }}
            strokeWidth={2.5}
            strokeDasharray={l.dash || undefined}
            strokeLinejoin="round"
          >
            <title>{l.label}</title>
          </polyline>
        ))}
      </svg>
    </div>
  );
}
