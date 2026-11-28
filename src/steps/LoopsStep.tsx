import { Lightbulb, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Canvas } from '../canvas/Canvas';
import { loopMarker } from '../canvas/geometry';
import { dominanceSegments } from '../engine/dominance';
import { engineFor } from '../engine/engine';
import type { DetectedArchetype, DetectedLoop, ScenarioModel } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { useStudio } from '../store/useStudio';

const LOOP_COLOR = { R: 'var(--loop-reinforcing)', B: 'var(--loop-balancing)' } as const;

type Focus = { kind: 'loop'; key: string } | { kind: 'archetype'; id: string } | null;

const unitKey = (timeUnit: string) => {
  const u = timeUnit.toLowerCase();
  return ['months', 'weeks', 'quarters', 'years'].includes(u) ? u : 'other';
};

export function LoopsStep() {
  const { t } = useT();
  const model = useStudio((s) => s.model);
  const engine = engineFor(model);
  const loops = useMemo(() => engine.loops(model), [engine, model]);
  const archetypes = useMemo(() => engine.archetypes(model, loops), [engine, model, loops]);
  const result = useMemo(() => engine.run(model, { loops }), [engine, model, loops]);
  const segments = useMemo(() => dominanceSegments(result), [result]);
  const [focus, setFocus] = useState<Focus>(null);

  const byKey = new Map(loops.map((l) => [l.key, l]));
  const active: Focus = focus ?? (loops[0] ? { kind: 'loop', key: loops[0].key } : null);
  const focusLoops: DetectedLoop[] =
    active?.kind === 'loop'
      ? [byKey.get(active.key)].filter((l): l is DetectedLoop => !!l)
      : active?.kind === 'archetype'
        ? Object.values(archetypes.find((a) => a.id === active.id)?.roles ?? {}).flatMap((k) => byKey.get(k) ?? [])
        : [];
  const highlight =
    focusLoops.length > 0
      ? {
          links: new Map(focusLoops.flatMap((l) => l.linkIds.map((id) => [id, LOOP_COLOR[l.type]] as const))),
          factors: new Set(focusLoops.flatMap((l) => l.factorIds)),
        }
      : undefined;
  const markers = loops.flatMap((l) => loopMarker(model, l) ?? []);

  if (model.factors.length === 0) {
    return (
      <div className="mx-auto max-w-[var(--measure)] px-5 py-12">
        <p className="m-0 text-lg text-fg-soft">{t('run.empty')}</p>
      </div>
    );
  }

  const nR = loops.filter((l) => l.type === 'R').length;
  const unit = unitKey(model.meta.timeUnit);

  return (
    <div className="flex h-full flex-col lg:flex-row">
      <div className="relative h-[45%] min-h-0 min-w-0 lg:h-auto lg:flex-1">
        <Canvas
          model={model}
          mode="run"
          selection={null}
          onSelect={() => undefined}
          fitKey={model.meta.id}
          highlight={highlight}
          markers={markers}
          activeMarker={active?.kind === 'loop' ? active.key : undefined}
          onMarkerClick={(key) => setFocus({ kind: 'loop', key })}
        />
      </div>

      <aside className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto border-t border-line bg-card p-4 lg:w-[23rem] lg:flex-none lg:border-l lg:border-t-0">
        <section className="flex flex-col gap-2">
          <h2 className="m-0 font-serif text-xl font-semibold tracking-tight">{t('steps.loops.label')}</h2>
          {loops.length === 0 ? (
            <p className="m-0 text-sm text-fg-soft">{t('loops.none')}</p>
          ) : (
            <p className="m-0 text-xs text-fg-faint">{t('loops.count', { n: loops.length, r: nR, b: loops.length - nR })}</p>
          )}
          <div className="flex flex-col gap-2">
            {loops.map((l) => (
              <LoopCard
                key={l.key}
                loop={l}
                model={model}
                selected={active?.kind === 'loop' && active.key === l.key}
                onSelect={() => setFocus({ kind: 'loop', key: l.key })}
              />
            ))}
          </div>
        </section>

        {loops.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-semibold">{t('loops.dominance.title')}</h3>
            <p className="m-0 text-xs text-fg-faint">{t('loops.dominance.hint')}</p>
            <div className="flex h-7 overflow-hidden rounded-md border border-line" role="img" aria-label={t('loops.dominance.title')}>
              {segments.map((seg, i) => {
                const loop = seg.key ? byKey.get(seg.key) : undefined;
                const share = (seg.to - seg.from) / model.meta.horizon;
                return (
                  <button
                    key={`${seg.key}-${i}`}
                    type="button"
                    title={`${loop?.code ?? t('loops.dominance.none')}: ${t('loops.dominance.period', { unit, from: Math.round(seg.from), to: Math.round(seg.to) })}`}
                    onClick={() => loop && setFocus({ kind: 'loop', key: loop.key })}
                    className="flex items-center justify-center overflow-hidden text-[11px] font-bold text-white"
                    style={{
                      width: `${Math.max(0, share) * 100}%`,
                      background: loop ? LOOP_COLOR[loop.type] : 'var(--color-paper-alt)',
                    }}
                  >
                    {share > 0.08 && loop?.code}
                  </button>
                );
              })}
            </div>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-xs text-fg-soft">
              {segments.map((seg, i) => {
                const loop = seg.key ? byKey.get(seg.key) : undefined;
                return (
                  <li key={`${seg.key}-l${i}`} className="tabular">
                    <span className="font-semibold" style={{ color: loop ? LOOP_COLOR[loop.type] : undefined }}>
                      {loop ? loop.label ? `${loop.code} ${loop.label}` : loop.code : t('loops.dominance.none')}
                    </span>
                    {'  '}
                    {t('loops.dominance.period', { unit, from: Math.round(seg.from), to: Math.round(seg.to) })}
                  </li>
                );
              })}
            </ul>
            <p className="m-0 text-xs font-semibold">{t('loops.dominance.shifts', { n: Math.max(0, segments.length - 1) })}</p>
          </section>
        )}

        {loops.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-semibold">{t('loops.archetypes.title')}</h3>
            <p className="m-0 text-xs text-fg-faint">{t('loops.archetypes.hint')}</p>
            {archetypes.length === 0 ? (
              <p className="m-0 text-sm text-fg-soft">{t('loops.archetypes.none')}</p>
            ) : (
              archetypes.map((a) => (
                <ArchetypeCard
                  key={a.id}
                  archetype={a}
                  byKey={byKey}
                  selected={active?.kind === 'archetype' && active.id === a.id}
                  onSelect={() => setFocus({ kind: 'archetype', id: a.id })}
                />
              ))
            )}
          </section>
        )}
      </aside>
    </div>
  );
}

