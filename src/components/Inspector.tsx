import { Lightbulb, Maximize2, SlidersHorizontal, Timer, Trash2, Wand2, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dominanceSegments } from '../engine/dominance';
import { engineFor } from '../engine/engine';
import { bindFormula, FUNCTIONS, insertFormulaName, isFormulaError, parseFormula, writeLookupPoints } from '../engine/formula';
import { scaleOf } from '../engine/quantity';
import { lacksSeries } from '../engine/series';
import { AUX_RATE, DELAY_TIME, INDEX_TOP, isIndex, kindOf, LEVEL_RATE, paceOf, STOCK_RATE } from '../engine/stockflow';
import type { CanvasNote, CausalLink, DetectedLoop, Factor, FactorKind, FactorRole, FactorTint, LinkDelay, LinkStrength } from '../engine/types';
import { ARCHETYPE_ROLES } from '../engine/types';
import { type MessageKey, useT } from '../i18n';
import { useBehaviourMemo, useLoops } from '../lib/modelKeys';
import { polaritySymbol, usePreferences } from '../lib/preferences';
import { exactReading } from '../lib/reading';
import { useSlider } from '../lib/useSlider';
import { pillStyle, tintFill, tintLine, TINTS } from '../lib/tints';
import { factorForName, formulaNameSpans } from '../lib/formulaPills';
import { useStudio } from '../store/useStudio';
import { getEdition } from '../edition';
import { useCoarsePointer } from '../lib/touch';
import { Choice } from './Choice';
import { selectionTopic } from '../lib/help';
import { HelpBox, helpTarget } from './HelpBox';
import { FxToggle, NumberField } from './FxFields';
import { ModelPanel } from './ModelPanel';
import { CollapsedPanel, PanelCollapseButton } from './SidePanel';
import { ChartDialog } from './ChartDialog';
import { FormulaPalette, insertSnippet } from './FormulaPalette';
import { LookupCurve } from './LookupCurve';

const field = 'w-full rounded-[var(--radius-md)] border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg';

