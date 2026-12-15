import { ArrowRight, CircleHelp, Plus, ShieldAlert, ShieldCheck, ShieldX, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { HelpBox, helpTarget } from '../components/HelpBox';
import { SidePanel } from '../components/SidePanel';
import { ratingColor, ratingSymbol } from '../components/Sparkline';
import { TunnelCellCharts, TunnelChartDialog } from '../components/TunnelChart';
import { engineFor } from '../engine/engine';
import { indicatorRanges, type Robustness } from '../engine/windtunnel';
import { type Factor, type Quadrant, QUADRANTS, type Scenario } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { scaleOf } from '../engine/quantity';
import { useShortLandscape } from '../lib/touch';
import { useReading } from '../lib/reading';
import { useSlider } from '../lib/useSlider';
import { useStudio } from '../store/useStudio';
import { primaryButton } from './ScenariosStep';

const MAX_STRATEGIES = 4;

const ROBUST: Record<Robustness, { icon: typeof ShieldCheck; color: string }> = {
  robust: { icon: ShieldCheck, color: 'var(--rating-good)' },
  fragile: { icon: ShieldAlert, color: 'var(--color-ink-soft)' },
  'not-robust': { icon: ShieldX, color: 'var(--rating-bad)' },
};

/** Wind tunnelling: every strategy against every scenario, rated on the standard ++ to -- scale. */
export function WindTunnelStep() {
  const { t } = useT();
  const model = useStudio((s) => s.model);
  const patchModel = useStudio((s) => s.patchModel);
  const setStep = useStudio((s) => s.setStep);
  const tunnel = useMemo(() => engineFor(model).windtunnel(model), [model]);
  const ranges = useMemo(() => (tunnel ? indicatorRanges(tunnel.cells, tunnel.indicatorIds) : {}), [tunnel]);
  const [large, setLarge] = useState<{ quadrant: Quadrant; strategyId: string } | null>(null);
  const m = model.scenarioMatrix;
  const levers = model.factors.filter((f) => f.role === 'lever');
  // The help box explains the strategy, scenario or indicators last clicked or focused, else the step.
  const [help, setHelp] = useState<string | null>(null);
  const pickHelp = (e: React.SyntheticEvent) => setHelp(helpTarget(e) ?? null);
  // A phone on its side has no room for the help under the strategies: it starts folded to a strip beside them.
  const short = useShortLandscape();
  const [helpOpen, setHelpOpen] = useState(false);
  const fold = short ? { collapsed: !helpOpen, onCollapsedChange: (c: boolean) => setHelpOpen(!c) } : {};

  if (!m) {
    return (
      <Notice text={t('tunnel.needMatrix')} action={t('tunnel.toFutures')} onAction={() => setStep('futures')} />
    );
  }
  if (!tunnel) {
    return <Notice text={t('tunnel.needIndicators')} action={t('futures.toMap')} onAction={() => setStep('map')} />;
  }

  const setStrategies = (scenarios: Scenario[]) => patchModel({ scenarios });
  const update = (id: string, patch: Partial<Scenario>) =>
    setStrategies(model.scenarios.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const indicatorNames = tunnel.indicatorIds
    .map((id) => {
      const f = model.factors.find((x) => x.id === id);
      return f ? `${f.label} (${t(f.desirability === -1 ? 'indicator.lower' : 'indicator.higher').toLowerCase()})` : id;
    })
    .join(', ');

  return (
    <div className="short-row flex h-full flex-col lg:flex-row" onClickCapture={pickHelp} onFocusCapture={pickHelp}>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 short-land:py-3">
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          <section className="flex flex-col gap-3 short-land:flex-row">
            <div className="flex items-end gap-3 short-land:w-40 short-land:shrink-0 short-land:flex-col short-land:items-start">
              <div className="flex-1 short-land:flex-none">
                <h2 className="m-0 font-serif text-xl font-semibold tracking-tight">{t('tunnel.strategies')}</h2>
                <p className="m-0 text-sm text-fg-soft">{t('tunnel.strategies.hint')}</p>
              </div>
              <button
                type="button"
                disabled={model.scenarios.length >= MAX_STRATEGIES}
                onClick={() =>
                  setStrategies([
                    ...model.scenarios,
                    {
                      id: `s-${Date.now().toString(36)}`,
                      name: t('tunnel.strategy.new'),
                      colorIndex: model.scenarios.length,
                      overrides: structuredClone(model.scenarios[0]?.overrides ?? {}),
                    },
                  ])
                }
                className="flex items-center gap-1.5 rounded-md border border-line bg-card px-2.5 py-1 text-xs font-semibold hover:bg-canvas-alt disabled:opacity-40"
              >
                <Plus className="size-3.5 text-brand" aria-hidden />
                {t('tunnel.strategy.add')}
              </button>
            </div>
            {levers.length === 0 && <p className="m-0 text-sm text-warn">{t('tunnel.noLevers')}</p>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {model.scenarios.map((s) => (
                <div key={s.id} data-help="item.strategy" className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-line bg-card p-3 shadow-[var(--shadow-sm)]">
                  <input
                    key={`${s.id}-${s.name}`}
                    aria-label={t('tunnel.strategy.name')}
                    defaultValue={s.name}
                    onBlur={(e) => e.currentTarget.value.trim() && e.currentTarget.value !== s.name && update(s.id, { name: e.currentTarget.value.trim() })}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    className="w-full border-0 bg-transparent p-0 text-sm font-semibold text-fg outline-none"
                  />
                  <textarea
                    key={`${s.id}-d-${s.description ?? ''}`}
                    aria-label={t('tunnel.strategy.description')}
                    placeholder={t('tunnel.strategy.description')}
                    defaultValue={s.description ?? ''}
                    rows={2}
                    onBlur={(e) => (e.currentTarget.value || undefined) !== s.description && update(s.id, { description: e.currentTarget.value || undefined })}
                    className="w-full resize-none border-0 bg-transparent p-0 text-xs text-fg-soft outline-none placeholder:text-fg-faint"
                  />
                  {levers.map((f) => (
                    <LeverSlider
                      key={f.id}
                      factor={f}
                      value={s.overrides[f.id]?.initial ?? f.initial}
                      onCommit={(v) => update(s.id, { overrides: { ...s.overrides, [f.id]: { ...s.overrides[f.id], initial: v } } })}
                    />
                  ))}
                  {model.scenarios.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setStrategies(model.scenarios.filter((x) => x.id !== s.id))}
                      className="mt-1 flex items-center gap-1.5 self-start text-xs text-fg-faint hover:text-warn"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                      {t('tunnel.strategy.delete')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="overflow-x-auto">
            <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className="border-b-2 border-line p-2 text-left text-xs font-semibold text-fg-soft">{t('tunnel.table.scenario')}</th>
                  {model.scenarios.map((s) => (
                    <th key={s.id} data-help="item.strategy" className="border-b-2 border-line p-2 text-left text-xs font-semibold">
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {QUADRANTS.map((q, i) => (
                  <tr key={q}>
                    <td data-help="scenario.quadrant" className="border-b border-line p-2 align-top">
                      <span className="mr-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand-strong">Q{i + 1}</span>
                      <span className="font-semibold">{m.scenarios[q].name || `Q${i + 1}`}</span>
                    </td>
                    {model.scenarios.map((s) => {
                      const cell = tunnel.cells.find((c) => c.quadrant === q && c.strategyId === s.id);
                      if (!cell) return <td key={s.id} />;
                      const color = ratingColor(cell.rating);
                      return (
                        <td key={s.id} className="border-b border-line p-2 align-top">
                          <div className="flex items-center gap-2">
                            <span className="w-7 text-base font-bold tabular" style={{ color }}>
                              {ratingSymbol(cell.rating)}
                            </span>
                            <span className="min-w-0 flex-1 text-xs text-fg-soft">{t(`rating.${cell.rating}` as MessageKey)}</span>
                          </div>
                          <div className="mt-1">
                            <TunnelCellCharts
                              model={model}
                              cell={cell}
                              ids={tunnel.indicatorIds}
                              ranges={ranges}
                              strategy={s.name}
                              scenario={m.scenarios[q].name || `Q${i + 1}`}
                              onOpen={() => setLarge({ quadrant: q, strategyId: s.id })}
                            />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="p-2 text-xs font-semibold text-fg-soft">{t('tunnel.table.robustness')}</td>
                  {model.scenarios.map((s) => {
                    const verdict = tunnel.robustness[s.id];
                    const { icon: Icon, color } = ROBUST[verdict];
                    return (
                      <td key={s.id} className="p-2">
                        <span className="flex items-center gap-1.5 text-sm font-bold" style={{ color }}>
                          <Icon className="size-4" aria-hidden />
                          {t(`robust.${verdict}` as MessageKey)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </section>

          <section data-help="factor.indicator" className="flex flex-col gap-1 text-xs text-fg-faint">
            <p className="m-0">{t('tunnel.indicators', { list: indicatorNames })}</p>
            <p className="m-0">{t('tunnel.chart.hint')}</p>
            <p className="m-0">{t('tunnel.method')}</p>
          </section>
          {large && (
            <TunnelChartDialog
              model={model}
              tunnel={tunnel}
              quadrant={large.quadrant}
              strategyId={large.strategyId}
              scenario={m.scenarios[large.quadrant].name || `Q${QUADRANTS.indexOf(large.quadrant) + 1}`}
              onClose={() => setLarge(null)}
            />
          )}
        </div>
      </div>
      <SidePanel title={t('tunnel.panel')} icon={CircleHelp} className="shrink-0" {...fold}>
        <HelpBox topic={help ?? 'step.stress'} className="border-t-0 lg:flex-1" />
      </SidePanel>
    </div>
  );
}

function Notice({ text, action, onAction }: { text: string; action: string; onAction: () => void }) {
  return (
    <div className="mx-auto flex max-w-[var(--measure)] flex-col gap-4 px-5 py-10">
      <p className="m-0 text-fg-soft">{text}</p>
      <button type="button" className={primaryButton} onClick={onAction}>
        {action}
        <ArrowRight className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

function LeverSlider({ factor, value, onCommit }: { factor: Factor; value: number; onCommit: (v: number) => void }) {
  const reading = useReading();
  const slider = useSlider(value, onCommit, scaleOf(factor));
  return (
    <label className="flex flex-col gap-0.5">
      <span className="flex text-[11px] text-fg-soft">
        <span className="flex-1 truncate font-semibold">{factor.label}</span>
        <span>{reading(factor, slider.draft)}</span>
      </span>
      <input type="range" min={5} max={95} step={5} className="accent-[var(--color-signature)]" {...slider.props} />
    </label>
  );
}
