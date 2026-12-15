import { ArrowDownToLine, ArrowUpToLine, Cloud, Database, Maximize, Minus, Plus, SlidersHorizontal } from 'lucide-react';
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CanvasNote, CausalLink, Factor, ScenarioModel } from '../engine/types';
import { useT } from '../i18n';
import { readFactor } from '../engine/quantity';
import { isDataVariable, lacksSeries } from '../engine/series';
import { polaritySymbol, TEXT_SCALE, usePreferences } from '../lib/preferences';
import { useLimitCue, useReading } from '../lib/reading';
import { Markdown } from '../lib/markdown';
import { isTyping } from '../lib/keys';
import { tintFill, tintLine, tintWash } from '../lib/tints';
import type { Group, Selection } from '../store/useStudio';
import {
  arcGeometry,
  assignPorts,
  CARD_H,
  CARD_W,
  edgePort,
  type LinkPorts,
  linkPreview,
  type LoopMarker,
  newLink,
  type Point,
  PORTS,
  portOffset,
  portPoint,
  shapeFromPointer,
  type SnapGuide,
  snapCard,
} from './geometry';

export interface CanvasApi {
  /** The world point at the centre of the visible canvas, for "add factor" from a toolbar. */
  centerWorld: () => Point;
  fit: () => void;
  /**
   * Pans, and zooms out if it must, so these cards lie in the canvas minus `inset` (screen pixels covered at each
   * edge, such as a bottom sheet). Cards already in view stay where they are.
   */
  reveal: (ids: { factors: string[]; notes: string[] }, inset: { top: number; bottom: number }) => void;
}

/** Where a dragged connection was dropped: a card, and the bullet if it landed on one. */
export interface Drop {
  factorId: string;
  port?: string;
}

interface Props {
  model: ScenarioModel;
  mode: 'edit' | 'run';
  selection: Selection;
  onSelect: (selection: Selection) => void;
  /** Edit mode: cards picked together with the selection box; dragging one of them moves them all. */
  group?: Group | null;
  onGroup?: (factorIds: string[], noteIds: string[]) => void;
  /** A group drag: the new position of every card in it, live (history on gesture end). */
  onPlaceCards?: (factors: Record<string, Point>, notes: Record<string, Point>) => void;
  /** Run mode: the current value per factor; edit mode shows starting levels. */
  values?: Record<string, number>;
  /** Run mode: the current signal per link, which thickens active arrows. */
  signals?: Record<string, number>;
  /** Run mode, while playing: dots travel along active arrows, more and brighter the stronger the signal. */
  flowing?: boolean;
  /** The factor whose bar is drawn in the accent (the one being watched). */
  watchId?: string;
  /** Changes to this value refit the view (a new model). */
  fitKey?: string;
  /** Pixels on the right that a floating card covers; fitting keeps the model clear of them. */
  reserveRight?: number;
  /** A toolbar floating over the top of the canvas. When a fit would put a card under it (a short phone in
   *  landscape), the fit reserves the band above its bottom edge instead. */
  clearOf?: RefObject<HTMLElement | null>;
  /** Feedback loops step: links drawn in a loop colour, everything else dimmed. */
  highlight?: { links: Map<string, string>; factors: Set<string> };
  /** Present mode, while a loop plays: the one highlighted arrow lit up right now. */
  lit?: string;
  /** Standard loop identifiers (circular arrow with R1, B1) drawn inside the loops. */
  markers?: LoopMarker[];
  /** Present mode: variables not revealed yet. They keep their place, so the layout never jumps. */
  hidden?: Set<string>;
  /** Largest zoom when fitting; higher for a projector. */
  maxZoom?: number;
  activeMarker?: string;
  onMarkerClick?: (key: string) => void;
  apiRef?: RefObject<CanvasApi | null>;
  /** Edit mode: a drag or a reshape starts; the parent takes an undo snapshot. */
  onGestureStart?: () => void;
  onGestureEnd?: () => void;
  onMove?: (id: string, position: Point) => void;
  onCurve?: (id: string, shape: { curvature: number; skew: number }) => void;
  /** A new arrow from a bullet on `source` to a card (and maybe a bullet) on the drop. */
  onConnect?: (source: string, sourcePort: string, drop: Drop) => void;
  /** One end of an existing arrow moved to another bullet (or card). */
  onRedock?: (linkId: string, end: 'source' | 'target', drop: Drop) => void;
  onAddAt?: (position: Point) => void;
  /** Commentary text boxes: moved or resized live (history on gesture end), text committed on blur. */
  onNotePlace?: (id: string, patch: { position?: Point; width?: number }) => void;
  onNoteText?: (id: string, text: string) => void;
  /** A variable renamed in place on its card. */
  onRename?: (id: string, label: string) => void;
}

/** Where every card of a group started, so a group drag moves them all by the pointer's distance. */
interface Origins {
  factors: Record<string, Point>;
  notes: Record<string, Point>;
}

type Gesture =
  | { kind: 'pan'; sx: number; sy: number; vx: number; vy: number; moved: boolean }
  | { kind: 'box'; sx: number; sy: number; from: Point; moved: boolean }
  | { kind: 'drag'; id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean; origins?: Origins }
  | { kind: 'curve'; id: string; sx: number; sy: number; moved: boolean }
  | { kind: 'connect'; id: string; port: string; from: Point; sx: number; sy: number; moved: boolean }
  | { kind: 'redock'; id: string; end: 'source' | 'target'; from: Point; sx: number; sy: number; moved: boolean }
  | { kind: 'note'; id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean; origins?: Origins }
  | { kind: 'noteWidth'; id: string; sx: number; sy: number; ow: number; moved: boolean };

const ZOOM_MIN = 0.3;
/** Touch: how long a finger rests on empty canvas before a drag draws a selection box instead of panning. */
const LONG_PRESS_MS = 450;
/** Touch: how far, in screen pixels, a resting finger may wobble and still count as a long press or a tap. */
const TOUCH_SLOP = 10;
/** How close, in screen pixels, a dragged card's centre must come to another card's centre line to snap onto it. */
const SNAP_PX = 7;
const ZOOM_MAX = 2.5;

/** What is under the pointer when a connection is dropped. */
function dropAt(clientX: number, clientY: number): Drop | null {
  const el = document.elementFromPoint(clientX, clientY);
  const card = el?.closest<HTMLElement>('[data-factor-id]');
  if (!card?.dataset.factorId) return null;
  const port = el?.closest<HTMLElement>('[data-port]')?.dataset.port;
  return { factorId: card.dataset.factorId, port };
}