/**
 * The side panel of the Map step: edit the selected factor, arrow or loop, or frame the model. Every change is one
 * undo step. Its bottom explains what is selected, or the step when nothing is; whatever is clicked or focused in
 * the panel takes over (elements name their topic in `data-help`, a key under `help.` in the catalogue). On wide screens it folds to a narrow strip, like the hosted
 * assistant's, and stays folded (remembered in the browser) until it is opened again; the strip names what is selected.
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
  const loops = useLoops(model);
  const loop = selection?.kind === 'loop' ? loops.find((l) => l.key === selection.id) : undefined;
  const note = selection?.kind === 'note' ? model.notes?.find((n) => n.id === selection.id) : undefined;
  const deleteNote = useStudio((s) => s.deleteNote);
  // With nothing selected the panel frames the model itself; on small screens it then stays out of the way.
  const framing = !factor && !link && !loop && !note;
  // Below the wide layout the model's own panel opens on request, so the canvas keeps the room.
  const [framingOpen, setFramingOpen] = useState(false);
  const touch = useCoarsePointer();
  const [help, setHelp] = useState<string | null>(null);
  useEffect(() => setHelp(null), [selection?.kind, selection?.id]);
  const pickHelp = (e: React.SyntheticEvent) => {
    const topic = helpTarget(e);
    if (topic) setHelp(topic);
  };
  // What the help box explains: the field last clicked in the panel, else what is selected, else the step.
  const topic = help ?? selectionTopic(model, selection, loops) ?? 'step.map';
  const collapsed = usePreferences((s) => s.inspectorCollapsed);
  // A swipe down on the sheet's handle or header closes it, as on a phone's own sheets.
  const swipeFrom = useRef<{ id: number; y: number } | null>(null);
  const swipe = {
    onPointerDown: (e: React.PointerEvent) => {
      if (window.matchMedia('(width >= 64rem)').matches || (e.target as HTMLElement).closest('button')) return;
      swipeFrom.current = { id: e.pointerId, y: e.clientY };
    },
    onPointerUp: (e: React.PointerEvent) => {
      const from = swipeFrom.current;
      swipeFrom.current = null;
      if (from?.id === e.pointerId && e.clientY - from.y > 40) select(null);
    },
    onPointerCancel: () => (swipeFrom.current = null),
    style: { touchAction: 'none' },
  };
  const title = factor
    ? t('inspector.factor.title')
    : link
      ? t('inspector.link.title')
      : loop
        ? t('inspector.loop.title')
        : note
          ? t('inspector.note.title')
          : t('inspector.panel');

  return (
    <>
      {framing && !framingOpen && (
        <button
          type="button"
          data-ui
          onClick={() => setFramingOpen(true)}
          className="absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-md border border-line bg-card px-2.5 py-1 text-xs font-semibold text-fg shadow-[var(--shadow-sm)] hover:bg-canvas-alt max-sm:top-[4.25rem] lg:hidden"
        >
          <SlidersHorizontal className="size-3.5 text-brand" aria-hidden />
          {t('frame.model.title')}
        </button>
      )}
      {collapsed && <CollapsedPanel title={title} className="hidden" />}
      <aside
        data-ui
        data-inspector
        data-sheet={framing ? undefined : ''}
        className={[
          framing
            ? 'absolute inset-y-0 bottom-[var(--run-height,0px)] right-0 z-10 w-[19rem] max-w-full flex-col max-sm:w-full border-l border-line bg-card shadow-[var(--shadow-lg)] lg:static lg:shadow-none'
            : // Below the wide layout a selection opens as a bottom sheet, so the map above it stays in view
              // (MapStep pans the selected card and its neighbours clear of it).
              'absolute inset-x-0 bottom-[var(--run-height,0px)] z-10 h-[45%] max-w-full flex-col rounded-t-[var(--radius-lg)] border-t border-line bg-card shadow-[var(--shadow-lg)] lg:static lg:h-auto lg:w-[19rem] lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none',
          framing && !framingOpen ? 'hidden' : 'flex',
          collapsed ? 'lg:hidden' : 'lg:flex',
        ].join(' ')}
      >
        {!framing && (
          <div aria-hidden className="flex justify-center pt-1.5 lg:hidden" {...swipe}>
            <span className="h-1 w-10 rounded-full bg-line-strong" />
          </div>
        )}
        <div className={`flex items-center gap-2 border-b border-line px-4 py-3 ${framing ? '' : 'max-lg:pt-1.5'}`} {...(framing ? {} : swipe)}>
          <h2 className="m-0 flex-1 truncate text-sm font-semibold">{framing ? t('frame.model.title') : title}</h2>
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
          {(!framing || framingOpen) && (
            <button
              type="button"
              onClick={() => (framing ? setFramingOpen(false) : select(null))}
              title={t('inspector.close')}
              aria-label={t('inspector.close')}
              className={`flex size-7 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg ${framing ? 'lg:hidden' : ''}`}
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
          <PanelCollapseButton className="hidden lg:flex" />
        </div>
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4" onClickCapture={pickHelp} onFocusCapture={pickHelp}>
          {factor && <FactorPanel factor={factor} />}
          {link && <LinkPanel link={link} />}
          {loop && <LoopPanel loop={loop} loops={loops} />}
          {note && <NotePanel note={note} />}
          {framing && <ModelPanel />}
          {framing && <LoopOverview loops={loops} />}
        </div>
        <HelpBox topic={topic} hint={topic === 'step.map' ? t(touch ? 'map.hint.touch' : 'map.hint') : factor && !help ? t('help.factor.test') : undefined} className={`max-h-[40%] shrink-0 ${framing ? 'max-sm:max-h-[25%]' : 'max-lg:max-h-[30%]'}`} />
    </aside>
    </>
  );
}

/** Exact values are open by default for a variable that already has some. */
const hasExact = (f: Factor) =>
  f.unit !== undefined || f.min !== undefined || f.max !== undefined || Boolean(f.formula);

/** Compares names the way a person searches: without case or accents. */
const folded = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * An auxiliary's formula, with its causes to insert and a plain-language check as you type. `large` is the same
 * editor in its own window: every variable in a searchable column beside it, and buttons for operators and functions.
 */
