import { ArrowRight, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { HelpBox, helpTarget } from '../components/HelpBox';
import { SidePanel } from '../components/SidePanel';
import { SignpostEditor } from '../components/Signposts';
import { ratingColor, ratingSymbol } from '../components/Sparkline';
import { TunnelCellCharts, TunnelChartDialog } from '../components/TunnelChart';
import { indicatorRanges } from '../engine/windtunnel';
import { engineFor } from '../engine/engine';
import { type CriticalUncertainty, type Factor, QUADRANTS, type Quadrant, type ScenarioMatrix } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { scaleOf } from '../engine/quantity';
import { axisCandidates } from '../lib/forces';
import { useReading } from '../lib/reading';
import { useSlider } from '../lib/useSlider';
import { useStudio } from '../store/useStudio';

const field = 'w-full rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg';
export const primaryButton =
  'inline-flex items-center gap-1.5 self-start rounded-full bg-brand px-4 py-1.5 text-sm font-bold text-white transition-colors hover:bg-fg hover:text-canvas disabled:opacity-40';

// The narrative grows with its text, so a phone shows all of it (B-101). `field-sizing: content` does that in
// the browser; where it is missing, the field takes its scrollHeight on mount and on every input.
const fieldSizing = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content');
function fitNarrative(e: HTMLTextAreaElement | null) {
  if (!e || fieldSizing) return;
  e.style.height = 'auto';
  e.style.height = `${e.scrollHeight}px`;
}

/** The scenario matrix: two critical uncertainties on exogenous variables, four scenarios. */
export function ScenariosStep() {
  const { t } = useT();
  const model = useStudio((s) => s.model);
  const patchModel = useStudio((s) => s.patchModel);
  const setStep = useStudio((s) => s.setStep);
  // Exogenous variables placed from critical uncertainties come first (B-117).
  const candidates = axisCandidates(model);
  const exo = candidates.map((c) => c.factor);
  const fromUncertainty = new Set(candidates.filter((c) => c.uncertainty).map((c) => c.factor.id));
  const m = model.scenarioMatrix;
  const tunnel = useMemo(() => engineFor(model).windtunnel(model), [model]);
  const ranges = useMemo(() => (tunnel ? indicatorRanges(tunnel.cells, tunnel.indicatorIds) : {}), [tunnel]);
  const [large, setLarge] = useState<Quadrant | null>(null);
  // The help box explains the axis or scenario last clicked or focused, else the step.
  const [help, setHelp] = useState<string | null>(null);
  const pickHelp = (e: React.SyntheticEvent) => setHelp(helpTarget(e) ?? null);

  if (!m) {
    if (exo.length < 2) {
      return (
        <div className="mx-auto flex max-w-[var(--measure)] flex-col gap-4 px-5 py-10">
          <p className="m-0 text-fg-soft">{t('futures.needExo', { n: exo.length })}</p>
          <button type="button" className={primaryButton} onClick={() => setStep('map')}>
            {t('futures.toMap')}
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      );
    }
    return <MatrixSetup exo={exo} fromUncertainty={fromUncertainty} onCreate={(scenarioMatrix) => patchModel({ scenarioMatrix })} />;
  }

  const strategy = model.scenarios[0];
  const setMatrix = (next: ScenarioMatrix) => patchModel({ scenarioMatrix: next });
  const label = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
  const pole = (axis: 'x' | 'y', q: Quadrant) => {
    const high = axis === 'x' ? q === 'q2' || q === 'q4' : q === 'q1' || q === 'q2';
    return high ? m[axis].highLabel : m[axis].lowLabel;
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:flex-row lg:overflow-hidden" onClickCapture={pickHelp} onFocusCapture={pickHelp}>
      <div className="px-5 py-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="@container mx-auto flex max-w-4xl flex-col gap-4">
          <p className="m-0 text-sm text-fg-soft">{t('futures.note')}</p>
          {/* A phone has no room for the 2x2: the cards stack and each names its own poles. */}
          <div className="grid grid-cols-1 gap-3 @lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="row-span-2 hidden flex-col items-center justify-between py-1 text-xs text-fg-soft @lg:flex">
              <span className="font-semibold">{m.y.highLabel}</span>
              <span className="rotate-180 font-semibold text-fg [writing-mode:vertical-rl]">{label(m.y.factorId)}</span>
              <span className="font-semibold">{m.y.lowLabel}</span>
            </div>
            {QUADRANTS.map((q, i) => {
              const cell = tunnel?.cells.find((c) => c.quadrant === q && c.strategyId === strategy?.id);
              return (
                <div key={q} data-help="scenario.quadrant" className="flex min-w-0 flex-col gap-2 rounded-[var(--radius-lg)] border border-line bg-card p-4 shadow-[var(--shadow-sm)]">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-strong">Q{i + 1}</span>
                    <span className="min-w-0 text-[11px] text-fg-faint @lg:truncate">
                      {label(m.y.factorId)}: {pole('y', q)} · {label(m.x.factorId)}: {pole('x', q)}
                    </span>
                  </div>
                  <input
                    key={`${q}-name-${m.scenarios[q].name}`}
                    defaultValue={m.scenarios[q].name}
                    placeholder={t('futures.name.placeholder')}
                    onBlur={(e) =>
                      e.currentTarget.value !== m.scenarios[q].name &&
                      setMatrix({ ...m, scenarios: { ...m.scenarios, [q]: { ...m.scenarios[q], name: e.currentTarget.value } } })
                    }
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    className="w-full border-0 bg-transparent p-0 font-serif text-lg font-semibold tracking-tight text-fg outline-none placeholder:text-fg-faint"
                  />
                  <textarea
                    key={`${q}-narrative-${m.scenarios[q].narrative}`}
                    defaultValue={m.scenarios[q].narrative}
                    placeholder={t('futures.narrative.placeholder')}
                    rows={3}
                    ref={fitNarrative}
                    onInput={(e) => fitNarrative(e.currentTarget)}
                    onBlur={(e) =>
                      e.currentTarget.value !== m.scenarios[q].narrative &&
                      setMatrix({ ...m, scenarios: { ...m.scenarios, [q]: { ...m.scenarios[q], narrative: e.currentTarget.value } } })
                    }
                    className="min-h-[3lh] w-full resize-none border-0 bg-transparent p-0 text-sm text-fg-soft outline-none [field-sizing:content] placeholder:text-fg-faint"
                  />
                  <SignpostEditor
                    signposts={m.scenarios[q].signposts}
                    factors={model.factors}
                    onChange={(signposts) =>
                      setMatrix({ ...m, scenarios: { ...m.scenarios, [q]: { ...m.scenarios[q], signposts: signposts.length ? signposts : undefined } } })
                    }
                  />
                  {cell && strategy && tunnel && (
                    <div className="mt-auto flex items-center gap-3 border-t border-line pt-2">
                      <div className="min-w-0 flex-1">
                        <TunnelCellCharts
                          model={model}
                          cell={cell}
                          ids={tunnel.indicatorIds}
                          ranges={ranges}
                          strategy={strategy.name}
                          scenario={m.scenarios[q].name || `Q${i + 1}`}
                          onOpen={() => setLarge(q)}
                        />
                      </div>
                      <span className="text-right">
                        <span className="block text-sm font-bold tabular" style={{ color: ratingColor(cell.rating) }}>
                          {ratingSymbol(cell.rating)}
                        </span>
                        <span className="block max-w-28 truncate text-[10px] text-fg-faint">{t('futures.under', { strategy: strategy.name })}</span>
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="hidden @lg:block" />
            <div className="col-span-2 hidden items-center justify-between text-xs text-fg-soft @lg:flex">
              <span className="font-semibold">{m.x.lowLabel}</span>
              <span className="font-semibold text-fg">{label(m.x.factorId)}</span>
              <span className="font-semibold">{m.x.highLabel}</span>
            </div>
          </div>
          {large && tunnel && strategy && (
            <TunnelChartDialog
              model={model}
              tunnel={tunnel}
              quadrant={large}
              strategyId={strategy.id}
              scenario={m.scenarios[large].name || `Q${QUADRANTS.indexOf(large) + 1}`}
              onClose={() => setLarge(null)}
            />
          )}
        </div>
      </div>

      <SidePanel title={t('futures.panel')}>
        <div className="flex flex-col gap-5 p-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          <AxisEditor title={t('futures.axis.x')} axis={m.x} exo={exo} fromUncertainty={fromUncertainty} onChange={(x) => setMatrix({ ...m, x })} />
          <AxisEditor title={t('futures.axis.y')} axis={m.y} exo={exo} fromUncertainty={fromUncertainty} onChange={(y) => setMatrix({ ...m, y })} />
          <button
            type="button"
            onClick={() => patchModel({ scenarioMatrix: undefined })}
            className="flex items-center gap-2 self-start rounded-md px-2 py-1.5 text-sm text-fg-soft hover:bg-canvas-alt hover:text-warn"
          >
            <Trash2 className="size-4" aria-hidden />
            {t('futures.delete')}
          </button>
        </div>
        <HelpBox topic={help ?? 'step.futures'} className="shrink-0 lg:max-h-[40%]" />
      </SidePanel>
    </div>
  );
}

/** The exogenous variables as options, those from critical uncertainties in a group of their own above the rest. */
function ExoOptions({ exo, fromUncertainty }: { exo: Factor[]; fromUncertainty: Set<string> }) {
  const { t } = useT();
  const options = (list: Factor[]) =>
    list.map((f) => (
      <option key={f.id} value={f.id}>
        {f.label}
      </option>
    ));
  if (fromUncertainty.size === 0) return <>{options(exo)}</>;
  const others = exo.filter((f) => !fromUncertainty.has(f.id));
  return (
    <>
      <optgroup label={t('futures.axis.fromUncertainties')}>{options(exo.filter((f) => fromUncertainty.has(f.id)))}</optgroup>
      {others.length > 0 && <optgroup label={t('futures.axis.others')}>{options(others)}</optgroup>}
    </>
  );
}

function MatrixSetup({ exo, fromUncertainty, onCreate }: { exo: Factor[]; fromUncertainty: Set<string>; onCreate: (m: ScenarioMatrix) => void }) {
  const { t } = useT();
  const [x, setX] = useState(exo[0].id);
  const [y, setY] = useState(exo[1].id);
  const axis = (factorId: string): CriticalUncertainty => {
    const scale = scaleOf(exo.find((f) => f.id === factorId)!);
    return { factorId, lowLabel: t('level.low'), highLabel: t('level.high'), low: 0.2 * scale, high: 0.8 * scale };
  };
  const empty = { name: '', narrative: '' };
  return (
    <div className="mx-auto flex max-w-[var(--measure)] flex-col gap-4 px-5 py-10">
      <h2 className="m-0 font-serif text-2xl font-semibold tracking-tight">{t('futures.setup.title')}</h2>
      <p className="m-0 text-fg-soft">{t('futures.setup.body')}</p>
      {(
        [
          ['futures.axis.x', x, setX],
          ['futures.axis.y', y, setY],
        ] as const
      ).map(([key, value, set]) => (
        <label key={key} className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-fg-soft">{t(key)}</span>
          <select className={field} value={value} onChange={(e) => set(e.currentTarget.value)}>
            <ExoOptions exo={exo} fromUncertainty={fromUncertainty} />
          </select>
        </label>
      ))}
      <button
        type="button"
        className={primaryButton}
        disabled={x === y}
        onClick={() => onCreate({ x: axis(x), y: axis(y), scenarios: { q1: empty, q2: empty, q3: empty, q4: empty } })}
      >
        {t('futures.create')}
      </button>
    </div>
  );
}

function AxisEditor({
  title,
  axis,
  exo,
  fromUncertainty,
  onChange,
}: {
  title: string;
  axis: CriticalUncertainty;
  exo: Factor[];
  fromUncertainty: Set<string>;
  onChange: (axis: CriticalUncertainty) => void;
}) {
  const { t } = useT();
  const factor = exo.find((f) => f.id === axis.factorId);
  const text = (key: 'lowLabel' | 'highLabel', labelKey: MessageKey) => (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-fg-soft">{t(labelKey)}</span>
      <input
        key={`${key}-${axis[key]}`}
        className={field}
        defaultValue={axis[key]}
        onBlur={(e) => e.currentTarget.value !== axis[key] && onChange({ ...axis, [key]: e.currentTarget.value })}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  );
  return (
    <section data-help="scenario.axis" className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-semibold">{title}</h3>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-fg-soft">{t('futures.axis.variable')}</span>
        <select className={field} value={axis.factorId} onChange={(e) => onChange({ ...axis, factorId: e.currentTarget.value })}>
          <ExoOptions exo={exo} fromUncertainty={fromUncertainty} />
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        {text('lowLabel', 'futures.axis.lowLabel')}
        {text('highLabel', 'futures.axis.highLabel')}
      </div>
      <PoleSlider label={t('futures.axis.low')} factor={factor} value={axis.low} onCommit={(low) => onChange({ ...axis, low })} />
      <PoleSlider label={t('futures.axis.high')} factor={factor} value={axis.high} onCommit={(high) => onChange({ ...axis, high })} />
    </section>
  );
}

function PoleSlider({ label, factor, value, onCommit }: { label: string; factor?: Factor; value: number; onCommit: (v: number) => void }) {
  const reading = useReading();
  const slider = useSlider(value, onCommit, factor ? scaleOf(factor) : 100);
  return (
    <label className="flex flex-col gap-1">
      <span className="flex text-xs font-semibold text-fg-soft">
        <span className="flex-1">{label}</span>
        <span className="font-normal">{factor ? reading(factor, slider.draft) : ''}</span>
      </span>
      <input type="range" min={5} max={95} step={5} className="accent-[var(--color-signature)]" {...slider.props} />
    </label>
  );
}