function LoopBadge({ loop }: { loop: DetectedLoop }) {
  return (
    <span
      className="flex h-6 min-w-8 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-bold text-white"
      style={{ background: LOOP_COLOR[loop.type] }}
    >
      {loop.code}
    </span>
  );
}

/** One loop: its code and type, its chain of variables with each link's polarity, and when selected the explanation. */
function LoopCard({
  loop,
  model,
  selected,
  onSelect,
}: {
  loop: DetectedLoop;
  model: ScenarioModel;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t } = useT();
  const setLoopLabel = useStudio((s) => s.setLoopLabel);
  const label = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
  const links = loop.linkIds.map((id) => model.links.find((l) => l.id === id));

  return (
    <div
      className={[
        'rounded-[var(--radius-md)] border transition-colors',
        selected ? 'bg-canvas' : 'border-line hover:border-line-strong',
      ].join(' ')}
      style={selected ? { borderColor: LOOP_COLOR[loop.type] } : undefined}
    >
      <button type="button" onClick={onSelect} aria-pressed={selected} className="flex w-full flex-col gap-1.5 p-3 text-left">
        <span className="flex items-center gap-2">
          <LoopBadge loop={loop} />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{loop.label ?? t(`loops.type.${loop.type}` as MessageKey)}</span>
          {loop.hasDelay && (
            <span className="flex items-center gap-1 text-[11px] text-fg-faint" title={t('loops.delay')}>
              <Timer className="size-3.5" aria-hidden />
              {t('loops.delay')}
            </span>
          )}
        </span>
        <span className="text-xs leading-relaxed text-fg-soft">
          {loop.factorIds.map((id, i) => {
            const link = links[i];
            return (
              <span key={`${id}-${i}`}>
                {label(id)}
                <span className="whitespace-nowrap text-fg-faint">
                  {' '}
                  ({link?.polarity === -1 ? '−' : '+'}
                  {link && link.delay !== 'instant' ? ' ||' : ''}) →{' '}
                </span>
              </span>
            );
          })}
          {label(loop.factorIds[0])}
        </span>
      </button>
      {selected && (
        <div className="flex flex-col gap-2 border-t border-line px-3 pb-3 pt-2">
          {loop.label && <p className="m-0 text-xs font-semibold">{t(`loops.type.${loop.type}` as MessageKey)}</p>}
          <p className="m-0 text-xs text-fg-soft">{t(`loops.type.${loop.type}.explain` as MessageKey)}</p>
          {loop.hasDelay && <p className="m-0 text-xs text-fg-soft">{t('loops.delay.explain')}</p>}
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-fg-soft">{t('loops.name')}</span>
            <input
              key={`${loop.key}-${loop.label ?? ''}`}
              defaultValue={loop.label ?? ''}
              placeholder={t('loops.name.placeholder')}
              onBlur={(e) => (e.currentTarget.value.trim() || undefined) !== loop.label && setLoopLabel(loop.key, e.currentTarget.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="rounded-[var(--radius-md)] border border-line bg-card px-2.5 py-1.5 text-sm"
            />
          </label>
        </div>
      )}
    </div>
  );
}

function ArchetypeCard({
  archetype,
  byKey,
  selected,
  onSelect,
}: {
  archetype: DetectedArchetype;
  byKey: Map<string, DetectedLoop>;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t } = useT();
  const code = (key?: string) => {
    const l = key ? byKey.get(key) : undefined;
    return l ? (l.label ? `${l.code} (${l.label})` : l.code) : '';
  };
  const params = {
    r: code(archetype.roles.r),
    b: code(archetype.roles.b),
    fast: code(archetype.roles.fast),
    slow: code(archetype.roles.slow),
    side: code(archetype.roles.side) || 'none',
  };
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={[
        'flex flex-col gap-2 rounded-[var(--radius-md)] border p-3 text-left transition-colors',
        selected ? 'border-brand bg-canvas' : 'border-line hover:border-line-strong',
      ].join(' ')}
    >
      <span className="text-sm font-semibold">{t(`archetype.${archetype.type}.name` as MessageKey)}</span>
      <span className="text-xs leading-relaxed text-fg-soft">{t(`archetype.${archetype.type}.desc` as MessageKey, params)}</span>
      <span className="flex gap-2 rounded-[var(--radius-md)] bg-brand-soft p-2.5">
        <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-brand-strong" aria-hidden />
        <span className="flex flex-col gap-0.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-faint">{t('loops.leverage')}</span>
          <span className="text-xs font-semibold text-fg">{t(`archetype.${archetype.type}.question` as MessageKey, params)}</span>
        </span>
      </span>
    </button>
  );
}