function FormulaField({ factor, large = false }: { factor: Factor; large?: boolean }) {
  const { t } = useT();
  const model = useStudio((s) => s.model);
  const update = useStudio((s) => s.updateFactor);
  const [text, setText] = useState(factor.formula ?? '');
  // Follow the saved formula, but keep the text as typed when it only differs by the spaces saving trims off.
  useEffect(() => setText((now) => ((now.trim() || undefined) === factor.formula ? now : factor.formula ?? '')), [factor.id, factor.formula]);
  const box = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState('');
  const causes = model.factors.filter((f) => model.links.some((l) => l.source === f.id && l.target === factor.id));
  const check = text.trim()
    ? bindFormula({ ...model, factors: model.factors.map((f) => (f.id === factor.id ? { ...f, formula: text } : f)) }, factor.id)
    : null;
  const save = (next: string) => {
    const formula = next.trim() || undefined;
    if (formula !== factor.formula) update(factor.id, { formula });
  };
  // The window can close while the field still has focus (Escape, the close button), and a field that goes away
  // never blurs, so the window saves what it holds when it closes.
  const latest = useRef(text);
  latest.current = text;
  useEffect(() => {
    if (!large) return;
    requestAnimationFrame(() => {
      const el = box.current;
      el?.focus({ preventScroll: true });
      el?.setSelectionRange(el.value.length, el.value.length);
    });
    return () => {
      const formula = latest.current.trim() || undefined;
      const now = useStudio.getState().model.factors.find((f) => f.id === factor.id);
      if (now && formula !== now.formula) useStudio.getState().updateFactor(factor.id, { formula });
    };
  }, [large, factor.id]);
  const edit = (change: (text: string, from: number, to: number) => { text: string; cursor: number }) => {
    const el = box.current;
    const { text: next, cursor } = change(text, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length);
    setText(next);
    if (!large) save(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(cursor, cursor);
    });
  };
  const insert = (f: Factor) => edit((text, from, to) => insertFormulaName(text, from, to, f.label));
  const pills = useRef<HTMLDivElement>(null);
  // Keep the pill layer on the same lines as the text: same scroll position, and the same width when the field
  // shows a scrollbar (the layer gets its own, hidden, so its text wraps at the same place).
  const follow = () => {
    const el = box.current;
    const layer = pills.current;
    if (!el || !layer) return;
    // Touch screens give fields a larger font (index.css), so the layer copies the field's, whatever it is.
    const { fontSize, lineHeight, paddingRight, borderLeftWidth, borderRightWidth } = getComputedStyle(el);
    layer.style.fontSize = fontSize;
    layer.style.lineHeight = lineHeight;
    const scrollbar = el.offsetWidth - el.clientWidth - parseFloat(borderLeftWidth) - parseFloat(borderRightWidth);
    layer.style.paddingRight = `${parseFloat(paddingRight) + scrollbar}px`;
    layer.scrollTop = el.scrollTop;
    layer.scrollLeft = el.scrollLeft;
  };
  useLayoutEffect(follow);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(follow);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const pieces: React.ReactNode[] = [];
  let last = 0;
  for (const span of formulaNameSpans(text)) {
    const f = factorForName(model.factors, span.name);
    if (!f) continue;
    pieces.push(text.slice(last, span.from));
    pieces.push(
      <span key={span.from} data-pill={f.id} className="box-decoration-clone rounded-[3px]" style={pillStyle(f.tint)}>
        {text.slice(span.from, span.to)}
      </span>,
    );
    last = span.to;
  }
  // A final line break only shows in the field when something follows it.
  pieces.push(`${text.slice(last)}​`);
  const used = check && 'sources' in check ? [...new Set(check.sources)].map((id) => model.factors.find((f) => f.id === id)?.label ?? id) : [];
  const builtins = check && 'builtins' in check ? check.builtins.map((w) => `${w} (${t(`formula.word.${w}` as MessageKey)})`) : [];
  const size = large ? 'text-[15px]' : 'text-[13px]';
  const variable = (f: Factor, first = false) => (
    <li key={f.id} className="border-b border-line last:border-b-0">
      <button
        type="button"
        data-first={first || undefined}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => insert(f)}
        className={`block w-full truncate text-left font-mono text-fg hover:bg-canvas-alt ${large ? 'min-h-8 px-2 py-1.5 text-[13px]' : 'px-1.5 py-1 text-[11px]'}`}
      >
        <span data-pill={f.id} className="box-decoration-clone rounded-[3px]" style={pillStyle(f.tint)}>
          [{f.label}]
        </span>
      </button>
    </li>
  );
  const editor = (
    <>
      <div className="flex items-center gap-1">
        <label htmlFor={fieldId} className="flex-1 text-[11px] font-semibold text-fg-soft">
          {t('inspector.factor.formula')}
        </label>
        {!large && (
          <button
            ref={opener}
            type="button"
            data-formula-open
            onClick={() => setOpen(true)}
            title={t('formula.editor.open')}
            aria-label={t('formula.editor.open')}
            className="flex size-6 items-center justify-center rounded-md text-fg-faint hover:bg-canvas-alt hover:text-fg"
          >
            <Maximize2 className="size-3.5" aria-hidden />
          </button>
        )}
      </div>
      {/* The pills are drawn on a layer behind the field, with the same font, padding and wrapping, its text
          invisible; the field itself stays a plain textarea on a clear background, so typing works as usual. */}
      <div className="relative rounded-[var(--radius-md)] bg-canvas">
        <div
          ref={pills}
          aria-hidden="true"
          data-formula-pills
          className={`${field} pointer-events-none absolute inset-0 overflow-auto whitespace-pre-wrap break-words border-transparent bg-transparent font-mono ${size} text-transparent [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        >
          {pieces}
        </div>
        <textarea
          ref={box}
          id={fieldId}
          rows={large ? 6 : 2}
          value={text}
          spellCheck={false}
          placeholder={t('inspector.factor.formula.placeholder')}
          className={`${field} relative block resize-y bg-transparent font-mono ${size}`}
          onChange={(e) => setText(e.currentTarget.value)}
          onScroll={follow}
          onBlur={() => save(text)}
          // Enter finishes the formula. In its window that saves and keeps the cursor, so focus stays inside.
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey) return;
            e.preventDefault();
            if (large) save(text);
            else e.currentTarget.blur();
          }}
        />
      </div>
    </>
  );
  const verdict = (
    <>
      {check && 'kind' in check && (
        <p role="alert" className="m-0 text-[11px] text-warn">
          {t(`formula.error.${check.kind}` as MessageKey, { at: check.at + 1, name: check.name ?? '', list: FUNCTIONS.join(', ') })}
        </p>
      )}
      {check && 'sources' in check && (
        <p className="m-0 text-[11px] text-fg-faint">
          {used.length ? `${t('formula.ok', { names: used.join(', ') })} ` : ''}
          {builtins.length ? `${t('formula.uses', { items: builtins.join(', ') })} ` : ''}
          {t('formula.start')}
        </p>
      )}
    </>
  );

  if (large) {
    const others = model.factors.filter((f) => f.id !== factor.id && !causes.includes(f));
    const q = folded(query.trim());
    const hits = (list: Factor[]) => (q ? list.filter((f) => folded(f.label).includes(q)) : list);
    const shownCauses = hits(causes);
    const shownOthers = hits(others);
    const first = shownCauses[0] ?? shownOthers[0];
    // Each lookup in the formula as a curve; moving its points rewrites them in the text. The text is read again
    // from the latest value, so quick moves never build on an older version of it.
    const read = parseFormula(text);
    const tables = isFormulaError(read) ? [] : read.lookups;
    const reshape = (k: number, points: [number, number][]) => {
      const now = parseFormula(latest.current);
      if (isFormulaError(now) || !now.lookups[k]) return;
      const next = writeLookupPoints(latest.current, now.lookups[k], points);
      latest.current = next;
      setText(next);
    };
    return (
      <div
        data-help="factor.formula"
        data-formula-editor
        className="grid h-full min-h-0 gap-4 overflow-y-auto md:grid-cols-[minmax(0,1fr)_minmax(14rem,20rem)] md:overflow-visible"
      >
        <div className="flex min-h-0 flex-col gap-2 md:overflow-y-auto">
          {editor}
          <div aria-live="polite" className="flex flex-col gap-1">
            {verdict}
          </div>
          {tables.map((table, k) => (
            <LookupCurve
              key={k}
              name={tables.length > 1 ? `lookup ${k + 1}` : 'lookup'}
              points={table.points}
              onChange={(points) => reshape(k, points)}
            />
          ))}
          <FormulaPalette onInsert={(snippet) => edit((text, from, to) => insertSnippet(text, from, to, snippet))} />
        </div>
        <div className="flex min-h-0 flex-col gap-1.5 text-[11px] text-fg-faint">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-fg-soft">{t('formula.variables')}</span>
            <input
              type="search"
              value={query}
              placeholder={t('formula.search')}
              aria-label={t('formula.search')}
              aria-describedby={`${fieldId}-hint`}
              className={field}
              onChange={(e) => setQuery(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (first) insert(first);
              }}
            />
          </label>
          <span id={`${fieldId}-hint`}>{t('formula.search.hint')}</span>
          <div data-formula-variables className="flex min-h-40 flex-1 flex-col overflow-y-auto overscroll-contain rounded border border-line">
            {shownCauses.length > 0 && (
              <ul className="m-0 list-none p-0" aria-label={t('formula.causes')}>
                {shownCauses.map((f) => variable(f, f === first))}
              </ul>
            )}
            {shownOthers.length > 0 && (
              <>
                <p className="m-0 border-y border-line bg-canvas-alt/50 px-2 py-1">{t('formula.others')}</p>
                <ul className="m-0 list-none p-0" aria-label={t('formula.others')}>
                  {shownOthers.map((f) => variable(f, f === first))}
                </ul>
              </>
            )}
            {!first && <p className="m-0 px-2 py-1.5">{t('formula.search.none')}</p>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div data-help="factor.formula" className="flex flex-col gap-1.5 border-t border-line pt-2.5">
      {editor}
      {causes.length > 0 ? (
        <div className="flex flex-col gap-1 text-[11px] text-fg-faint">
          <span>{t('formula.causes')}</span>
          {/* One cause per row, at most 12rem tall, then it scrolls. */}
          <ul data-formula-causes className="m-0 flex max-h-48 list-none flex-col overflow-y-auto overscroll-contain rounded border border-line p-0">
            {causes.map((f) => variable(f))}
          </ul>
        </div>
      ) : (
        // A formula of constants and test inputs alone needs no arrows.
        !(check && 'sources' in check) && <p className="m-0 text-[11px] text-fg-faint">{t('formula.noCauses')}</p>
      )}
      {verdict}
      {open && (
        <ChartDialog
          title={t('formula.editor.title', { name: factor.label })}
          onClose={() => {
            setOpen(false);
            requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
          }}
        >
          <FormulaField factor={factor} large />
        </ChartDialog>
      )}
    </div>
  );
}

/** The edition's own section for a variable (`Edition.FactorData`); nothing in the community edition. */
export function EditionFactorData({ factor }: { factor: Factor }) {
  const Section = getEdition().FactorData;
  return Section ? <Section factor={factor} /> : null;
}

export function FactorPanel({ factor }: { factor: Factor }) {
  const { t, fmt } = useT();
  const update = useStudio((s) => s.updateFactor);
  const start = useSlider(factor.initial, (initial) => update(factor.id, { initial }), scaleOf(factor));
  const [fx, setFx] = useState(() => hasExact(factor));
  useEffect(() => setFx(hasExact(factor)), [factor.id]);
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
      {factor.role === 'dynamic' && (
        <>
          <Choice<FactorKind>
            label={t('inspector.factor.kind')}
            value={factor.kind ?? 'auxiliary'}
            onChange={(kind) => update(factor.id, { kind })}
            help="factor.kind"
            options={[
              // A plain variable is a level; with a unit or a formula it is an exact auxiliary.
              isIndex(factor)
                ? { value: 'auxiliary', label: t('kind.level'), help: 'kind.level' }
                : { value: 'auxiliary', label: t('kind.auxiliary'), help: 'kind.auxiliary' },
              { value: 'stock', label: t('kind.stock'), help: 'kind.stock' },
            ]}
          />
          <p className="-mt-3 m-0 text-xs text-fg-faint">
            {t(factor.kind === 'stock' ? 'kind.stock.hint' : isIndex(factor) ? 'kind.level.hint' : 'kind.auxiliary.hint')}
          </p>
        </>
      )}
      <TintPicker help="factor.tint" value={factor.tint} onChange={(tint) => update(factor.id, { tint })} />
      <div data-help="factor.start" className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2 text-xs font-semibold text-fg-soft">
          <span className="flex-1">{t('inspector.factor.start')}</span>
          <span data-start-reading className="font-normal tabular">{exactReading(factor, start.draft, t, fmt)}</span>
          <FxToggle open={fx} onClick={() => setFx((o) => !o)} help="factor.fx" />
        </span>
        {/* With a unit the start is a number, typed under ƒx; a slider over an arbitrary range would mislead. */}
        {!factor.unit && (
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            aria-label={t('inspector.factor.start')}
            aria-valuetext={exactReading(factor, start.draft, t, fmt)}
            className="accent-[var(--color-signature)]"
            {...start.props}
          />
        )}
        {/* An index stops at 100 unless the member lets it grow past. */}
        {isIndex(factor) && (
          <label className="flex items-center gap-2 text-xs text-fg-soft">
            <input
              type="checkbox"
              checked={factor.max === null}
              onChange={(e) => update(factor.id, { max: e.currentTarget.checked ? null : undefined })}
              className="size-3.5 accent-[var(--color-signature)]"
            />
            {t('inspector.factor.noCeiling')}
          </label>
        )}
      </div>
      {fx && (
        <div data-help="factor.fx" className="-mt-2 flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-line bg-canvas-alt/50 p-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[11px] font-semibold text-fg-soft">{t('inspector.factor.unit')}</span>
              <input
                key={`${factor.id}-unit-${factor.unit ?? ''}`}
                className={field}
                defaultValue={factor.unit ?? ''}
                placeholder={t('inspector.factor.unit.placeholder')}
                onBlur={(e) => {
                  const unit = e.currentTarget.value.trim().slice(0, 40) || undefined;
                  if (unit !== factor.unit) update(factor.id, { unit });
                }}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </label>
            <NumberField label={t('inspector.factor.value')} value={factor.initial} onCommit={(v) => update(factor.id, { initial: v ?? 0 })} />
            <NumberField
              label={t('inspector.factor.min')}
              value={factor.min ?? undefined}
              placeholder={factor.min === null ? t('inspector.factor.none') : '0'}
              disabled={factor.min === null}
              onCommit={(min) => update(factor.id, { min })}
            />
            <NumberField
              label={t('inspector.factor.max')}
              value={factor.max ?? undefined}
              placeholder={factor.max === null || !isIndex(factor) ? t('inspector.factor.none') : String(INDEX_TOP)}
              disabled={factor.max === null}
              onCommit={(max) => update(factor.id, { max })}
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-fg-soft">
            <input
              type="checkbox"
              checked={factor.min === null}
              onChange={(e) => update(factor.id, { min: e.currentTarget.checked ? null : undefined })}
              className="size-3.5 accent-[var(--color-signature)]"
            />
            {t('inspector.factor.negative')}
          </label>
          {factor.role === 'dynamic' && factor.kind !== 'stock' && <FormulaField factor={factor} />}
        </div>
      )}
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
      {lacksSeries(factor) && (
        <p data-data-missing className="m-0 rounded-[var(--radius-md)] border border-warn/40 bg-warn/8 p-2.5 text-xs leading-relaxed text-fg-soft">
          {t('data.card.missing.long')}
        </p>
      )}
      <EditionFactorData factor={factor} />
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
  const { t, fmt } = useT();
  const notation = usePreferences((s) => s.polarityNotation);
  const factors = useStudio((s) => s.model.factors);
  const pace = useStudio((s) => paceOf(s.model.meta));
  const update = useStudio((s) => s.updateLink);
  const [fx, setFx] = useState(link.rate !== undefined || link.delayTime !== undefined);
  useEffect(() => setFx(link.rate !== undefined || link.delayTime !== undefined), [link.id]);
  const target = factors.find((f) => f.id === link.target);
  const into = target ? kindOf(target, true) : 'auxiliary';
  const intoStock = into === 'stock';
  const byFormula = !intoStock && Boolean(target?.formula?.trim());
  // The defaults as this model's pace runs them (B-090): a stock's rate per time unit and a delay scale with it.
  const simpleRate = intoStock ? STOCK_RATE[link.strength] / pace : (into === 'level' ? LEVEL_RATE : AUX_RATE)[link.strength];
  const a = factors.find((f) => f.id === link.source)?.label ?? '';
  const b = factors.find((f) => f.id === link.target)?.label ?? '';
  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="text-sm font-semibold">
          {a} <span className="text-fg-faint">→</span> {b}
        </div>
        <p className="m-0 rounded-[var(--radius-md)] bg-brand-soft px-3 py-2 text-sm text-fg">
          {link.limit
            ? t('inspector.link.sentence.limit', { a, b, delay: link.delay })
            : t('inspector.link.sentence', {
                a,
                b,
                dir: link.polarity === 1 ? 'same' : 'opposite',
                strength: link.strength,
                delay: link.delay,
              })}
        </p>
      </div>
      <Choice<'push' | 'limit'>
        label={t('inspector.link.effect')}
        value={link.limit ? 'limit' : 'push'}
        onChange={(effect) => update(link.id, { limit: effect === 'limit' || undefined })}
        help="link.effect"
        options={[
          { value: 'push', label: t('link.push'), help: 'link.push' },
          { value: 'limit', label: <>⊣ {t('link.limit')}</>, help: 'link.limit' },
        ]}
      />
      <p className="-mt-3 m-0 text-xs text-fg-faint">{link.limit ? t('link.limit.hint') : t('link.push.hint')}</p>
      {/* A limit's direction and strength play no part, so they are not offered; the stored values are kept for when it pushes again. */}
      {!link.limit && (
        <>
          <Choice<1 | -1>
            label={t('inspector.link.direction')}
            value={link.polarity}
            onChange={(polarity) => update(link.id, { polarity })}
            help="link.polarity"
            options={[
              { value: 1, label: <>{polaritySymbol(1, notation)} {t('link.same')}</>, help: 'link.same' },
              { value: -1, label: <>{polaritySymbol(-1, notation)} {t('link.opposite')}</>, help: 'link.opposite' },
            ]}
          />
          <p className="-mt-3 m-0 text-xs text-fg-faint">
            {link.polarity === 1 ? t('link.same.hint') : t('link.opposite.hint')}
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
        </>
      )}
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
      <div className="-mt-1 flex items-center gap-2 text-xs text-fg-soft">
        <FxToggle open={fx} onClick={() => setFx((o) => !o)} help="link.rate" />
        <span>{t('fx.toggle')}</span>
      </div>
      {fx && (
        <div className="-mt-2 flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-line bg-canvas-alt/50 p-3">
          <div className="grid grid-cols-2 gap-2">
            <div data-help="link.rate">
              <NumberField
                label={t('inspector.link.rate')}
                value={link.rate}
                disabled={byFormula || link.limit}
                placeholder={t('fx.default', { n: fmt.number(simpleRate) })}
                onCommit={(rate) => update(link.id, { rate })}
              />
            </div>
            <div data-help="link.delayTime">
              <NumberField
                label={t('inspector.link.delayTime')}
                value={link.delayTime}
                placeholder={t('fx.default', { n: fmt.number(DELAY_TIME[link.delay] * pace) })}
                onCommit={(delayTime) => update(link.id, { delayTime: delayTime === undefined ? undefined : Math.max(0, delayTime) })}
              />
            </div>
          </div>
          <p className="m-0 text-xs text-fg-faint">
            {byFormula ? t('inspector.link.byFormula', { name: b }) : t(intoStock ? 'inspector.link.rate.stock' : into === 'level' ? 'inspector.link.rate.level' : 'inspector.link.rate.aux')}
          </p>
        </div>
      )}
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

/** A loop with no stock in it has no memory: it moves only when pushed, and needs a delay where it closes. */
/** A loop with no memory: all its variables are exact auxiliaries (a unit or a formula), none a stock or a level. */
const withoutStock = (loop: DetectedLoop, factors: Factor[]) =>
  loop.factorIds.every((id) => {
    const f = factors.find((x) => x.id === id);
    return !f || kindOf(f, true) === 'auxiliary';
  });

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
                {withoutStock(l, model.factors) && (
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.04em] text-warn">{t('loops.noStock.short')}</span>
                )}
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
  const notation = usePreferences((s) => s.polarityNotation);
  const model = useStudio((s) => s.model);
  const setLoopLabel = useStudio((s) => s.setLoopLabel);
  const archetypes = useMemo(
    () => engineFor(model).archetypes(model, loops).filter((a) => Object.values(a.roles).includes(loop.key)),
    [loops, loop.key],
  );
  const label = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
  const links = loop.linkIds.map((id) => model.links.find((l) => l.id === id));
  // When this loop drives the behaviour, in the baseline run (no pulses).
  const dominant = useBehaviourMemo(
    model,
    (m) => dominanceSegments(engineFor(m).run(m, { loops })).filter((seg) => seg.keys.includes(loop.key)),
    [loops, loop.key],
  );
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
      {withoutStock(loop, model.factors) && (
        <p role="note" className="m-0 rounded-[var(--radius-md)] border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-fg">
          {t('loops.noStock')} {!loop.hasDelay && t('loops.noStock.closure')}
        </p>
      )}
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
                ({polaritySymbol(l?.polarity === -1 ? -1 : 1, notation)}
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
        // Every role as a parameter; a role the archetype does not fill reads 'none' (for optional loops).
        const params = Object.fromEntries(ARCHETYPE_ROLES.map((role) => [role, code(a.roles[role]) || 'none']));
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
