import { MessageSquareText, Plus, Redo2, Undo2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Canvas, type CanvasApi, ToolButton } from '../canvas/Canvas';
import { CARD_H, CARD_W } from '../canvas/geometry';
import { Inspector } from '../components/Inspector';
import type { ScenarioModel } from '../engine/types';
import { useT } from '../i18n';
import { useStudio } from '../store/useStudio';

export const isTyping = (e: KeyboardEvent) =>
  (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]') != null;

export function MapStep() {
  const { t } = useT();
  const s = useStudio();
  const api = useRef<CanvasApi | null>(null);
  const snapshot = useRef<ScenarioModel | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const st = useStudio.getState();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && st.selection) {
        e.preventDefault();
        if (st.selection.kind === 'factor') st.deleteFactor(st.selection.id);
        else if (st.selection.kind === 'note') st.deleteNote(st.selection.id);
        else st.deleteLink(st.selection.id);
      } else if (e.key === 'Escape') st.select(null);
      else if (e.key.startsWith('Arrow') && (st.selection?.kind === 'factor' || st.selection?.kind === 'note')) {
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
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const addAtCenter = () => {
    const c = api.current?.centerWorld() ?? { x: 0, y: 0 };
    s.addFactor({ x: Math.round(c.x - CARD_W / 2), y: Math.round(c.y - CARD_H / 2) }, t('canvas.newFactor'));
  };

  return (
    <div className="relative flex h-full">
      <div className="relative min-w-0 flex-1">
        <Canvas
          model={s.model}
          mode="edit"
          selection={s.selection}
          onSelect={s.select}
          fitKey={s.model.meta.id}
          apiRef={api}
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
        />

        <div
          data-ui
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

        {s.model.factors.length === 0 ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <p className="m-0 max-w-sm rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-card/80 p-5 text-center text-fg-soft">
              {t('map.empty')}
            </p>
          </div>
        ) : (
          !s.selection && (
            <p className="pointer-events-none absolute right-3 top-3 m-0 hidden max-w-xs text-right text-xs leading-relaxed text-fg-faint lg:block">
              {t('map.hint')}
            </p>
          )
        )}
      </div>
      <Inspector />
    </div>
  );
}
