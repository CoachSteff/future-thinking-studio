import { ArrowRight, MapPin, Plus, Radar as RadarIcon, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type DrivingForce, type Factor, type FactorTint, FORCE_KINDS, MAX_IMPACT, STEEP } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { forceTint, RADAR_R, radarMarks, sectorAngle } from '../lib/forces';
import { tintLine } from '../lib/tints';
import { useStudio } from '../store/useStudio';
import { TintPicker } from './TintPicker';

const field = 'w-full rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg placeholder:text-fg-faint';
const small = 'inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-xs text-fg-soft hover:border-line-strong hover:text-fg';

/**
 * A force's mark: a circle for a predetermined element, a diamond for a critical uncertainty, so kind is never colour
 * only. A coloured force (B-143) is filled with its colour's deeper shade and keeps an outline in the mark's own
 * colour (soft text, or brand when selected), so it stands out on the page in light and dark theme alike.
 */
function Mark({ kind, x, y, size, tint }: { kind: DrivingForce['kind']; x: number; y: number; size: number; tint?: FactorTint }) {
  const fill = tintLine(tint);
  const style = fill ? { fill, stroke: 'currentColor', strokeWidth: size / 4 } : undefined;
  return kind === 'predetermined' ? (
    <circle cx={x} cy={y} r={size} style={style} />
  ) : (
    <rect x={x - size * 0.9} y={y - size * 0.9} width={size * 1.8} height={size * 1.8} transform={`rotate(45 ${x} ${y})`} style={style} />
  );
}

/**
 * The driving forces of the question (B-117), on their own step (B-126): a large STEEP radar and, beside it from
 * 1024 px wide (stacked below that), a list to add and edit them. Selecting a force in either selects it in both;
 * the list is the keyboard path, the radar's marks answer a click or a tap. `footer` goes under the list.
 */