export function Canvas(props: Props) {
  const { model, mode, selection, values, signals, watchId, fitKey } = props;
  const { t } = useT();
  const reading = useReading();
  const limitCue = useLimitCue();
  const noLimits = usePreferences((s) => s.noLimits);
  const notation = usePreferences((s) => s.polarityNotation);
  // The canvas zooms with the interface text size, so cards grow whole instead of clipping their text.
  const textScale = TEXT_SCALE[usePreferences((s) => s.textSize)];
  const textScaleRef = useRef(textScale);
  const ref = useRef<HTMLDivElement>(null);
  const [vp, setVp] = useState({ x: 0, y: 0, k: 1 });
  // The dashed preview of an arrow being drawn or redocked: the path it will have on release.
  const [ghost, setGhost] = useState<string | null>(null);
  const [hoverLink, setHoverLink] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [editingFactor, setEditingFactor] = useState<string | null>(null);
  const [box, setBox] = useState<{ from: Point; to: Point; touch?: boolean } | null>(null);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  // Space held down turns a drag on the empty canvas into panning, as in most drawing tools.
  const spaceHeld = useRef(false);
  const vpRef = useRef(vp);
  vpRef.current = vp;
  const propsRef = useRef(props);
  propsRef.current = props;
  const gesture = useRef<Gesture | null>(null);
  // The pointer that drives the gesture; a second finger never moves or ends it.
  const gesturePointer = useRef<{ id: number; x: number; y: number } | null>(null);
  // Fingers on the canvas, for the two-finger pinch.
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; mx: number; my: number; v: { x: number; y: number; k: number } } | null>(null);
  const longPress = useRef<number | undefined>(undefined);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const lastTapAdd = useRef(0);
  const lastCardTap = useRef<{ id: string; t: number; x: number; y: number } | null>(null);
  const pinches = useRef(0);
  const pinchEnd = useRef(0);
  // An arrow is selected on release, and not when a second finger joined (see LoopMarkerGlyph).
  const linkDown = useRef<{ id: number; x: number; y: number; pinches: number } | null>(null);
  const lastPointerType = useRef('');
  // Bullets stick to their previous choice; while an arrow is reshaped or a card is dragged they are frozen
  // exactly, so nothing jumps or flickers under the pointer.
  const lastPorts = useRef<Map<string, LinkPorts>>(new Map());
  const frozen = useRef<Map<string, LinkPorts> | null>(null);
  const ports = assignPorts(model, lastPorts.current);
  for (const [id, lp] of frozen.current ?? []) if (ports.has(id)) ports.set(id, lp);
  lastPorts.current = ports;
  const portsRef = useRef(ports);
  portsRef.current = ports;

  const toWorld = useCallback((cx: number, cy: number): Point => {
    const r = ref.current?.getBoundingClientRect();
    const v = vpRef.current;
    return { x: (cx - (r?.left ?? 0) - v.x) / v.k, y: (cy - (r?.top ?? 0) - v.y) / v.k };
  }, []);

  const fit = useCallback(() => {
    const el = ref.current;
    const { model: m, reserveRight = 0 } = propsRef.current;
    const fs = m.factors;
    if (!el) return;
    const w = Math.max(240, el.clientWidth - (el.clientWidth >= 720 ? reserveRight : 0));
    const h = el.clientHeight;
    if (fs.length === 0) {
      const k = textScaleRef.current;
      setVp({ x: w / 2 - (CARD_W / 2) * k, y: h / 2 - (CARD_H / 2) * k, k });
      return;
    }
    // Arrows can bow well outside the cards, so their middles count too.
    const byId = new Map(fs.map((f) => [f.id, f]));
    const assigned = assignPorts(m);
    const mids = m.links.flatMap((l) => {
      const a = byId.get(l.source);
      const b = byId.get(l.target);
      const lp = assigned.get(l.id);
      return a && b && lp ? [arcGeometry(l, a, b, lp).mid] : [];
    });
    const ns = m.notes ?? [];
    const xs = [...fs.flatMap((f) => [f.position.x, f.position.x + CARD_W]), ...mids.map((p) => p.x), ...ns.flatMap((n) => [n.position.x, n.position.x + n.width])];
    const ys = [...fs.flatMap((f) => [f.position.y, f.position.y + CARD_H]), ...mids.map((p) => p.y), ...ns.flatMap((n) => [n.position.y, n.position.y + 60])];
    const minX = Math.min(...xs) - 40;
    const minY = Math.min(...ys) - 40;
    const maxX = Math.max(...xs) + 40;
    const maxY = Math.max(...ys) + 40;
    const place = (top: number) => {
      const hh = h - top;
      const k = Math.max(ZOOM_MIN, Math.min((propsRef.current.maxZoom ?? 1.1) * textScaleRef.current, (w - 32) / (maxX - minX), (hh - 32) / (maxY - minY)));
      return { x: (w - (maxX - minX) * k) / 2 - minX * k, y: top + (hh - (maxY - minY) * k) / 2 - minY * k, k };
    };
    let v = place(0);
    const bar = propsRef.current.clearOf?.current?.getBoundingClientRect();
    if (bar && bar.width) {
      const r = el.getBoundingClientRect();
      const bx = bar.left - r.left;
      const by = bar.top - r.top;
      const under = (x: number, y: number, cw: number, ch: number) =>
        v.x + (x + cw) * v.k > bx && v.x + x * v.k < bx + bar.width && v.y + (y + ch) * v.k > by && v.y + y * v.k < by + bar.height;
      const top = by + bar.height - 16 + 8;
      if (h - top >= 120 && (fs.some((f) => under(f.position.x, f.position.y, CARD_W, CARD_H)) || ns.some((n) => under(n.position.x, n.position.y, n.width, 60))))
        v = place(top);
    }
    setVp(v);
  }, []);

  useLayoutEffect(() => fit(), [fitKey, props.reserveRight, fit]);

  const reveal = useCallback<CanvasApi['reveal']>((ids, inset) => {
    const el = ref.current;
    if (!el) return;
    const m = propsRef.current.model;
    const boxes = [
      ...m.factors.filter((f) => ids.factors.includes(f.id)).map((f) => ({ ...f.position, w: CARD_W, h: CARD_H })),
      ...(m.notes ?? [])
        .filter((n) => ids.notes.includes(n.id))
        .map((n) => ({ ...n.position, w: n.width, h: el.querySelector<HTMLElement>(`[data-note-id="${n.id}"]`)?.offsetHeight ?? 60 })),
    ];
    if (boxes.length === 0) return;
    const pad = 16;
    const minX = Math.min(...boxes.map((b) => b.x)) - pad;
    const minY = Math.min(...boxes.map((b) => b.y)) - pad;
    const maxX = Math.max(...boxes.map((b) => b.x + b.w)) + pad;
    const maxY = Math.max(...boxes.map((b) => b.y + b.h)) + pad;
    const left = 8;
    const right = el.clientWidth - 8;
    const top = inset.top;
    const bottom = el.clientHeight - inset.bottom;
    if (right - left < 80 || bottom - top < 80) return;
    const v = vpRef.current;
    const k = Math.max(ZOOM_MIN, Math.min(v.k, (right - left) / (maxX - minX), (bottom - top) / (maxY - minY)));
    // Keep the point at the centre of the cards where it was when zooming out, then move only as far as needed.
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    let x = v.x + cx * (v.k - k);
    let y = v.y + cy * (v.k - k);
    const shift = (lo: number, hi: number, from: number, to: number) =>
      hi - lo > to - from ? (from + to) / 2 - (lo + hi) / 2 : lo < from ? from - lo : hi > to ? to - hi : 0;
    x += shift(x + minX * k, x + maxX * k, left, right);
    y += shift(y + minY * k, y + maxY * k, top, bottom);
    if (x !== v.x || y !== v.y || k !== v.k) setVp({ x, y, k });
  }, []);

  useEffect(() => {
    if (!props.apiRef) return;
    props.apiRef.current = {
      fit,
      reveal,
      centerWorld: () => {
        const r = ref.current?.getBoundingClientRect();
        return toWorld((r?.left ?? 0) + (r?.width ?? 0) / 2, (r?.top ?? 0) + (r?.height ?? 0) / 2);
      },
    };
  }, [props.apiRef, fit, reveal, toWorld]);

  // Trackpad: two-finger scroll pans, pinch (ctrl + wheel) zooms around the pointer.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = vpRef.current;
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        const k = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, v.k * Math.exp(-e.deltaY * 0.01)));
        const px = e.clientX - r.left;
        const py = e.clientY - r.top;
        setVp({ k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k });
      } else {
        setVp({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceHeld.current = e.type === 'keydown';
    };
    const onBlur = () => {
      spaceHeld.current = false;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // F2 or Enter on a selected card edits its name.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const p = propsRef.current;
      if ((e.key !== 'F2' && e.key !== 'Enter') || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (p.mode !== 'edit' || p.group || p.selection?.kind !== 'factor' || isTyping(e)) return;
      if ((e.target as HTMLElement | null)?.closest?.('button, a, [role="button"]')) return;
      e.preventDefault();
      setEditingFactor(p.selection.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const zoomBy = (factor: number) => {
    const el = ref.current;
    if (!el) return;
    const v = vpRef.current;
    const k = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, v.k * factor));
    const px = el.clientWidth / 2;
    const py = el.clientHeight / 2;
    setVp({ k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k });
  };

  useEffect(() => {
    if (textScaleRef.current === textScale) return;
    const ratio = textScale / textScaleRef.current;
    textScaleRef.current = textScale;
    zoomBy(ratio);
  }, [textScale]);

  // What a drop here would draw: over a card that takes the arrow, the finished arrow; elsewhere it ends at the pointer.
  const previewPath = useCallback(
    (g: Extract<Gesture, { kind: 'connect' | 'redock' }>, clientX: number, clientY: number) => {
      const { model } = propsRef.current;
      const at = toWorld(clientX, clientY);
      const drop = dropAt(clientX, clientY);
      let link: CausalLink;
      let fixedPort: string | undefined;
      let end: 'source' | 'target' = 'target';
      if (g.kind === 'connect') {
        fixedPort = g.port;
        if (drop) link = newLink('preview', g.id, drop.factorId, { sourcePort: g.port, targetPort: drop.port });
        else link = newLink('preview', g.id, '');
      } else {
        const current = model.links.find((l) => l.id === g.id);
        if (!current) return null;
        end = g.end;
        fixedPort = portsRef.current.get(g.id)?.[g.end === 'source' ? 'target' : 'source'];
        const f = drop && model.factors.find((x) => x.id === drop.factorId);
        const port = f ? (drop.port ?? edgePort(f, at)) : undefined;
        link = f
          ? g.end === 'source'
            ? { ...current, source: f.id, sourcePort: port }
            : { ...current, target: f.id, targetPort: port }
          : current;
      }
      // The same checks as the store: no arrow onto its own card, no second arrow between the same two cards.
      const takes =
        drop &&
        link.source !== link.target &&
        !model.links.some((l) => l.id !== link.id && l.source === link.source && l.target === link.target);
      if (takes) return linkPreview(model, link, lastPorts.current);
      return fixedPort ? linkPreview(model, link, lastPorts.current, { end, at, port: fixedPort }) : null;
    },
    [toWorld],
  );

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      const g = gesture.current;
      if (!g || e.pointerId !== gesturePointer.current?.id) return;
      gesturePointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      const dx = e.clientX - g.sx;
      const dy = e.clientY - g.sy;
      if (!g.moved) {
        // A finger wobbles: a tap on empty canvas should stay a tap.
        if (Math.hypot(dx, dy) < (g.kind === 'pan' && e.pointerType === 'touch' ? TOUCH_SLOP : 3)) return;
        g.moved = true;
        if (g.kind === 'drag' || g.kind === 'curve' || g.kind === 'note' || g.kind === 'noteWidth') propsRef.current.onGestureStart?.();
      }
      const p = propsRef.current;
      if (g.kind === 'pan') setVp({ ...vpRef.current, x: g.vx + dx, y: g.vy + dy });
      else if (g.kind === 'box') setBox((b) => ({ from: g.from, to: toWorld(e.clientX, e.clientY), touch: b?.touch }));
      else if ((g.kind === 'drag' || g.kind === 'note') && g.origins) {
        const k = vpRef.current.k;
        // The card under the pointer snaps; the rest of the group keeps its distance to it.
        let sx = dx / k;
        let sy = dy / k;
        if (g.kind === 'drag') {
          const want = { x: Math.round(g.ox + sx), y: Math.round(g.oy + sy) };
          const snap = snapCard(p.model.factors, new Set(Object.keys(g.origins.factors)), want, SNAP_PX / k);
          setGuides(snap.guides);
          sx += snap.position.x - want.x;
          sy += snap.position.y - want.y;
        }
        const shift = (o: Record<string, Point>) =>
          Object.fromEntries(Object.entries(o).map(([id, q]) => [id, { x: Math.round(q.x + sx), y: Math.round(q.y + sy) }]));
        p.onPlaceCards?.(shift(g.origins.factors), shift(g.origins.notes));
      } else if (g.kind === 'drag') {
        const k = vpRef.current.k;
        const want = { x: Math.round(g.ox + dx / k), y: Math.round(g.oy + dy / k) };
        const snap = snapCard(p.model.factors, new Set([g.id]), want, SNAP_PX / k);
        setGuides(snap.guides);
        p.onMove?.(g.id, snap.position);
      } else if (g.kind === 'note') {
        const k = vpRef.current.k;
        p.onNotePlace?.(g.id, { position: { x: Math.round(g.ox + dx / k), y: Math.round(g.oy + dy / k) } });
      } else if (g.kind === 'noteWidth') {
        p.onNotePlace?.(g.id, { width: Math.min(640, Math.max(120, Math.round(g.ow + dx / vpRef.current.k))) });
      } else if (g.kind === 'curve') {
        const link = p.model.links.find((l) => l.id === g.id);
        const s = link && p.model.factors.find((f) => f.id === link.source);
        const tg = link && p.model.factors.find((f) => f.id === link.target);
        const lp = portsRef.current.get(g.id);
        if (s && tg && lp) p.onCurve?.(g.id, shapeFromPointer(s, tg, lp, toWorld(e.clientX, e.clientY)));
      } else {
        setGhost(previewPath(g, e.clientX, e.clientY));
      }
    },
    [toWorld, previewPath],
  );

  const onPointerUp = useCallback(
    (e: Pick<PointerEvent, 'type' | 'pointerId' | 'pointerType' | 'clientX' | 'clientY'>) => {
      if (e.pointerId !== gesturePointer.current?.id) return;
      gesturePointer.current = null;
      window.clearTimeout(longPress.current);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      // The browser or the OS can take over a touch gesture: keep what moved, but drop nothing anywhere.
      const cancelled = e.type === 'pointercancel';
      const g = gesture.current;
      gesture.current = null;
      frozen.current = null;
      setGuides([]);
      if (!g) return;
      const p = propsRef.current;
      if (g.kind === 'pan') {
        if (g.moved || cancelled) return;
        p.onSelect(null);
        // A double tap on empty canvas adds a variable, as a double-click does with a mouse.
        if (e.pointerType !== 'touch' || p.mode !== 'edit') return;
        const prev = lastTap.current;
        const now = performance.now();
        if (prev && now - prev.t < 350 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 24) {
          lastTap.current = null;
          lastTapAdd.current = now;
          const w = toWorld(e.clientX, e.clientY);
          p.onAddAt?.({ x: Math.round(w.x - CARD_W / 2), y: Math.round(w.y - CARD_H / 2) });
        } else lastTap.current = { t: now, x: e.clientX, y: e.clientY };
      } else if (g.kind === 'box') {
        setBox(null);
        if (!g.moved || cancelled) {
          p.onSelect(null);
          return;
        }
        // Everything that lies wholly inside the box is picked.
        const to = toWorld(e.clientX, e.clientY);
        const x0 = Math.min(g.from.x, to.x);
        const x1 = Math.max(g.from.x, to.x);
        const y0 = Math.min(g.from.y, to.y);
        const y1 = Math.max(g.from.y, to.y);
        const inside = (x: number, y: number, w: number, h: number) => x >= x0 && y >= y0 && x + w <= x1 && y + h <= y1;
        const factorIds = p.model.factors
          .filter((f) => !p.hidden?.has(f.id) && inside(f.position.x, f.position.y, CARD_W, CARD_H))
          .map((f) => f.id);
        const noteIds = (p.model.notes ?? [])
          .filter((n) => {
            const h = ref.current?.querySelector<HTMLElement>(`[data-note-id="${n.id}"]`)?.offsetHeight ?? 40;
            return inside(n.position.x, n.position.y, n.width, h);
          })
          .map((n) => n.id);
        p.onGroup?.(factorIds, noteIds);
      } else if (g.kind === 'drag') {
        if (g.moved) p.onGestureEnd?.();
        else if (!cancelled) {
          p.onSelect({ kind: 'factor', id: g.id });
          // A double tap on a card edits its name, as a double-click does with a mouse.
          if (e.pointerType !== 'touch') return;
          const prev = lastCardTap.current;
          const now = performance.now();
          if (prev?.id === g.id && now - prev.t < 350 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 24) {
            lastCardTap.current = null;
            setEditingFactor(g.id);
          } else lastCardTap.current = { id: g.id, t: now, x: e.clientX, y: e.clientY };
        }
      } else if (g.kind === 'curve') {
        if (g.moved) p.onGestureEnd?.();
        else if (!cancelled) p.onSelect({ kind: 'link', id: g.id });
      } else if (g.kind === 'note' || g.kind === 'noteWidth') {
        if (g.moved) p.onGestureEnd?.();
        else if (!cancelled) p.onSelect({ kind: 'note', id: g.id });
      } else {
        setGhost(null);
        const drop = g.moved && !cancelled ? dropAt(e.clientX, e.clientY) : null;
        if (!drop) return;
        if (g.kind === 'connect') p.onConnect?.(g.id, g.port, drop);
        else {
          // Dropped on a card but not on a bullet: the end docks exactly where it was let go, on the nearest edge.
          const f = drop.port ? undefined : p.model.factors.find((x) => x.id === drop.factorId);
          p.onRedock?.(g.id, g.end, f ? { ...drop, port: edgePort(f, toWorld(e.clientX, e.clientY)) } : drop);
        }
      }
    },
    [onPointerMove, toWorld],
  );

  const begin = (e: React.PointerEvent, g: Gesture) => {
    // The middle button pans; everything else works with the main button only.
    if (e.button !== 0 && !(g.kind === 'pan' && e.button === 1)) return;
    e.stopPropagation();
    gesture.current = g;
    gesturePointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    const all = portsRef.current;
    if (g.kind === 'curve') {
      const lp = all.get(g.id);
      frozen.current = lp ? new Map([[g.id, lp]]) : null;
    } else if (g.kind === 'drag' || g.kind === 'note' || g.kind === 'noteWidth') {
      // While a card moves every arrow keeps its bullets and only stretches; they are reconsidered on release.
      frozen.current = new Map(all);
    }
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  // A finger resting on empty canvas: after a moment, the drag draws a selection box instead of panning.
  const armLongPress = (e: React.PointerEvent) => {
    const sx = e.clientX;
    const sy = e.clientY;
    window.clearTimeout(longPress.current);
    longPress.current = window.setTimeout(() => {
      const g = gesture.current;
      const at = gesturePointer.current;
      if (g?.kind !== 'pan' || !at || Math.hypot(at.x - sx, at.y - sy) > TOUCH_SLOP) return;
      setVp({ ...vpRef.current, x: g.vx, y: g.vy });
      const from = toWorld(sx, sy);
      gesture.current = { kind: 'box', sx, sy, from, moved: false };
      setBox({ from, to: from, touch: true });
    }, LONG_PRESS_MS);
  };

  // Two fingers pinch to zoom and move together to pan, wherever they land; a gesture the first finger
  // started is ended as if the browser had taken it over.
  const onTouchDown = (e: React.PointerEvent) => {
    lastPointerType.current = e.pointerType;
    if (e.pointerType !== 'touch') return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.current.size !== 2) {
      if (touches.current.size > 2) e.stopPropagation();
      return;
    }
    e.stopPropagation();
    const at = gesturePointer.current;
    if (at) onPointerUp({ type: 'pointercancel', pointerId: at.id, pointerType: 'touch', clientX: at.x, clientY: at.y });
    const [a, b] = [...touches.current.values()];
    const r = ref.current!.getBoundingClientRect();
    pinches.current++;
    pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, v: vpRef.current };
  };

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (!touches.current.has(e.pointerId)) return;
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pc = pinch.current;
      const el = ref.current;
      if (!pc || !el || touches.current.size < 2) return;
      const [a, b] = [...touches.current.values()];
      const r = el.getBoundingClientRect();
      const k = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, (pc.v.k * Math.hypot(a.x - b.x, a.y - b.y)) / pc.d));
      const mx = (a.x + b.x) / 2 - r.left;
      const my = (a.y + b.y) / 2 - r.top;
      setVp({ k, x: mx - ((pc.mx - pc.v.x) / pc.v.k) * k, y: my - ((pc.my - pc.v.y) / pc.v.k) * k });
    };
    const up = (e: PointerEvent) => {
      if (!touches.current.delete(e.pointerId)) return;
      if (touches.current.size < 2 && pinch.current) {
        pinch.current = null;
        pinchEnd.current = performance.now();
      }
    };
    // Safari ends a two-finger gesture with a click between the fingers; it must not press whatever lies there.
    const click = (e: MouseEvent) => {
      if (performance.now() - pinchEnd.current > 500) return;
      e.preventDefault();
      e.stopPropagation();
    };
    // In iPad portrait the first tap on a comment or card opens the side panel over it, and Safari sends the second
    // tap only as click and dblclick, which then land on the panel: edit the comment or name underneath.
    const dblclick = (e: MouseEvent) => {
      const p = propsRef.current;
      if (lastPointerType.current !== 'touch' || p.mode !== 'edit' || ref.current?.contains(e.target as Node)) return;
      const hit = document
        .elementsFromPoint(e.clientX, e.clientY)
        .find((el) => el instanceof HTMLElement && (el.dataset.noteId || el.dataset.factorId) && ref.current?.contains(el));
      if (!(hit instanceof HTMLElement)) return;
      e.preventDefault();
      e.stopPropagation();
      if (hit.dataset.noteId) {
        p.onSelect(null);
        setEditingNote(hit.dataset.noteId);
      } else setEditingFactor(hit.dataset.factorId!);
    };
    window.addEventListener('dblclick', dblclick, true);
    window.addEventListener('click', click, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('click', click, true);
      window.removeEventListener('dblclick', dblclick, true);
      window.clearTimeout(longPress.current);
    };
  }, []);

  useEffect(
    () => () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    },
    [onPointerMove, onPointerUp],
  );

  const edit = mode === 'edit';
  const group = edit ? props.group : null;
  // Dragging a card of the group takes the whole group along.
  const groupOrigins = (): Origins | undefined => {
    if (!group) return undefined;
    const pick = <T extends { id: string; position: Point }>(items: T[], ids: string[]) =>
      Object.fromEntries(items.filter((x) => ids.includes(x.id)).map((x) => [x.id, x.position]));
    return { factors: pick(model.factors, group.factors), notes: pick(model.notes ?? [], group.notes) };
  };
  const byId = new Map(model.factors.map((f) => [f.id, f]));
  const usedPorts = new Map<string, Set<string>>();
  for (const l of model.links) {
    const lp = ports.get(l.id);
    if (!lp || props.hidden?.has(l.source) || props.hidden?.has(l.target)) continue;
    usedPorts.set(l.source, (usedPorts.get(l.source) ?? new Set()).add(lp.source));
    usedPorts.set(l.target, (usedPorts.get(l.target) ?? new Set()).add(lp.target));
  }
  const maxSignal = signals ? Math.max(0.05, ...Object.values(signals).map(Math.abs)) : 1;
  const grid = 22 * vp.k;
  const selectedLink = selection?.kind === 'link' ? model.links.find((l) => l.id === selection.id) : undefined;
  const arcs = model.links.flatMap((l) => {
    if (props.hidden?.has(l.source) || props.hidden?.has(l.target)) return [];
    const s = byId.get(l.source);
    const tg = byId.get(l.target);
    const lp = ports.get(l.id);
    return s && tg && lp ? [{ l, s, geo: arcGeometry(l, s, tg, lp) }] : [];
  });
  const isActive = (id: string) => selectedLink?.id === id || (gesture.current?.kind === 'curve' && gesture.current.id === id);

  return (
    <div
      ref={ref}
      className="relative h-full w-full touch-none select-none overflow-hidden bg-canvas [-webkit-touch-callout:none]"
      style={{
        backgroundImage: 'radial-gradient(var(--color-border) 1px, transparent 1.2px)',
        backgroundSize: `${grid}px ${grid}px`,
        backgroundPosition: `${vp.x}px ${vp.y}px`,
      }}
      onPointerDownCapture={onTouchDown}
      onPointerDown={(e) => {
        // In edit mode a mouse drag on empty canvas draws a selection box; a finger, the middle button or Space pans.
        // A finger that rests a moment before dragging draws the box too.
        if (edit && e.button === 0 && e.pointerType !== 'touch' && !spaceHeld.current)
          begin(e, { kind: 'box', sx: e.clientX, sy: e.clientY, from: toWorld(e.clientX, e.clientY), moved: false });
        else {
          begin(e, { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: vp.x, vy: vp.y, moved: false });
          if (edit && e.pointerType === 'touch' && gesture.current?.kind === 'pan') armLongPress(e);
        }
      }}
      onDoubleClick={(e) => {
        // Touch has its own double tap (see onPointerUp), so a synthesised dblclick does not add a second card.
        // Safari on iPad sends a quick second tap only as click and dblclick, so then the dblclick adds it.
        const touchAdded = lastPointerType.current === 'touch' && performance.now() - lastTapAdd.current < 1000;
        if (!edit || touchAdded || (e.target as HTMLElement).closest('[data-factor-id],[data-link-id],[data-note-id],[data-ui]')) return;
        const w = toWorld(e.clientX, e.clientY);
        props.onAddAt?.({ x: Math.round(w.x - CARD_W / 2), y: Math.round(w.y - CARD_H / 2) });
      }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        // --zoom lets a bullet's touch area keep its size on screen at any zoom (src/index.css).
        style={{ transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.k})`, '--zoom': vp.k } as React.CSSProperties}
      >
        {/* Below the cards: only the wide, invisible hit lines of the arrows, so a click on an arrow selects it. */}
        <svg className="pointer-events-none absolute overflow-visible" style={{ left: 0, top: 0 }} width={1} height={1} aria-hidden>
          {arcs.map(({ l, geo }) => (
            <g
              key={l.id}
              data-link-id={l.id}
              onPointerEnter={() => setHoverLink(l.id)}
              onPointerLeave={() => setHoverLink((h) => (h === l.id ? null : h))}
            >
              <path
                d={geo.pathD}
                fill="none"
                stroke="transparent"
                strokeWidth={16}
                style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  linkDown.current = { id: e.pointerId, x: e.clientX, y: e.clientY, pinches: pinches.current };
                }}
                onPointerUp={(e) => {
                  const d = linkDown.current;
                  linkDown.current = null;
                  if (d?.id === e.pointerId && d.pinches === pinches.current && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= TOUCH_SLOP) props.onSelect({ kind: 'link', id: l.id });
                }}
              />
            </g>
          ))}
        </svg>

        {model.factors.filter((f) => !props.hidden?.has(f.id)).map((f) => (
          <FactorCard
            key={f.id}
            factor={f}
            x={readFactor(f, values?.[f.id] ?? f.initial).ratio}
            text={reading(f, values?.[f.id] ?? f.initial)}
            cue={noLimits ? limitCue(f, values?.[f.id] ?? f.initial) : null}
            selected={(selection?.kind === 'factor' && selection.id === f.id) || (group?.factors.includes(f.id) ?? false)}
            watched={watchId === f.id}
            dimmed={props.highlight !== undefined && !props.highlight.factors.has(f.id)}
            edit={edit}
            used={usedPorts.get(f.id)}
            portTitle={t('canvas.connect')}
            onPointerDown={(e) =>
              begin(e, {
                kind: 'drag',
                id: f.id,
                sx: e.clientX,
                sy: e.clientY,
                ox: f.position.x,
                oy: f.position.y,
                moved: false,
                origins: group?.factors.includes(f.id) ? groupOrigins() : undefined,
              })
            }
            onPortDown={(e, port) =>
              begin(e, { kind: 'connect', id: f.id, port, from: portPoint(f, port), sx: e.clientX, sy: e.clientY, moved: false })
            }
            onClickRun={() => props.onSelect({ kind: 'factor', id: f.id })}
            editing={edit && editingFactor === f.id}
            onStartEditing={() => setEditingFactor(f.id)}
            onRename={(label) => {
              setEditingFactor(null);
              const next = label?.trim();
              if (next && next !== f.label) props.onRename?.(f.id, next);
            }}
          />
        ))}

        {(model.notes ?? []).map((n) => (
          <NoteBox
            key={n.id}
            note={n}
            edit={edit}
            selected={(selection?.kind === 'note' && selection.id === n.id) || (group?.notes.includes(n.id) ?? false)}
            editing={edit && (editingNote === n.id || (selection?.kind === 'note' && selection.id === n.id && n.text === ''))}
            placeholder={t('canvas.notePlaceholder')}
            resizeTitle={t('canvas.noteResize')}
            onPointerDown={(e) =>
              begin(e, {
                kind: 'note',
                id: n.id,
                sx: e.clientX,
                sy: e.clientY,
                ox: n.position.x,
                oy: n.position.y,
                moved: false,
                origins: group?.notes.includes(n.id) ? groupOrigins() : undefined,
              })
            }
            onResizeDown={(e) => begin(e, { kind: 'noteWidth', id: n.id, sx: e.clientX, sy: e.clientY, ow: n.width, moved: false })}
            onStartEditing={() => setEditingNote(n.id)}
            onCommit={(text) => {
              setEditingNote(null);
              props.onNoteText?.(n.id, text);
            }}
          />
        ))}

        {/* Above the cards and comments: the arrows themselves, so an arrow is never hidden behind anything. */}
        <svg className="pointer-events-none absolute overflow-visible" style={{ left: 0, top: 0 }} width={1} height={1} aria-hidden>
          {/* Loop identifiers below the arrows, so an arrow and its curve handle stay on top of them. */}
          {props.markers?.map((m) => (
            <LoopMarkerGlyph
              key={m.key}
              marker={m}
              active={props.activeMarker === m.key}
              dimmed={props.activeMarker !== undefined && props.activeMarker !== m.key}
              onClick={props.onMarkerClick ? () => props.onMarkerClick?.(m.key) : undefined}
              pinches={pinches}
            />
          ))}
          {/* The arrow being worked on (selected or reshaped) is drawn last, above the other arrows. */}
          {[...arcs].sort((a, b) => Number(isActive(a.l.id)) - Number(isActive(b.l.id))).map(({ l, s: src, geo }) => {
            const selected = selectedLink?.id === l.id || (group?.links.includes(l.id) ?? false);
            const hl = props.highlight?.links.get(l.id);
            const dimmed = props.highlight !== undefined && !hl;
            const stroke = selected ? 'var(--color-signature)' : (hl ?? 'var(--color-ink-soft)');
            const sig = signals ? Math.min(1, Math.abs(signals[l.id] ?? 0) / maxSignal) : 0;
            const lit = props.lit === l.id;
            const width = 1.8 + sig * 1.8 + (hl ? 0.9 : 0) + (lit ? 2.6 : 0);
            const deg = (geo.arrowAngleRad * 180) / Math.PI;
            const marks = l.delay === 'instant' ? 0 : l.delay === 'short' ? 2 : 3;
            const held = gesture.current?.kind === 'curve' && gesture.current.id === l.id;
            const showHandle = edit && (selected || held || hoverLink === l.id);
            return (
              <g
                key={l.id}
                data-link-visual={l.id}
                data-lit={lit ? '' : undefined}
                opacity={dimmed ? 0.2 : props.lit !== undefined && hl && !lit ? 0.45 : 1}
              >
                <path
                  d={geo.pathD}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={width}
                  strokeLinecap="round"
                  strokeDasharray={l.polarity === -1 ? '7 5' : undefined}
                />
                {l.limit ? (
                  // A limit arrow ends in a bar, the mark for a brake (B-065).
                  <g data-limit-head transform={`translate(${geo.end.x} ${geo.end.y}) rotate(${deg})`}>
                    <line x1={-2} y1={-8} x2={-2} y2={8} stroke={stroke} strokeWidth={3.2} strokeLinecap="round" />
                  </g>
                ) : (
                  <polygon points="0,0 -11,-5.5 -11,5.5" fill={stroke} transform={`translate(${geo.end.x} ${geo.end.y}) rotate(${deg})`} />
                )}
                {props.flowing && sig > 0.06 && (
                  <FlowDots
                    path={geo.pathD}
                    strength={sig}
                    delay={l.delay}
                    color={tintLine(src.tint) ?? stroke}
                    opposite={l.polarity === -1}
                  />
                )}
                {marks > 0 && (
                  <g transform={`translate(${geo.delayPos.x} ${geo.delayPos.y}) rotate(${geo.delayAngleDeg})`}>
                    {Array.from({ length: marks }, (_, i) => (
                      <line
                        key={i}
                        x1={(i - (marks - 1) / 2) * 4.5}
                        x2={(i - (marks - 1) / 2) * 4.5}
                        y1={-7}
                        y2={7}
                        stroke={stroke}
                        strokeWidth={2}
                        strokeLinecap="round"
                      />
                    ))}
                  </g>
                )}
                <g transform={`translate(${geo.polarityPos.x} ${geo.polarityPos.y})`}>
                  <circle r={8.5} fill="var(--color-surface)" stroke={stroke} strokeWidth={1.4} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={700} fill={stroke} y={0.5}>
                    {l.limit ? '⊣' : polaritySymbol(l.polarity, notation)}
                  </text>
                </g>
                {edit && (
                  <circle
                    cx={geo.mid.x}
                    cy={geo.mid.y}
                    r={showHandle ? 6.5 : 10}
                    fill={showHandle ? 'var(--color-surface)' : 'transparent'}
                    stroke={showHandle ? 'var(--color-signature)' : 'transparent'}
                    strokeWidth={2}
                    style={{ pointerEvents: 'all', cursor: 'grab' }}
                    onPointerEnter={() => setHoverLink(l.id)}
                    onPointerLeave={() => setHoverLink((h) => (h === l.id ? null : h))}
                    onPointerDown={(e) => begin(e, { kind: 'curve', id: l.id, sx: e.clientX, sy: e.clientY, moved: false })}
                  >
                    <title>{t('canvas.reshape')}</title>
                  </circle>
                )}
              </g>
            );
          })}
          {guides.map((gd) => (
            <line
              key={gd.axis}
              x1={gd.axis === 'x' ? gd.at : gd.from}
              x2={gd.axis === 'x' ? gd.at : gd.to}
              y1={gd.axis === 'x' ? gd.from : gd.at}
              y2={gd.axis === 'x' ? gd.to : gd.at}
              stroke="var(--color-signature)"
              strokeOpacity={0.55}
              strokeWidth={1}
              strokeDasharray="4 4"
            />
          ))}
          {ghost && (
            <path data-link-preview d={ghost} fill="none" stroke="var(--color-signature)" strokeWidth={2} strokeDasharray="5 5" />
          )}
        </svg>

        {box?.touch && (
          <div
            className="pointer-events-none absolute size-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand bg-brand/15"
            style={{ left: box.from.x, top: box.from.y }}
            aria-hidden
          />
        )}
        {box && (
          <div
            className="pointer-events-none absolute rounded-[3px] border border-brand bg-brand/10"
            style={{
              left: Math.min(box.from.x, box.to.x),
              top: Math.min(box.from.y, box.to.y),
              width: Math.abs(box.to.x - box.from.x),
              height: Math.abs(box.to.y - box.from.y),
            }}
          />
        )}

        {edit && selectedLink && (
          <EndHandles
            link={selectedLink}
            ports={ports.get(selectedLink.id)}
            byId={byId}
            title={t('canvas.redock')}
            onDown={(e, end, from) =>
              begin(e, { kind: 'redock', id: selectedLink.id, end, from, sx: e.clientX, sy: e.clientY, moved: false })
            }
          />
        )}
      </div>

      <div
        data-ui
        data-zoom-bar
        className="absolute bottom-3 left-3 flex items-center gap-0.5 rounded-md border border-line bg-card p-0.5 shadow-[var(--shadow-sm)]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <ToolButton title={t('canvas.zoomOut')} onClick={() => zoomBy(1 / 1.2)}>
          <Minus className="size-3.5" aria-hidden />
        </ToolButton>
        <span className="w-10 text-center text-[11px] tabular text-fg-soft">{Math.round(vp.k * 100)}%</span>
        <ToolButton title={t('canvas.zoomIn')} onClick={() => zoomBy(1.2)}>
          <Plus className="size-3.5" aria-hidden />
        </ToolButton>
        <ToolButton title={t('canvas.fit')} onClick={fit}>
          <Maximize className="size-3.5" aria-hidden />
        </ToolButton>
      </div>
    </div>
  );
}

/** A commentary text box. Double-click to write in it; drag to move; the right edge sets its width. */
function NoteBox({
  note,
  edit,
  selected,
  editing,
  placeholder,
  resizeTitle,
  onPointerDown,
  onResizeDown,
  onStartEditing,
  onCommit,
}: {
  note: CanvasNote;
  edit: boolean;
  selected: boolean;
  editing: boolean;
  placeholder: string;
  resizeTitle: string;
  onPointerDown: (e: React.PointerEvent) => void;
  onResizeDown: (e: React.PointerEvent) => void;
  onStartEditing: () => void;
  onCommit: (text: string) => void;
}) {
  return (
    <div
      data-note-id={note.id}
      className={[
        'group absolute rounded-[10px] border px-3 py-2 text-[13px] leading-snug text-fg-soft shadow-[var(--card-shadow)]',
        tintFill(note.tint) ? '' : 'border-dashed bg-card/90',
        edit ? 'cursor-grab active:cursor-grabbing' : '',
        selected ? 'border-brand ring-2 ring-brand/30' : tintFill(note.tint) ? '' : 'border-line-strong',
      ].join(' ')}
      style={{
        left: note.position.x,
        top: note.position.y,
        width: note.width,
        background: tintWash(note.tint),
        borderColor: selected ? undefined : tintLine(note.tint),
      }}
      onPointerDown={edit && !editing ? onPointerDown : (e) => e.stopPropagation()}
      onDoubleClick={edit ? (e) => (e.stopPropagation(), onStartEditing()) : undefined}
    >
      {editing ? (
        <textarea
          autoFocus
          defaultValue={note.text}
          placeholder={placeholder}
          rows={Math.max(2, note.text.split('\n').length)}
          className="block w-full resize-none border-0 bg-transparent p-0 text-[13px] leading-snug text-fg outline-none select-text"
          onBlur={(e) => onCommit(e.currentTarget.value.trim())}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) e.currentTarget.blur();
          }}
          onInput={(e) => {
            const el = e.currentTarget;
            el.style.height = 'auto';
            el.style.height = `${el.scrollHeight}px`;
          }}
        />
      ) : (
        <div className="break-words">
          <Markdown text={note.text} />
        </div>
      )}
      {edit && !editing && (
        <span
          title={resizeTitle}
          data-touch-show={selected || undefined}
          data-note-resize
          className="absolute -right-1.5 top-1/2 h-6 w-3 -translate-y-1/2 cursor-ew-resize opacity-0 group-hover:opacity-100"
          onPointerDown={onResizeDown}
        >
          <span className="mx-auto block h-full w-1 rounded-full bg-brand/60" />
        </span>
      )}
    </div>
  );
}

const FLOW_SECONDS = { instant: 1.1, short: 1.8, long: 2.8 } as const;

/**
 * Signal travelling along an arrow: one to three dots moving from cause to effect. Slower on delayed links, so
 * a delay is something you see. An opposite link carries hollow dots.
 */
function FlowDots({
  path,
  strength,
  delay,
  color,
  opposite,
}: {
  path: string;
  strength: number;
  delay: keyof typeof FLOW_SECONDS;
  color: string;
  opposite: boolean;
}) {
  const count = strength > 0.66 ? 3 : strength > 0.33 ? 2 : 1;
  const dur = FLOW_SECONDS[delay];
  return (
    <g opacity={0.45 + strength * 0.55}>
      {Array.from({ length: count }, (_, i) => (
        <circle
          key={i}
          r={4.2 + strength * 2.4}
          style={{ fill: opposite ? 'var(--color-surface)' : color, stroke: color }}
          strokeWidth={opposite ? 1.8 : 0}
        >
          <animateMotion dur={`${dur}s`} begin={`${(-i * dur) / count}s`} repeatCount="indefinite" path={path} />
        </circle>
      ))}
    </g>
  );
}

const LOOP_COLOR = { R: 'var(--loop-reinforcing)', B: 'var(--loop-balancing)' } as const;

/** The standard CLD loop identifier: a circular arrow in the loop's direction around its code. */
function LoopMarkerGlyph({
  marker,
  active,
  dimmed,
  onClick,
  pinches,
}: {
  marker: LoopMarker;
  active: boolean;
  dimmed: boolean;
  onClick?: () => void;
  pinches: React.RefObject<number>;
}) {
  // Opens on release, and not when a second finger joined: opening the panel at once would put it under that finger.
  const down = useRef<{ id: number; x: number; y: number; pinches: number } | null>(null);
  const color = LOOP_COLOR[marker.type];
  const r = active ? 15 : 12.5;
  // An arc of 300 degrees ending top-right, with its arrowhead pointing along the turn.
  const a0 = (-60 * Math.PI) / 180;
  const a1 = (-120 * Math.PI) / 180 + 2 * Math.PI;
  const p0 = { x: r * Math.cos(a0), y: r * Math.sin(a0) };
  const p1 = { x: r * Math.cos(a1), y: r * Math.sin(a1) };
  const tangentDeg = (a1 * 180) / Math.PI + 90;
  return (
    <g
      transform={`translate(${marker.point.x} ${marker.point.y})`}
      opacity={dimmed ? 0.35 : 1}
      style={{ pointerEvents: onClick ? 'all' : 'none', cursor: onClick ? 'pointer' : 'default' }}
      onPointerDown={(e) => {
        if (!onClick) return;
        e.stopPropagation();
        down.current = { id: e.pointerId, x: e.clientX, y: e.clientY, pinches: pinches.current };
      }}
      onPointerUp={(e) => {
        const d = down.current;
        down.current = null;
        if (onClick && d?.id === e.pointerId && d.pinches === pinches.current && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= TOUCH_SLOP) onClick();
      }}
    >
      {marker.resting && <title>{marker.resting}</title>}
      <circle r={r + 5} fill="var(--color-surface)" fillOpacity={0.92} />
      {/* At rest in this run (B-108): a dashed ring around the marker, and the arrow itself dashed. */}
      {marker.resting && <circle data-loop-resting={marker.key} r={r + 5} fill="none" stroke={color} strokeWidth={1.2} strokeDasharray="2 3" />}
      <g transform={marker.clockwise ? undefined : 'scale(-1 1)'}>
        <path
          d={`M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 1 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`}
          fill="none"
          stroke={color}
          strokeWidth={active ? 2.4 : 1.8}
          strokeLinecap="round"
          strokeDasharray={marker.resting ? '4 3' : undefined}
        />
        <polygon points="0,0 -6,-3.5 -6,3.5" fill={color} transform={`translate(${p1.x} ${p1.y}) rotate(${tangentDeg})`} />
      </g>
      <text textAnchor="middle" dominantBaseline="central" fontSize={active ? 11.5 : 10} fontWeight={700} fill={color}>
        {marker.code}
      </text>
    </g>
  );
}

/** The two ends of the selected arrow, as handles you can drag to another bullet. */
function EndHandles({
  link,
  ports,
  byId,
  title,
  onDown,
}: {
  link: { source: string; target: string };
  ports: LinkPorts | undefined;
  byId: Map<string, Factor>;
  title: string;
  onDown: (e: React.PointerEvent, end: 'source' | 'target', from: Point) => void;
}) {
  const s = byId.get(link.source);
  const tg = byId.get(link.target);
  if (!s || !tg || !ports) return null;
  const ends = [
    { end: 'source' as const, at: portPoint(s, ports.source), from: portPoint(tg, ports.target) },
    { end: 'target' as const, at: portPoint(tg, ports.target), from: portPoint(s, ports.source) },
  ];
  return (
    <>
      {ends.map(({ end, at, from }) => (
        <span
          key={end}
          title={title}
          className="absolute z-10 flex size-5 -translate-x-1/2 -translate-y-1/2 cursor-move items-center justify-center"
          style={{ left: at.x, top: at.y }}
          onPointerDown={(e) => onDown(e, end, from)}
        >
          <span className="size-3 rounded-full border-2 border-card bg-brand shadow-sm" />
        </span>
      ))}
    </>
  );
}

export function ToolButton({
  title,
  onClick,
  disabled,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="flex size-7 items-center justify-center rounded-[5px] text-fg-soft transition-colors hover:bg-canvas-alt hover:text-fg disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

/** A data variable (B-048) shows an icon; one whose series was left out of this copy says so in words. */
function DataBadge({ factor }: { factor: Factor }) {
  const { t } = useT();
  if (lacksSeries(factor)) {
    return (
      <span
        data-data-variable="missing"
        title={t('data.card.missing.long')}
        className="mt-0.5 flex shrink-0 items-center gap-0.5 rounded-full bg-warn/12 px-1.5 text-[10.5px] font-semibold leading-4 text-warn"
      >
        <Database className="size-3" aria-hidden />
        {t('data.card.missing')}
      </span>
    );
  }
  return (
    <span data-data-variable="series" title={t('data.card.follows')} className="mt-0.5 shrink-0 text-fg-faint">
      <Database className="size-3.5" aria-label={t('data.card.follows')} />
    </span>
  );
}

function FactorCard({
  factor,
  x,
  text,
  cue,
  selected,
  watched,
  dimmed,
  edit,
  used,
  portTitle,
  onPointerDown,
  onPortDown,
  onClickRun,
  editing,
  onStartEditing,
  onRename,
}: {
  factor: Factor;
  /** How full the bar or ring is, 0..1 of the variable's scale; the text says when the value is beyond it. */
  x: number;
  text: string;
  /** Past a limit under No limits (B-112): said in words instead of the bar, which cannot show it. */
  cue: { side: 'above' | 'below'; value: string; text: string; short: string } | null;
  selected: boolean;
  watched: boolean;
  dimmed: boolean;
  edit: boolean;
  used: Set<string> | undefined;
  portTitle: string;
  onPointerDown: (e: React.PointerEvent) => void;
  onPortDown: (e: React.PointerEvent, port: string) => void;
  onClickRun: () => void;
  editing: boolean;
  onStartEditing: () => void;
  /** The edited name, or null when the edit was cancelled. */
  onRename: (label: string | null) => void;
}) {
  const cancelled = useRef(false);
  const RoleIcon = factor.role === 'lever' ? SlidersHorizontal : factor.role === 'external' ? Cloud : null;
  // A stock shows how full it is as a ring; every other variable as a bar.
  const stock = factor.role === 'dynamic' && factor.kind === 'stock';
  const colour = tintLine(factor.tint) ?? (watched ? 'var(--color-signature)' : 'var(--color-ink-faint)');
  return (
    <div
      data-factor-id={factor.id}
      className={[
        'group absolute rounded-[14px] border bg-card shadow-[var(--card-shadow)] transition-[box-shadow,border-color,opacity] duration-[var(--duration)]',
        dimmed ? 'opacity-35' : '',
        edit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
        selected ? 'border-brand ring-2 ring-brand/35' : watched ? 'border-brand/70' : 'border-line hover:border-line-strong',
      ].join(' ')}
      style={{ left: factor.position.x, top: factor.position.y, width: CARD_W, height: CARD_H, background: tintFill(factor.tint) }}
      onPointerDown={editing ? (e) => e.stopPropagation() : edit ? onPointerDown : (e) => (e.stopPropagation(), onClickRun())}
      onDoubleClick={edit ? (e) => (e.stopPropagation(), onStartEditing()) : undefined}
    >
      <div className="relative flex items-start gap-1.5 px-3 pt-2.5">
        {editing ? (
          <input
            autoFocus
            defaultValue={factor.label}
            aria-label={factor.label}
            // The touch rule's 44 px minimum would push the field over the bar; the field is already where the finger is.
            style={{ minHeight: 0 }}
            className="-mx-1 -my-0.5 min-w-0 flex-1 rounded-[4px] bg-canvas px-1 py-0.5 text-[13.5px] font-semibold leading-[1.2] text-fg outline-none ring-1 ring-brand select-text"
            onFocus={(e) => {
              cancelled.current = false;
              e.currentTarget.select();
            }}
            onBlur={(e) => onRename(cancelled.current ? null : e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              else if (e.key === 'Escape') {
                cancelled.current = true;
                e.currentTarget.blur();
              }
            }}
          />
        ) : (
          <span className="line-clamp-2 flex-1 text-[13.5px] font-semibold leading-[1.2] text-fg">{factor.label}</span>
        )}
        {isDataVariable(factor) && <DataBadge factor={factor} />}
        {RoleIcon && (
          <RoleIcon className={`mt-0.5 size-3.5 shrink-0 ${factor.role === 'lever' ? 'text-brand' : 'text-fg-faint'}`} aria-hidden />
        )}
      </div>
      {cue ? (
        <div
          data-limit-cue={cue.side}
          className="absolute inset-x-3 bottom-2 flex flex-col text-[11px] leading-[13px] text-fg"
          title={cue.text}
          aria-label={cue.text}
          role="note"
        >
          <span className="flex items-center gap-1 font-semibold tabular" aria-hidden>
            {cue.side === 'above' ? (
              <ArrowUpToLine className="size-3 shrink-0" style={{ color: colour }} strokeWidth={2.5} aria-hidden />
            ) : (
              <ArrowDownToLine className="size-3 shrink-0" style={{ color: colour }} strokeWidth={2.5} aria-hidden />
            )}
            {cue.value}
          </span>
          <span className="min-w-0 truncate tabular" aria-hidden>{cue.short}</span>
        </div>
      ) : (
      <div className="absolute inset-x-3 bottom-2.5 flex items-center gap-2">
        {stock ? (
          <svg viewBox="0 0 20 20" className="-my-1.5 size-[26px] shrink-0 -rotate-90" aria-hidden>
            <circle cx="10" cy="10" r="7.5" fill="none" strokeWidth="3" className="stroke-canvas-alt" />
            <circle
              cx="10"
              cy="10"
              r="7.5"
              fill="none"
              strokeWidth="3"
              strokeLinecap={x > 0.01 ? 'round' : 'butt'}
              pathLength={100}
              strokeDasharray={`${Math.round(x * 100)} 100`}
              stroke={colour}
            />
          </svg>
        ) : (
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas-alt">
            <div className="h-full rounded-full" style={{ width: `${Math.round(x * 100)}%`, background: colour }} />
          </div>
        )}
        {stock && <span className="flex-1" />}
        <span className="whitespace-nowrap text-[11px] tabular text-fg-soft">{text}</span>
      </div>
      )}

      {/* Connector bullets. Bullets with an arrow always show; in edit mode the free ones appear on hover. */}
      {[...PORTS.map((p) => p.id), ...[...(used ?? [])].filter((id) => id.includes(':'))].map((id) => {
        const p = { id, ...portOffset(id) };
        const isUsed = used?.has(p.id) ?? false;
        if (!edit && !isUsed) return null;
        return (
          <span
            key={p.id}
            data-port={p.id}
            title={edit ? portTitle : undefined}
            className={[
              'absolute flex size-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center',
              edit ? 'cursor-crosshair' : '',
              isUsed || selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
            ].join(' ')}
            style={{ left: p.x, top: p.y }}
            onPointerDown={edit ? (e) => onPortDown(e, p.id) : undefined}
          >
            <span
              className={[
                'size-[9px] rounded-full border-[1.5px] bg-card transition-transform',
                isUsed ? 'border-[var(--color-ink-soft)]' : 'border-brand',
                edit ? 'hover:scale-150 hover:border-brand hover:bg-brand' : '',
              ].join(' ')}
            />
            {/* Touch only: an invisible area of 46 screen px that reaches out past the card's edge. */}
            {edit && <span data-port-hit data-side={p.side} aria-hidden />}
          </span>
        );
      })}
    </div>
  );
}
