import { MessageSquareText, Plus, Redo2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Canvas, type CanvasApi, ToolButton } from '../canvas/Canvas';
import { CARD_H, CARD_W, loopMarker } from '../canvas/geometry';
import { Inspector } from '../components/Inspector';
import type { ScenarioModel } from '../engine/types';
import { useT } from '../i18n';
import { cardsFromText, cardsToText } from '../lib/clipboard';
import { isTyping } from '../lib/keys';
import { useLoops } from '../lib/modelKeys';
import { useRun } from '../store/useRun';
import { useStudio } from '../store/useStudio';
import { SimulateButton, SimulationCards, SimulationPanel, useSimulation, useSimulationKeys } from './simulation';


export function MapStep() {
  const { t } = useT();
  const s = useStudio();
  const api = useRef<CanvasApi | null>(null);
  const snapshot = useRef<ScenarioModel | null>(null);
  const sim = useSimulation();
  useSimulationKeys(sim);
  const simOpen = useRun((r) => r.open);
  // Below the wide layout the side panel floats over the canvas; it stops above the simulation panel, so the
  // run controls and the chart stay within reach.
  const runPanel = useRef<HTMLDivElement>(null);
  const [runHeight, setRunHeight] = useState(0);
  useEffect(() => {
    const el = runPanel.current;
    if (!simOpen || !el) return setRunHeight(0);
    const ro = new ResizeObserver(() => setRunHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [simOpen]);
  // Feedback loops appear on the canvas as soon as a chain of links closes; clicking one opens it in the panel.
  const loops = useLoops(s.model);
  const restingKeys = new Set(simOpen ? sim.resting.map((l) => l.key) : []);
  const restingText = t('run.resting.marker');
  const markers = loops.flatMap((l) => {
    const m = loopMarker(s.model, l);
    return m ? [restingKeys.has(l.key) ? { ...m, resting: restingText } : m] : [];
  });
  const loop = s.selection?.kind === 'loop' ? loops.find((l) => l.key === s.selection!.id) : undefined;
  const highlight = loop
    ? {
        links: new Map(loop.linkIds.map((id) => [id, `var(--loop-${loop.type === 'R' ? 'reinforcing' : 'balancing'})`])),
        factors: new Set(loop.factorIds),
      }
    : undefined;

  // Below the wide layout the selection's panel is a bottom sheet: pan the map so the selected card and the cards
  // it links to sit above it, clear of the map tools.
  const map = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const selKey = s.selection ? `${s.selection.kind}:${s.selection.id}` : '';
  useEffect(() => {
    const sel = useStudio.getState().selection;
    if (!sel) return;
    const frame = requestAnimationFrame(() => {
      const root = map.current;
      const sheet = root?.querySelector<HTMLElement>(':scope > aside[data-sheet]');
      const canvas = root?.querySelector<HTMLElement>('[data-canvas-area]');
      if (!sheet || !canvas || getComputedStyle(sheet).position !== 'absolute') return;
      const m = useStudio.getState().model;
      const factors =
        sel.kind === 'factor'
          ? [sel.id, ...m.links.flatMap((l) => (l.source === sel.id ? [l.target] : l.target === sel.id ? [l.source] : []))]
          : sel.kind === 'link'
            ? m.links.filter((l) => l.id === sel.id).flatMap((l) => [l.source, l.target])
            : sel.kind === 'loop'
              ? (loops.find((l) => l.key === sel.id)?.factorIds ?? [])
              : [];
      const area = canvas.getBoundingClientRect();
      const tools = root!.querySelector<HTMLElement>('[data-map-tools]')?.getBoundingClientRect();
      api.current?.reveal(
        { factors, notes: sel.kind === 'note' ? [sel.id] : [] },
        { top: tools ? tools.bottom - area.top + 8 : 8, bottom: Math.max(0, area.bottom - sheet.getBoundingClientRect().top) + 8 },
      );
    });
    return () => cancelAnimationFrame(frame);
    // Only a new selection moves the map; editing it must not.
  }, [selKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || onClipboardKey(e)) return;
      const st = useStudio.getState();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && st.group) {
        e.preventDefault();
        st.deleteGroup();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && st.selection) {
        e.preventDefault();
        if (st.selection.kind === 'factor') st.deleteFactor(st.selection.id);
        else if (st.selection.kind === 'note') st.deleteNote(st.selection.id);
        else if (st.selection.kind === 'link') st.deleteLink(st.selection.id);
      } else if (e.key === 'Escape') st.select(null);
      else if (e.key.startsWith('Arrow') && st.group) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        st.nudgeGroup(e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0);
      } else if (e.key.startsWith('Arrow') && (st.selection?.kind === 'factor' || st.selection?.kind === 'note')) {
        // Fine positioning: arrow keys nudge the selected card or text box one pixel, ten with Shift.
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const id = st.selection.id;
        const item = st.selection.kind === 'factor' ? st.model.factors.find((x) => x.id === id) : st.model.notes?.find((x) => x.id === id);
        if (!item) return;
        const position = { x: item.position.x + dx, y: item.position.y + dy };
        if (st.selection.kind === 'factor') st.updateFactor(id, { position });
        else st.updateNote(id, { position });
      }
    };
    // Cut, copy and paste of the selected card through the system clipboard, as JSON, so cards also move
    // between models, tabs and browsers. Safari fires no copy event without selected text and may hold back
    // the paste event, so the keys write the clipboard themselves and keep a copy here for pasting in this tab.
    // Each paste of the same cards lands a step further down and right.
    let memory = '';
    let pasted = { text: '', count: 0 };
    // One entry per ⌘V not yet answered by a paste event.
    const waiting: { answered: boolean }[] = [];
    const selectedCards = () => {
      const st = useStudio.getState();
      if (st.group) return cardsToText(st.model, st.group.factors, st.group.notes);
      const sel = st.selection;
      if (sel?.kind !== 'factor' && sel?.kind !== 'note') return null;
      return cardsToText(st.model, sel.kind === 'factor' ? [sel.id] : [], sel.kind === 'note' ? [sel.id] : []);
    };
    const remember = (text: string) => {
      memory = text;
      pasted = { text: '', count: 0 };
    };
    const removeSelected = () => {
      const st = useStudio.getState();
      if (st.group) st.deleteGroup();
      else if (st.selection?.kind === 'factor') st.deleteFactor(st.selection.id);
      else if (st.selection?.kind === 'note') st.deleteNote(st.selection.id);
    };
    const paste = (text: string) => {
      const cards = cardsFromText(text);
      if (!cards) return false;
      pasted = { text, count: pasted.text === text ? pasted.count + 1 : 1 };
      // After a cut the originals are gone, so the first paste goes back where they were.
      const st = useStudio.getState();
      const present =
        cards.factors.some((f) => st.model.factors.some((x) => x.id === f.id)) ||
        cards.notes.some((n) => st.model.notes?.some((x) => x.id === n.id));
      const steps = present ? pasted.count : pasted.count - 1;
      st.pasteCards(cards, { x: 32 * steps, y: 32 * steps });
      return true;
    };
    const onClipboardKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || isTyping(e)) return false;
      const key = e.key.toLowerCase();
      if (key === 'c' || key === 'x') {
        const text = selectedCards();
        if (!text) return false;
        e.preventDefault();
        remember(text);
        void navigator.clipboard?.writeText(text).catch(() => {});
        if (key === 'x') removeSelected();
        return true;
      }
      if (key === 'v') {
        // The paste event comes right after this key when the browser sends one; otherwise use the copy here.
        const press = { answered: false };
        waiting.push(press);
        setTimeout(() => {
          waiting.splice(waiting.indexOf(press), 1);
          if (!press.answered && memory) paste(memory);
        }, 50);
        return true;
      }
      return false;
    };
    // Edit menu copy and cut, and browsers that send the events.
    const onCopy = (e: ClipboardEvent) => {
      if (isTyping(e) || !e.clipboardData) return false;
      const text = selectedCards();
      if (!text) return false;
      e.clipboardData.setData('text/plain', text);
      e.preventDefault();
      remember(text);
      return true;
    };
    const onCut = (e: ClipboardEvent) => {
      if (onCopy(e)) removeSelected();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e)) return;
      const press = waiting.find((p) => !p.answered);
      if (press) press.answered = true;
      if (paste(e.clipboardData?.getData('text/plain') ?? '')) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('copy', onCopy);
    window.addEventListener('cut', onCut);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('copy', onCopy);
      window.removeEventListener('cut', onCut);
      window.removeEventListener('paste', onPaste);
    };
  }, []);

  const addAtCenter = () => {
    const c = api.current?.centerWorld() ?? { x: 0, y: 0 };
    s.addFactor({ x: Math.round(c.x - CARD_W / 2), y: Math.round(c.y - CARD_H / 2) }, t('canvas.newFactor'));
  };

  return (
    <div ref={map} data-map className="relative flex h-full" style={{ '--run-height': `${runHeight}px` } as React.CSSProperties}>
      <div className="flex min-w-0 flex-1 flex-col">
        <div data-canvas-area className="relative min-h-0 flex-1">
          <Canvas
            model={s.model}
            mode="edit"
            values={sim.values}
            signals={sim.signals}
            flowing={sim.run.playing}
            watchId={simOpen ? sim.watch?.id : undefined}
            selection={s.selection}
            onSelect={s.select}
            group={s.group}
            onGroup={s.selectGroup}
            onPlaceCards={s.placeCards}
            fitKey={s.model.meta.id}
            clearOf={tools}
            apiRef={api}
            markers={markers}
            highlight={highlight}
            activeMarker={loop?.key}
            onMarkerClick={(key) => s.select({ kind: 'loop', id: key })}
            onGestureStart={() => {
              snapshot.current = useStudio.getState().model;
            }}
            onGestureEnd={() => {
              if (snapshot.current) s.pushHistory(snapshot.current);
              snapshot.current = null;
            }}
            onMove={s.moveFactor}
            onCurve={s.setLinkShape}
            onConnect={(source, sourcePort, drop) => s.addLink(source, drop.factorId, { sourcePort, targetPort: drop.port })}
            onRedock={(id, end, drop) => s.redockLink(id, end, drop.factorId, drop.port)}
            onAddAt={(p) => s.addFactor(p, t('canvas.newFactor'))}
            onNotePlace={s.placeNote}
            onNoteText={(id, text) => {
              if (!text) s.deleteNote(id);
              else if (text !== s.model.notes?.find((n) => n.id === id)?.text) s.updateNote(id, { text });
            }}
            onRename={(id, label) => s.updateFactor(id, { label })}
          />

          <div
            ref={tools}
            data-ui
            data-map-tools
            className="absolute left-3 top-3 flex items-center gap-1 rounded-md border border-line bg-card p-0.5 shadow-[var(--shadow-sm)]"
          >
            <button
              type="button"
              onClick={addAtCenter}
              className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-xs font-semibold text-fg hover:bg-canvas-alt"
            >
              <Plus className="size-3.5 text-brand" aria-hidden />
              {t('map.addFactor')}
            </button>
            <button
              type="button"
              onClick={() => {
                const c = api.current?.centerWorld() ?? { x: 0, y: 0 };
                s.addNote({ x: Math.round(c.x - 110), y: Math.round(c.y - 30) }, '');
              }}
              className="flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-xs font-semibold text-fg hover:bg-canvas-alt"
            >
              <MessageSquareText className="size-3.5 text-brand" aria-hidden />
              {t('map.addNote')}
            </button>
            <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
            <ToolButton title={t('map.undo')} onClick={s.undo} disabled={s.past.length === 0}>
              <Undo2 className="size-3.5" aria-hidden />
            </ToolButton>
            <ToolButton title={t('map.redo')} onClick={s.redo} disabled={s.future.length === 0}>
              <Redo2 className="size-3.5" aria-hidden />
            </ToolButton>
          </div>

          {s.model.factors.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <p className="m-0 max-w-sm rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-card/80 p-5 text-center text-fg-soft">
                {t('map.empty')}
              </p>
            </div>
          )}

          {!simOpen && <SimulateButton sim={sim} />}
          <SimulationCards sim={sim} />
        </div>
        {simOpen && (
          <div ref={runPanel} className="shrink-0">
            <SimulationPanel sim={sim} />
          </div>
        )}
      </div>
      <Inspector />
    </div>
  );
}