export function ForcesSection({ footer }: { footer?: ReactNode }) {
  const { t } = useT();
  const forces = useStudio((s) => s.model.forces) ?? [];
  const factors = useStudio((s) => s.model.factors);
  const { addForce, updateForce, deleteForce, placeForce } = useStudio.getState();
  const [selected, setSelected] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const label = (f: DrivingForce) => f.name.trim() || t('forces.unnamed');
  const kindLabel = (k: DrivingForce['kind']) => t(`forces.kind.${k}`);
  const catLabel = (c: DrivingForce['category']) => t(`forces.category.${c}` as MessageKey);
  const placed = (f: DrivingForce) => (f.factorId ? factors.find((x) => x.id === f.factorId) : undefined);

  const add = () => {
    const id = addForce();
    setSelected(id);
    setFresh(id);
  };

  return (
    <section data-forces data-help="frame.forces" className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
      <Radar forces={forces} factors={factors} selected={selected} onSelect={setSelected} label={label} kindLabel={kindLabel} catLabel={catLabel} />
      <div data-forces-list className="@container flex min-w-0 flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 className="m-0 flex-1 text-base font-semibold">{t('forces.title')}</h2>
          <button type="button" data-force-add className={small} onClick={add}>
            <Plus className="size-3.5" aria-hidden />
            {t('forces.add')}
          </button>
        </div>
        <p className="m-0 text-sm text-fg-soft">{t('forces.intro')}</p>
        <div className="flex min-w-0 flex-col gap-1">
          {forces.length === 0 && <p className="m-0 text-sm text-fg-faint">{t('forces.empty')}</p>}
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {forces.map((f) => {
              const open = f.id === selected;
              const variable = placed(f);
              const tint = forceTint(f, factors);
              return (
                <li key={f.id} data-force-row={f.id} data-force-tint={tint} className={`rounded-[var(--radius-md)] border ${open ? 'border-brand bg-canvas-alt/50' : 'border-line'}`}>
                  <button
                    type="button"
                    aria-expanded={open}
                    data-force-select
                    className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm"
                    onClick={() => setSelected(open ? null : f.id)}
                  >
                    <svg viewBox="-6 -6 12 12" className="size-3 shrink-0 fill-current text-fg-soft" aria-hidden>
                      <Mark kind={f.kind} x={0} y={0} size={f.kind === 'predetermined' ? 4.5 : 4} tint={tint} />
                    </svg>
                    <span className="min-w-0 flex-1 truncate" title={label(f)}>
                      {label(f)}
                    </span>
                    <span className="shrink-0 text-xs text-fg-faint">
                      {t(`forces.short.${f.category}` as MessageKey)} · {f.impact}
                    </span>
                    <span className="sr-only">
                      {catLabel(f.category)}, {kindLabel(f.kind)}, {t('forces.impact.value', { n: f.impact })}
                    </span>
                  </button>
                  {open && (
                    <div className="flex flex-col gap-2 border-t border-line px-2.5 pb-2.5 pt-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-fg-soft">{t('forces.field.name')}</span>
                        <input
                          key={`${f.id}-${f.name}`}
                          data-force-name
                          defaultValue={f.name}
                          placeholder={t('forces.field.name.placeholder')}
                          autoFocus={fresh === f.id}
                          className={field}
                          onBlur={(e) => {
                            setFresh(null);
                            if (e.currentTarget.value !== f.name) updateForce(f.id, { name: e.currentTarget.value.slice(0, 120) });
                          }}
                          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-fg-soft">{t('forces.field.category')}</span>
                        <select data-force-category className={field} value={f.category} onChange={(e) => updateForce(f.id, { category: e.currentTarget.value as DrivingForce['category'] })}>
                          {STEEP.map((c) => (
                            <option key={c} value={c}>
                              {catLabel(c)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="grid gap-2 @[28rem]:grid-cols-2">
                        <label className="flex min-w-0 flex-col gap-1">
                          <span className="text-xs font-semibold text-fg-soft">{t('forces.field.kind')}</span>
                          <select data-force-kind className={field} value={f.kind} onChange={(e) => updateForce(f.id, { kind: e.currentTarget.value as DrivingForce['kind'] })}>
                            {FORCE_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {kindLabel(k)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex min-w-0 flex-col gap-1">
                          <span className="text-xs font-semibold text-fg-soft">{t('forces.field.impact')}</span>
                          <select data-force-impact className={field} value={f.impact} onChange={(e) => updateForce(f.id, { impact: Number(e.currentTarget.value) })}>
                            {Array.from({ length: MAX_IMPACT }, (_, i) => i + 1).map((n) => (
                              <option key={n} value={n}>
                                {n === 1 ? t('forces.impact.1') : n === MAX_IMPACT ? t('forces.impact.5') : n}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <TintPicker help="force.tint" value={tint} onChange={(next) => updateForce(f.id, { tint: next })} />
                      {variable && (
                        <p data-force-placed className="m-0 text-xs text-fg-faint">
                          {t('forces.placed', { name: variable.label })}. {t('forces.tint.shared')}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" data-force-place={variable ? 'goto' : 'place'} className={small} onClick={() => placeForce(f.id)}>
                          {variable ? <ArrowRight className="size-3.5" aria-hidden /> : <MapPin className="size-3.5" aria-hidden />}
                          {t(variable ? 'forces.goto' : 'forces.place')}
                        </button>
                        <button
                          type="button"
                          data-force-delete
                          className={`${small} ml-auto hover:text-warn`}
                          onClick={() => {
                            deleteForce(f.id);
                            setSelected(null);
                          }}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                          {t('forces.delete')}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        {footer}
      </div>
    </section>
  );
}

/** One line in Your model: how many driving forces there are, opening their step. */
export function ForcesSummary() {
  const { t } = useT();
  const n = useStudio((s) => s.model.forces?.length ?? 0);
  const setStep = useStudio((s) => s.setStep);
  return (
    <button
      type="button"
      data-forces-summary={n}
      data-help="frame.forces"
      title={t('forces.open.title')}
      onClick={() => setStep('forces')}
      className="flex w-full items-center gap-2 rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-left text-sm text-fg hover:border-line-strong"
    >
      <RadarIcon className="size-4 shrink-0 text-fg-soft" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{t('forces.summary', { n })}</span>
      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-fg-soft">
        {t('forces.open')}
        <ArrowRight className="size-3.5" aria-hidden />
      </span>
    </button>
  );
}

/** The radar on its own, read only: the Presentation's driving-forces slide (B-129). */
export function ForcesRadar({ forces, factors }: { forces: DrivingForce[]; factors: Factor[] }) {
  const { t } = useT();
  return (
    <Radar
      forces={forces}
      factors={factors}
      selected={null}
      onSelect={() => undefined}
      label={(f) => f.name.trim() || t('forces.unnamed')}
      kindLabel={(k) => t(`forces.kind.${k}`)}
      catLabel={(c) => t(`forces.category.${c}` as MessageKey)}
    />
  );
}

/** The radar's width in CSS pixels from which its sectors carry their full names. */
const FULL_NAMES_FROM = 500;

function Radar({
  forces,
  factors,
  selected,
  onSelect,
  label,
  kindLabel,
  catLabel,
}: {
  forces: DrivingForce[];
  factors: Factor[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  label: (f: DrivingForce) => string;
  kindLabel: (k: DrivingForce['kind']) => string;
  catLabel: (c: DrivingForce['category']) => string;
}) {
  const { t } = useT();
  const R = RADAR_R;
  const edge = (i: number, r = R) => ({ x: Math.cos(sectorAngle(i)) * r, y: Math.sin(sectorAngle(i)) * r });
  const marks = radarMarks(forces);
  // Wide enough for the full sector names at a readable size (B-127); narrower, each sector gets its own
  // abbreviation (Economic and Environmental differ), explained in the legend below.
  const svg = useRef<SVGSVGElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const el = svg.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setFull(e.contentRect.width >= FULL_NAMES_FROM));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const halfW = full ? 182 : 136;
  const halfH = 124;
  return (
    <figure data-radar-names={full ? 'full' : 'short'} className="m-0 flex w-full flex-col items-center gap-2 lg:sticky lg:top-0">
      <svg
        ref={svg}
        data-forces-radar
        viewBox={`${-halfW} ${-halfH} ${2 * halfW} ${2 * halfH}`}
        className="w-full max-w-[32rem] touch-manipulation select-none lg:max-w-[44rem]"
        role="group"
        aria-label={t('forces.radar', { n: forces.length })}
      >
        {[R, R * 0.64, R * 0.28].map((r) => (
          <circle key={r} r={r} className="fill-none stroke-line" strokeWidth={1} />
        ))}
        {STEEP.map((c, i) => {
          const a = edge(i);
          const mid = (sectorAngle(i) + sectorAngle(i + 1)) / 2;
          const cos = Math.cos(mid);
          // Labels grow outward from the circle: to the right on the right, to the left on the left, down at the foot.
          return (
            <g key={c}>
              <line x1={0} y1={0} x2={a.x} y2={a.y} className="stroke-line" strokeWidth={1} />
              <text
                data-radar-label={c}
                x={cos * (R + 8)}
                y={Math.sin(mid) * (R + 8)}
                textAnchor={cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle'}
                dominantBaseline={Math.sin(mid) > 0.9 ? 'hanging' : 'central'}
                className={`fill-fg-soft font-semibold ${full ? 'text-[9px]' : 'text-[11px]'}`}
              >
                <title>{catLabel(c)}</title>
                {full ? catLabel(c) : t(`forces.short.${c}` as MessageKey)}
              </text>
            </g>
          );
        })}
        {marks.map(({ force, x, y }) => {
          const on = force.id === selected;
          const tint = forceTint(force, factors);
          return (
            <g
              key={force.id}
              role="button"
              tabIndex={-1}
              aria-pressed={on}
              aria-label={t('forces.mark', { name: label(force), category: catLabel(force.category), kind: kindLabel(force.kind), impact: force.impact })}
              data-force-mark={force.id}
              data-force-tint={tint}
              className={`cursor-pointer outline-none ${on ? 'fill-brand text-brand' : 'fill-fg-soft text-fg-soft hover:fill-fg hover:text-fg'}`}
              onClick={() => onSelect(on ? null : force.id)}
            >
              <title>{label(force)}</title>
              <circle cx={x} cy={y} r={18} className="fill-transparent" />
              {on && <circle cx={x} cy={y} r={10} className="fill-none stroke-brand" strokeWidth={2} />}
              <Mark kind={force.kind} x={x} y={y} size={on ? 6 : 5} tint={tint} />
            </g>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-xs text-fg-faint">
        {!full && (
          <>
            {STEEP.map((c) => (
              <span key={c} data-legend-sector={c}>
                <b className="font-semibold text-fg-soft">{t(`forces.short.${c}` as MessageKey)}</b> {catLabel(c)}
              </span>
            ))}
            <span className="basis-full" aria-hidden />
          </>
        )}
        {FORCE_KINDS.map((k) => (
          <span key={k} className="inline-flex items-center gap-1">
            <svg viewBox="-6 -6 12 12" className="size-2.5 fill-current" aria-hidden>
              <Mark kind={k} x={0} y={0} size={k === 'predetermined' ? 4.5 : 4} />
            </svg>
            {kindLabel(k)}
          </span>
        ))}
        <span>{t('forces.legend.centre')}</span>
      </figcaption>
    </figure>
  );
}
