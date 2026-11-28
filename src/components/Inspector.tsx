import { CircleHelp, Lightbulb, Timer, Trash2, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { dominanceSegments } from '../engine/dominance';
import { engineFor } from '../engine/engine';
import type { CanvasNote, CausalLink, DetectedLoop, Factor, FactorRole, FactorTint, LinkDelay, LinkStrength } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { useReading } from '../lib/reading';
import { tintFill, tintLine, TINTS } from '../lib/tints';
import { useStudio } from '../store/useStudio';
import { Choice } from './Choice';
import { ModelPanel } from './ModelPanel';

const field = 'w-full rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg';

/**
 * The side panel of the Map step: edit the selected factor, arrow or loop, or frame the model. Every change is one
 * undo step. Whatever is clicked or focused in the panel is explained at its bottom (elements name their topic in
 * `data-help`, a key under `help.` in the catalogue).
 */
export function Inspector() {
  const { t } = useT();
  const selection = useStudio((s) => s.selection);
  const model = useStudio((s) => s.model);
  const select = useStudio((s) => s.select);
  const deleteFactor = useStudio((s) => s.deleteFactor);
  const deleteLink = useStudio((s) => s.deleteLink);
  const factor = selection?.kind === 'factor' ? model.factors.find((f) => f.id === selection.id) : undefined;
  const link = selection?.kind === 'link' ? model.links.find((l) => l.id === selection.id) : undefined;
  const loops = useMemo(() => engineFor(model).loops(model), [model]);
  const loop = selection?.kind === 'loop' ? loops.find((l) => l.key === selection.id) : undefined;
  const note = selection?.kind === 'note' ? model.notes?.find((n) => n.id === selection.id) : undefined;
  const deleteNote = useStudio((s) => s.deleteNote);
  // With nothing selected the panel frames the model itself; on small screens it then stays out of the way.
  const framing = !factor && !link && !loop && !note;
  const [help, setHelp] = useState<string | null>(null);
  useEffect(() => setHelp(null), [selection?.kind, selection?.id]);
  const pickHelp = (e: React.SyntheticEvent) => {
    const topic = (e.target as HTMLElement).closest<HTMLElement>('[data-help]')?.dataset.help;
    if (topic) setHelp(topic);
  };

  return (
    <aside
      data-ui
      className={[
        'absolute inset-y-0 right-0 z-10 w-[19rem] max-w-full flex-col border-l border-line bg-card shadow-[var(--shadow-lg)] lg:static lg:flex lg:shadow-none',
        framing ? 'hidden' : 'flex',
      ].join(' ')}
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="m-0 flex-1 truncate text-sm font-semibold">
          {factor
            ? t('inspector.factor.title')
            : link
              ? t('inspector.link.title')
              : loop
                ? t('inspector.loop.title')
                : note
                  ? t('inspector.note.title')
                  : t('frame.model.title')}
        </h2>
        {(factor || link || note) && (
          <button
            type="button"
            onClick={() => (factor ? deleteFactor(factor.id) : link ? deleteLink(link.id) : note && deleteNote(note.id))}
            title={t(factor ? 'inspector.factor.delete' : link ? 'inspector.link.delete' : 'inspector.note.delete')}
            aria-label={t(factor ? 'inspector.factor.delete' : link ? 'inspector.link.delete' : 'inspector.note.delete')}
            className="flex size-7 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-warn"
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        )}
        {!framing && (
          <button
            type="button"
            onClick={() => select(null)}
            title={t('inspector.close')}
            aria-label={t('inspector.close')}
            className="flex size-7 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4" onClickCapture={pickHelp} onFocusCapture={pickHelp}>
        {factor && <FactorPanel factor={factor} />}
        {link && <LinkPanel link={link} />}
        {loop && <LoopPanel loop={loop} loops={loops} />}
        {note && <NotePanel note={note} />}
        {framing && <ModelPanel />}
        {framing && <LoopOverview loops={loops} />}
      </div>
      <div className="max-h-[40%] shrink-0 overflow-y-auto border-t border-line bg-canvas-alt/60 px-4 py-3" aria-live="polite">
        {help ? (
          <>
            <p className="m-0 flex items-center gap-1.5 text-xs font-semibold text-fg">
              <CircleHelp className="size-3.5 shrink-0 text-brand" aria-hidden />
              {t(`help.${help}.title` as MessageKey)}
            </p>
            <p className="m-0 mt-1 text-xs leading-relaxed text-fg-soft">{t(`help.${help}` as MessageKey)}</p>
          </>
        ) : (
          <p className="m-0 text-xs leading-relaxed text-fg-faint">{t('map.hint')}</p>
        )}
      </div>
    </aside>
  );
}

function FactorPanel({ factor }: { factor: Factor }) {
  const { t } = useT();
  const reading = useReading();
  const update = useStudio((s) => s.updateFactor);
  return (
    <>
      <label data-help="factor.name" className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-fg-soft">{t('inspector.factor.name')}</span>
        {/* key: a new factor gets a fresh field, so the cursor lands in the right one */}
        <input
          key={`${factor.id}-${factor.label}`}
          className={field}
          defaultValue={factor.label}
          autoFocus={factor.label === t('canvas.newFactor')}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => e.currentTarget.value.trim() !== factor.label && update(factor.id, { label: e.currentTarget.value.trim() || factor.label })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      <Choice<FactorRole>
        vertical
        label={t('inspector.factor.role')}
        value={factor.role}
        onChange={(role) => update(factor.id, { role })}
        help="factor.role"
        options={[
          { value: 'dynamic', label: t('role.dynamic'), help: 'role.dynamic' },
          { value: 'lever', label: t('role.lever'), help: 'role.lever' },
          { value: 'external', label: t('role.external'), help: 'role.external' },
        ]}
      />
      <p className="-mt-3 m-0 text-xs text-fg-faint">{t(`role.${factor.role}.hint` as MessageKey)}</p>
      <TintPicker help="factor.tint" value={factor.tint} onChange={(tint) => update(factor.id, { tint })} />
      <label data-help="factor.start" className="flex flex-col gap-1.5">
        <span className="flex text-xs font-semibold text-fg-soft">
          <span className="flex-1">{t('inspector.factor.start')}</span>
          <span className="font-normal tabular">{reading(factor, factor.initial)}</span>
        </span>
        <input
          key={`${factor.id}-start-${factor.initial}`}
          type="range"
          min={5}
          max={95}
          step={5}
          defaultValue={Math.round(factor.initial * 100)}
          className="accent-[var(--color-signature)]"
          onPointerUp={(e) => update(factor.id, { initial: Number(e.currentTarget.value) / 100 })}
          onKeyUp={(e) => update(factor.id, { initial: Number(e.currentTarget.value) / 100 })}
        />
      </label>
      <Choice<-1 | 0 | 1>
        label={t('inspector.factor.indicator')}
        value={factor.desirability ?? 0}
        onChange={(desirability) => update(factor.id, { desirability })}
        help="factor.indicator"
        options={[
          { value: 0, label: t('indicator.none'), help: 'indicator.none' },
          { value: 1, label: t('indicator.higher'), help: 'indicator.higher' },
          { value: -1, label: t('indicator.lower'), help: 'indicator.lower' },
        ]}
      />
      <label data-help="factor.chart" className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={factor.pinnedToChart}
          onChange={(e) => update(factor.id, { pinnedToChart: e.currentTarget.checked })}
          className="size-4 accent-[var(--color-signature)]"
        />
        {t('inspector.factor.chart')}
      </label>
      <label data-help="factor.note" className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-fg-soft">{t('inspector.factor.note')}</span>
        <textarea
          key={`${factor.id}-note-${factor.note ?? ''}`}
          className={`${field} min-h-20 resize-y`}
          defaultValue={factor.note ?? ''}
          onBlur={(e) => (e.currentTarget.value || undefined) !== factor.note && update(factor.id, { note: e.currentTarget.value || undefined })}
        />
      </label>
    </>
  );
}

function LinkPanel({ link }: { link: CausalLink }) {
  const { t } = useT();
  const factors = useStudio((s) => s.model.factors);
  const update = useStudio((s) => s.updateLink);
  const a = factors.find((f) => f.id === link.source)?.label ?? '';
  const b = factors.find((f) => f.id === link.target)?.label ?? '';
  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="text-sm font-semibold">
          {a} <span className="text-fg-faint">→</span> {b}
        </div>
        <p className="m-0 rounded-[var(--radius-md)] bg-brand-soft px-3 py-2 text-sm text-fg">
          {t('inspector.link.sentence', {
            a,
            b,
            dir: link.polarity === 1 ? 'same' : 'opposite',
            strength: link.strength,
            delay: link.delay,
          })}
        </p>
      </div>
      <Choice<1 | -1>
        label={t('inspector.link.direction')}
        value={link.polarity}
        onChange={(polarity) => update(link.id, { polarity })}
        help="link.polarity"
        options={[
          { value: 1, label: <>+ {t('link.positive')}</>, help: 'link.positive' },
          { value: -1, label: <>{'−'} {t('link.negative')}</>, help: 'link.negative' },
        ]}
      />
      <p className="-mt-3 m-0 text-xs text-fg-faint">
        {link.polarity === 1 ? t('link.positive.hint') : t('link.negative.hint')}
      </p>
      <Choice<LinkStrength>
        label={t('inspector.link.strength')}
        value={link.strength}
        onChange={(strength) => update(link.id, { strength })}
        help="link.strength"
        options={[
          { value: 'gentle', label: t('link.weak') },
          { value: 'normal', label: t('link.moderate') },
          { value: 'strong', label: t('link.strong') },
        ]}
      />
      <Choice<LinkDelay>
        label={t('inspector.link.delay')}
        value={link.delay}
        onChange={(delay) => update(link.id, { delay })}
        help="link.delay"
        options={[
          { value: 'instant', label: t('link.instant'), help: 'link.instant' },
          { value: 'short', label: <>|| {t('link.short')}</>, help: 'link.short' },
          { value: 'long', label: <>||| {t('link.long')}</>, help: 'link.long' },
        ]}
      />
      <p data-help="link.ports" className="m-0 text-xs text-fg-faint">{t('inspector.link.reshape')}</p>
      {(link.sourcePort || link.targetPort) && (
        <button
          type="button"
          data-help="link.ports"
          onClick={() => update(link.id, { sourcePort: undefined, targetPort: undefined })}
          className="flex items-center gap-2 self-start rounded-md border border-line px-2.5 py-1.5 text-xs text-fg-soft hover:border-line-strong hover:text-fg"
        >
          <Wand2 className="size-3.5" aria-hidden />
          {t('inspector.link.autoPorts')}
        </button>
      )}
    </>
  );
}

/** The pastel swatches shared by variables and comment boxes. */
function TintPicker({ help, value, onChange }: { help: string; value: FactorTint | undefined; onChange: (tint: FactorTint) => void }) {
  const { t } = useT();
  return (
    <fieldset data-help={help} className="m-0 flex flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 text-xs font-semibold text-fg-soft">{t('inspector.factor.tint')}</legend>
      <div className="flex flex-wrap gap-1.5">
        {TINTS.map((tint) => {
          const chosen = (value ?? 'none') === tint;
          return (
            <button
              key={tint}
              type="button"
              aria-pressed={chosen}
              title={t(`tint.${tint}` as MessageKey)}
              aria-label={t(`tint.${tint}` as MessageKey)}
              onClick={() => !chosen && onChange(tint)}
              className={[
                'relative size-7 rounded-full border transition-transform hover:scale-110',
                chosen ? 'ring-2 ring-brand ring-offset-2 ring-offset-[var(--color-surface)]' : '',
                tint === 'none' ? 'border-dashed border-line-strong bg-card' : 'border-transparent',
              ].join(' ')}
              style={tint === 'none' ? undefined : { background: tintFill(tint), borderColor: tintLine(tint) }}
            >
              {tint === 'none' && <span className="absolute inset-x-1 top-1/2 h-px -rotate-45 bg-line-strong" aria-hidden />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** A comment box picked on the canvas: its colour, and how to write in it. */
function NotePanel({ note }: { note: CanvasNote }) {
  const { t } = useT();
  const update = useStudio((s) => s.updateNote);
  return (
    <>
      <TintPicker help="note.tint" value={note.tint} onChange={(tint) => update(note.id, { tint: tint === 'none' ? undefined : tint })} />
      <div data-help="note.markdown" className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-fg-soft">{t('inspector.note.markdown')}</span>
        <p className="m-0 text-xs text-fg-soft">{t('inspector.note.edit')}</p>
        <pre className="m-0 whitespace-pre-wrap rounded-[var(--radius-md)] bg-canvas-alt p-2.5 font-mono text-[11px] leading-relaxed text-fg-soft">
          {t('inspector.note.cheatsheet')}
        </pre>
      </div>
    </>
  );
}

const LOOP_COLOR = { R: 'var(--loop-reinforcing)', B: 'var(--loop-balancing)' } as const;

const unitKey = (timeUnit: string) => {
  const u = timeUnit.toLowerCase();
  return ['months', 'weeks', 'quarters', 'years'].includes(u) ? u : 'other';
};

function LoopBadge({ loop }: { loop: DetectedLoop }) {
  return (
    <span
      className="flex h-6 min-w-8 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-bold"
      style={{ background: LOOP_COLOR[loop.type], color: 'var(--on-loop)' }}
    >
      {loop.code}
    </span>
  );
}

/** In the framing view: every feedback loop and recognised archetype, one click away from its loop. */
function LoopOverview({ loops }: { loops: DetectedLoop[] }) {
  const { t } = useT();
  const model = useStudio((s) => s.model);
  const select = useStudio((s) => s.select);
  const archetypes = useMemo(() => engineFor(model).archetypes(model, loops), [model, loops]);
  if (model.factors.length === 0) return null;
  const nR = loops.filter((l) => l.type === 'R').length;
  return (
    <section className="flex flex-col gap-2 border-t border-line pt-4">
      <h3 className="m-0 text-sm font-semibold">{t('loops.overview.title')}</h3>
      {loops.length === 0 ? (
        <p className="m-0 text-xs text-fg-soft">{t('loops.none')}</p>
      ) : (
        <>
          <p className="m-0 text-xs text-fg-faint">
            {t('loops.count', { n: loops.length, r: nR, b: loops.length - nR })}. {t('loops.overview.hint')}
          </p>
          <div className="flex flex-col gap-1">
            {loops.map((l) => (
              <button
                key={l.key}
                type="button"
                data-help={`loop.${l.type}`}
                onClick={() => select({ kind: 'loop', id: l.key })}
                className="flex items-center gap-2 rounded-[var(--radius-md)] border border-line px-2 py-1.5 text-left text-sm hover:border-line-strong"
              >
                <LoopBadge loop={l} />
                <span className="min-w-0 flex-1 truncate">{l.label ?? t(`loops.type.${l.type}` as MessageKey)}</span>
                {l.hasDelay && <Timer className="size-3.5 shrink-0 text-fg-faint" aria-label={t('loops.delay')} />}
              </button>
            ))}
          </div>
        </>
      )}
      {archetypes.length > 0 && (
        <>
          <h3 className="m-0 mt-2 text-sm font-semibold">{t('loops.archetypes.title')}</h3>
          <p className="m-0 text-xs text-fg-faint">{t('loops.archetypes.hint')}</p>
          {archetypes.map((a) => {
            const first = Object.values(a.roles).find(Boolean);
            return (
              <button
                key={a.id}
                type="button"
                data-help="loop.archetype"
                onClick={() => first && select({ kind: 'loop', id: first })}
                className="flex flex-col gap-0.5 rounded-[var(--radius-md)] border border-line px-2.5 py-1.5 text-left hover:border-line-strong"
              >
                <span className="text-sm font-semibold">{t(`archetype.${a.type}.name` as MessageKey)}</span>
                <span className="text-xs text-fg-faint">
                  {Object.values(a.roles)
                    .flatMap((k) => loops.find((l) => l.key === k)?.code ?? [])
                    .join(', ')}
                </span>
              </button>
            );
          })}
        </>
      )}
    </section>
  );
}

/** A feedback loop picked on the canvas: what kind it is, its chain, a name, and the archetypes it is part of. */
function LoopPanel({ loop, loops }: { loop: DetectedLoop; loops: DetectedLoop[] }) {
  const { t } = useT();
  const model = useStudio((s) => s.model);
  const setLoopLabel = useStudio((s) => s.setLoopLabel);
  const archetypes = useMemo(
    () => engineFor(model).archetypes(model, loops).filter((a) => Object.values(a.roles).includes(loop.key)),
    [model, loops, loop.key],
  );
  const label = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
  const links = loop.linkIds.map((id) => model.links.find((l) => l.id === id));
  // When this loop drives the behaviour, in the baseline run (no pulses).
  const dominant = useMemo(() => {
    const engine = engineFor(model);
    return dominanceSegments(engine.run(model, { loops })).filter((seg) => seg.key === loop.key);
  }, [model, loops, loop.key]);
  const unit = unitKey(model.meta.timeUnit);
  const code = (key?: string) => {
    const l = key ? loops.find((x) => x.key === key) : undefined;
    return l ? (l.label ? `${l.code} (${l.label})` : l.code) : '';
  };
  return (
    <>
      <div data-help={`loop.${loop.type}`} className="flex items-center gap-2">
        <LoopBadge loop={loop} />
        <span className="text-sm font-semibold">{t(`loops.type.${loop.type}` as MessageKey)}</span>
        {loop.hasDelay && (
          <span className="ml-auto flex items-center gap-1 text-[11px] text-fg-faint">
            <Timer className="size-3.5" aria-hidden />
            {t('loops.delay')}
          </span>
        )}
      </div>
      <label data-help="loop.name" className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-fg-soft">{t('loops.name')}</span>
        <input
          key={`${loop.key}-${loop.label ?? ''}`}
          className={field}
          defaultValue={loop.label ?? ''}
          placeholder={t('loops.name.placeholder')}
          onBlur={(e) => (e.currentTarget.value.trim() || undefined) !== loop.label && setLoopLabel(loop.key, e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      <p data-help={`loop.${loop.type}`} className="m-0 text-sm leading-relaxed text-fg-soft">
        {loop.factorIds.map((id, i) => {
          const l = links[i];
          return (
            <span key={`${id}-${i}`}>
              {label(id)}
              <span className="whitespace-nowrap text-fg-faint">
                {' '}
                ({l?.polarity === -1 ? '−' : '+'}
                {l && l.delay !== 'instant' ? ' ||' : ''}) →{' '}
              </span>
            </span>
          );
        })}
        {label(loop.factorIds[0])}
      </p>
      <p className="m-0 text-xs text-fg-soft">{t(`loops.type.${loop.type}.explain` as MessageKey)}</p>
      {loop.hasDelay && <p className="m-0 text-xs text-fg-soft">{t('loops.delay.explain')}</p>}
      <div data-help="loop.dominance" className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-fg-soft">{t('loops.dominance.when')}</span>
        {dominant.length === 0 ? (
          <span className="text-xs text-fg-faint">{t('loops.dominance.never')}</span>
        ) : (
          <span className="flex flex-wrap gap-1">
            {dominant.map((seg) => (
              <span
                key={seg.from}
                className="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular"
                style={{ background: LOOP_COLOR[loop.type], color: 'var(--on-loop)' }}
              >
                {t('loops.dominance.period', { unit, from: Math.round(seg.from), to: Math.round(seg.to) })}
              </span>
            ))}
          </span>
        )}
      </div>
      {archetypes.map((a) => {
        const params = {
          r: code(a.roles.r),
          b: code(a.roles.b),
          fast: code(a.roles.fast),
          slow: code(a.roles.slow),
          side: code(a.roles.side) || 'none',
        };
        return (
          <div key={a.id} data-help="loop.archetype" className="flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-line p-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-faint">{t('loops.archetypes.title')}</span>
            <span className="text-sm font-semibold">{t(`archetype.${a.type}.name` as MessageKey)}</span>
            <span className="text-xs leading-relaxed text-fg-soft">{t(`archetype.${a.type}.desc` as MessageKey, params)}</span>
            <span className="flex gap-2 rounded-[var(--radius-md)] bg-brand-soft p-2.5">
              <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-brand-strong" aria-hidden />
              <span className="text-xs font-semibold text-fg">{t(`archetype.${a.type}.question` as MessageKey, params)}</span>
            </span>
          </div>
        );
      })}
    </>
  );
}
