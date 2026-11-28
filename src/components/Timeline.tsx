import { useEffect, useRef, useState } from 'react';
import type { ScenarioModel, SimulationResult } from '../engine/types';
import { useT } from '../i18n';

const H = 150;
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
  onScrub,
}: {
  model: ScenarioModel;
  result: SimulationResult;
  stepIndex: number;
  watchId?: string;
  ghost?: Array<[number, number]>;
  onScrub?: (time: number) => void;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const horizon = model.meta.horizon;
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const sx = (time: number) => PAD.left + (time / horizon) * innerW;
  const sy = (v: number) => PAD.top + (1 - v) * innerH;
  const shown = model.factors.filter((f) => f.pinnedToChart || f.id === watchId);
  // The watched line is drawn last, on top.
  shown.sort((a, b) => (a.id === watchId ? 1 : 0) - (b.id === watchId ? 1 : 0));
  const last = Math.min(stepIndex, result.times.length - 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((u) => Math.round(u * horizon));

  // Tip labels are pushed apart vertically so lines that end close together stay readable.
  const labelY = new Map<string, number>();
  if (last > 0) {
    const tips = shown
      .filter((f) => result.values[f.id])
      .map((f) => ({ id: f.id, y: sy(result.values[f.id][last]) + 3.5 }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < tips.length; i++) tips[i].y = Math.max(tips[i].y, tips[i - 1].y + 12);
    for (const tip of tips) labelY.set(tip.id, tip.y);
  }

  const scrub = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !onScrub) return;
    const u = (clientX - r.left - PAD.left) / innerW;
    onScrub(Math.max(0, Math.min(1, u)) * horizon);
  };

  return (
    <div ref={ref} className="w-full">
      <svg
        width={width}
        height={H}
        className="block touch-none"
        onPointerDown={(e) => {
          scrub(e.clientX);
          const move = (ev: PointerEvent) => scrub(ev.clientX);
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', () => window.removeEventListener('pointermove', move), { once: true });
        }}
        role="img"
        aria-label={t('run.chart.title')}
      >
        {[0, 0.5, 1].map((v) => (
          <line key={v} x1={PAD.left} x2={PAD.left + innerW} y1={sy(v)} y2={sy(v)} stroke="var(--color-border)" strokeWidth={1} />
        ))}
        <text x={PAD.left - 8} y={sy(1) + 4} textAnchor="end" fontSize={10} fill="var(--color-ink-faint)">
          {t('level.high')}
        </text>
        <text x={PAD.left - 8} y={sy(0) + 1} textAnchor="end" fontSize={10} fill="var(--color-ink-faint)">
          {t('level.low')}
        </text>
        {ticks.map((tick) => (
          <text key={tick} x={sx(tick)} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--color-ink-faint)" className="tabular">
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
            const series = result.values[f.id];
            if (!series) return null;
            const watched = f.id === watchId;
            const stride = Math.max(1, Math.floor(last / 240));
            const pts: string[] = [];
            for (let i = 0; i <= last; i += stride) pts.push(`${sx(result.times[i]).toFixed(1)},${sy(series[i]).toFixed(1)}`);
            pts.push(`${sx(result.times[last]).toFixed(1)},${sy(series[last]).toFixed(1)}`);
            const tipX = sx(result.times[last]);
            const tipY = sy(series[last]);
            return (
              <g key={f.id}>
                <polyline
                  points={pts.join(' ')}
                  fill="none"
                  stroke={watched ? 'var(--color-signature)' : 'var(--color-ink-faint)'}
                  strokeWidth={watched ? 2.5 : 1.5}
                  strokeLinejoin="round"
                />
                <circle cx={tipX} cy={tipY} r={watched ? 3.5 : 2.5} fill={watched ? 'var(--color-signature)' : 'var(--color-ink-faint)'} />
                <text
                  x={tipX + 6}
                  y={labelY.get(f.id) ?? tipY + 3.5}
                  fontSize={10.5}
                  fontWeight={watched ? 600 : 400}
                  fill={watched ? 'var(--color-ink)' : 'var(--color-ink-faint)'}
                >
                  {f.label.length > 16 ? `${f.label.slice(0, 15)}…` : f.label}
                </text>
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
      </svg>
    </div>
  );
}
