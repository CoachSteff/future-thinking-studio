import type { CausalLink, Factor, ScenarioModel } from '../engine/types';

export const CARD_W = 176;
export const CARD_H = 76;

/**
 * Curvature bows an arrow sideways, as a share of its length; skew slides the bend along it. Arrows also leave
 * and enter their bullets at a right angle to the card edge, so they flow on their own. The small minimum keeps a
 * faint bend between facing bullets without a visible jump when the bend crosses over.
 */
export const MIN_CURVATURE = 0.04;
export const MAX_CURVATURE = 6;
export const MAX_SKEW = 6;
export const DEFAULT_CURVATURE = 0.12;

/** A free spot on the map near the existing cards, row by row, so a new card never lands on another one. */
export function freeSpot(m: ScenarioModel, w = CARD_W, h = CARD_H): { x: number; y: number } {
  const boxes = [
    ...m.factors.map((f) => ({ x: f.position.x, y: f.position.y, w: CARD_W, h: CARD_H })),
    ...(m.notes ?? []).map((n) => ({ x: n.position.x, y: n.position.y, w: n.width, h: 80 })),
  ];
  if (boxes.length === 0) return { x: 0, y: 0 };
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const gap = 48;
  const clear = (x: number, y: number) =>
    boxes.every((b) => x + w + gap <= b.x || b.x + b.w + gap <= x || y + h + gap <= b.y || b.y + b.h + gap <= y);
  for (let row = 0; row < 40; row++)
    for (let col = 0; col < 6; col++) {
      const x = minX + col * (CARD_W + 2 * gap);
      const y = minY + row * (CARD_H + 2 * gap);
      if (clear(x, y)) return { x, y };
    }
  return { x: minX, y: Math.max(...boxes.map((b) => b.y + b.h)) + gap };
}

/**
 * A new arrow as it is created on release, and as its dashed preview is drawn while dragging. A link back along
 * an existing one has its chord reversed, so the same curvature bows it to the other side: a lens.
 */
export function newLink(id: string, source: string, target: string, ports: { sourcePort?: string; targetPort?: string } = {}): CausalLink {
  return {
    id,
    source,
    target,
    polarity: 1,
    strength: 'normal',
    delay: 'instant',
    curvature: DEFAULT_CURVATURE,
    ...(ports.sourcePort ? { sourcePort: ports.sourcePort } : {}),
    ...(ports.targetPort ? { targetPort: ports.targetPort } : {}),
  };
}

/** How far the arrow tip stops before the target bullet's centre, so the tip touches the bullet. */
const TIP_GAP = 6;

export interface Point {
  x: number;
  y: number;
}

export type Side = 'top' | 'bottom' | 'left' | 'right';

export interface PortDef {
  id: string;
  side: Side;
  /** Position on the card, relative to its top-left corner. */
  x: number;
  y: number;
}

/**
 * The connector bullets on every card: one in the middle of each side, north, east, south and west. An arrow
 * end can also sit anywhere along a side: 'n:0.25' is a quarter of the way along the top edge.
 */
export const PORTS: PortDef[] = [
  { id: 'n', side: 'top', x: CARD_W / 2, y: 0 },
  { id: 'e', side: 'right', x: CARD_W, y: CARD_H / 2 },
  { id: 's', side: 'bottom', x: CARD_W / 2, y: CARD_H },
  { id: 'w', side: 'left', x: 0, y: CARD_H / 2 },
];
const PORT_BY_ID = new Map(PORTS.map((p) => [p.id, p]));

const NORMAL: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** Models saved with the earlier ten bullets ('t1', 'r2', ...) keep their side. */
const LEGACY_SIDE: Record<string, string> = { t: 'n', r: 'e', b: 's', l: 'w' };

const FREE_PORT = /^([nesw]):(\d*\.?\d+)$/;

/** A stored bullet id as one of the four or a free spot on a side, or undefined (picked automatically). */
export function normalizePort(id: string | undefined): string | undefined {
  if (!id) return undefined;
  if (PORT_BY_ID.has(id) || FREE_PORT.test(id)) return id;
  return LEGACY_SIDE[id[0]];
}

/** Where a bullet sits on its card, relative to the card's top-left corner, and on which side. */
export function portOffset(id: string): { x: number; y: number; side: Side } {
  const free = FREE_PORT.exec(id);
  if (free) {
    const u = Math.min(1, Math.max(0, Number(free[2])));
    const side = PORT_BY_ID.get(free[1])!.side;
    if (side === 'top' || side === 'bottom') return { x: u * CARD_W, y: side === 'top' ? 0 : CARD_H, side };
    return { x: side === 'left' ? 0 : CARD_W, y: u * CARD_H, side };
  }
  const p = PORT_BY_ID.get(normalizePort(id) ?? 'n') ?? PORTS[0];
  return { x: p.x, y: p.y, side: p.side };
}

/** The spot on the card's edge nearest to a world point, as a free bullet id. */
export function edgePort(f: Factor, p: Point): string {
  const x = Math.min(CARD_W, Math.max(0, p.x - f.position.x));
  const y = Math.min(CARD_H, Math.max(0, p.y - f.position.y));
  const d = { n: y, s: CARD_H - y, w: x, e: CARD_W - x };
  const side = (Object.keys(d) as Array<keyof typeof d>).reduce((a, b) => (d[b] < d[a] ? b : a));
  const u = side === 'n' || side === 's' ? x / CARD_W : y / CARD_H;
  return `${side}:${u.toFixed(3)}`;
}

export const center = (f: Factor): Point => ({ x: f.position.x + CARD_W / 2, y: f.position.y + CARD_H / 2 });

/** A bullet's position in the world and the direction pointing out of the card. */
export function portPoint(f: Factor, portId: string): Point & { n: Point } {
  const p = portOffset(portId);
  return { x: f.position.x + p.x, y: f.position.y + p.y, n: NORMAL[p.side] };
}

/** Keeps the sign (which side the arc bows to) and forces a visible bend. */
export function clampCurvature(c: number): number {
  const sign = c < 0 ? -1 : 1;
  return sign * Math.min(MAX_CURVATURE, Math.max(MIN_CURVATURE, Math.abs(c)));
}

export interface LinkPorts {
  source: string;
  target: string;
}

/** How strongly curvature bows an arrow on top of its right-angle exits. */
const BOW = 0.6;

/**
 * Picks the bullet for every arrow end. Bullets chosen by hand stay. The others go to the side that faces
 * where the arrow will bow to (the curve's middle, not the other card), so the two arrows of a two-way pair
 * leave on different sides when they can. A side whose exit runs straight into another card is avoided.
 * Arrows that leave on the same side share its bullet. Given the previous choice, a bullet only changes when
 * another is clearly better, and a bullet in use is never dropped just because a card now sits in front of it:
 * arrows stay where they were, and the person moves an end by hand if they want it elsewhere.
 */
const STICKY = 1.2;

export function assignPorts(model: ScenarioModel, previous?: Map<string, LinkPorts>): Map<string, LinkPorts> {
  const byId = new Map(model.factors.map((f) => [f.id, f]));
  const inside = (q: Point, f: Factor) =>
    q.x > f.position.x - 6 && q.x < f.position.x + CARD_W + 6 && q.y > f.position.y - 6 && q.y < f.position.y + CARD_H + 6;
  // An exit that runs straight into another card would hide the arrow behind it.
  const blocked = (p: Point & { n: Point }, own: Factor, other: Factor) => {
    const oc = center(other);
    const reach = Math.min(140, Math.max(28, Math.hypot(oc.x - p.x, oc.y - p.y) * 0.42));
    for (let step = 12; step <= reach; step += 12) {
      const q = { x: p.x + p.n.x * step, y: p.y + p.n.y * step };
      if (model.factors.some((f) => f !== own && f !== other && inside(q, f))) return true;
    }
    return false;
  };
  const best = (f: Factor, other: Factor, aim: Point, before?: string) => {
    let pick = PORTS[0].id;
    let lowest = Number.POSITIVE_INFINITY;
    for (const port of PORTS) {
      const p = portPoint(f, port.id);
      const dx = aim.x - p.x;
      const dy = aim.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const cost =
        1 - (p.n.x * dx + p.n.y * dy) / d + d / 5000 + (port.id !== before && blocked(p, f, other) ? 1.5 : 0) - (port.id === before ? STICKY : 0);
      if (cost < lowest) {
        lowest = cost;
        pick = port.id;
      }
    }
    return pick;
  };

  const out = new Map<string, LinkPorts>();
  for (const l of model.links) {
    const s = byId.get(l.source);
    const t = byId.get(l.target);
    if (!s || !t) continue;
    const sc = center(s);
    const tc = center(t);
    const dist = Math.hypot(tc.x - sc.x, tc.y - sc.y) || 1;
    const shift = 0.75 * dist * clampCurvature(l.curvature) * BOW;
    const aim = {
      x: (sc.x + tc.x) / 2 + (-(tc.y - sc.y) / dist) * shift,
      y: (sc.y + tc.y) / 2 + ((tc.x - sc.x) / dist) * shift,
    };
    const before = previous?.get(l.id);
    out.set(l.id, {
      source: normalizePort(l.sourcePort) ?? best(s, t, aim, before?.source),
      target: normalizePort(l.targetPort) ?? best(t, s, aim, before?.target),
    });
  }
  return out;
}

export interface ArcGeometry {
  pathD: string;
  start: Point;
  end: Point;
  /** The point halfway along the curve: where the reshape handle sits. */
  mid: Point;
  /** The delay mark sits before the middle, so it never hides under the reshape handle. */
  delayPos: Point;
  delayAngleDeg: number;
  polarityPos: Point;
  arrowAngleRad: number;
  /** The bullet centres the arrow is docked on (the tip stops just before the target bullet). */
  sourcePort: Point;
  targetPort: Point;
}

const cubic = (p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point => {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
};

const cubicTangent = (p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point => {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  };
};

export const clampSkew = (s: number | undefined) => Math.max(-MAX_SKEW, Math.min(MAX_SKEW, s ?? 0));

/** The raw curve between two bullets for a given bow and skew (not clamped), plus what reshaping needs. */
function curve(source: Factor, target: Factor, ports: LinkPorts, bowShare: number, skewShare = 0) {
  return curveBetween(portPoint(source, ports.source), portPoint(target, ports.target), TIP_GAP, bowShare, skewShare);
}

/** The curve between two docking points, each with the direction the arrow leaves or enters it. */
function curveBetween(a: Point & { n: Point }, b: Point & { n: Point }, tipGap: number, bowShare: number, skewShare = 0) {
  const start = { x: a.x, y: a.y };
  const end = { x: b.x + b.n.x * tipGap, y: b.y + b.n.y * tipGap };
  const dist = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const chordN = { x: -(end.y - start.y) / dist, y: (end.x - start.x) / dist };
  // Arrows leave and arrive at a right angle to the card edge, reaching out further on longer arrows.
  const reach = Math.min(140, Math.max(28, dist * 0.42));
  const bow = dist * bowShare * BOW;
  const skew = dist * skewShare * BOW;
  const chordT = { x: (end.x - start.x) / dist, y: (end.y - start.y) / dist };
  const shift = { x: chordN.x * bow + chordT.x * skew, y: chordN.y * bow + chordT.y * skew };
  const c1 = { x: start.x + a.n.x * reach + shift.x, y: start.y + a.n.y * reach + shift.y };
  const c2 = { x: end.x + b.n.x * reach + shift.x, y: end.y + b.n.y * reach + shift.y };
  return { a, b, start, end, c1, c2, dist, chordN, chordT };
}

const pathOf = (start: Point, c1: Point, c2: Point, end: Point) => {
  const f = (n: number) => n.toFixed(1);
  return `M ${f(start.x)} ${f(start.y)} C ${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(end.x)} ${f(end.y)}`;
};

/** A flowing arrow from bullet to bullet, with positions for the badge, the delay mark and the handle. */
export function arcGeometry(link: CausalLink, source: Factor, target: Factor, ports: LinkPorts): ArcGeometry {
  const share = clampCurvature(link.curvature);
  const { a, b, start, end, c1, c2 } = curve(source, target, ports, share, clampSkew(link.skew));
  const pathD = pathOf(start, c1, c2, end);

  const endTan = cubicTangent(start, c1, c2, end, 1);
  const delayPos = cubic(start, c1, c2, end, 0.32);
  const delayTan = cubicTangent(start, c1, c2, end, 0.32);
  const tip = cubic(start, c1, c2, end, 0.82);
  const tipTan = cubicTangent(start, c1, c2, end, 0.82);
  const tipLen = Math.hypot(tipTan.x, tipTan.y) || 1;
  const outer = share >= 0 ? 1 : -1;

  return {
    pathD,
    start,
    end,
    mid: cubic(start, c1, c2, end, 0.5),
    delayPos,
    delayAngleDeg: (Math.atan2(delayTan.y, delayTan.x) * 180) / Math.PI,
    polarityPos: { x: tip.x + (-tipTan.y / tipLen) * outer * 13, y: tip.y + (tipTan.x / tipLen) * outer * 13 },
    arrowAngleRad: Math.atan2(endTan.y, endTan.x),
    sourcePort: { x: a.x, y: a.y },
    targetPort: { x: b.x, y: b.y },
  };
}

/**
 * The dashed preview of an arrow being drawn or redocked: `link` as it will be on release. Over a card the
 * preview is the finished arrow itself, bullets picked by assignPorts exactly as after the drop. Without a card
 * under the pointer, the `free` end follows the pointer, with the same bow, so nothing jumps on release.
 */
export function linkPreview(
  model: ScenarioModel,
  link: CausalLink,
  previous: Map<string, LinkPorts> | undefined,
  free?: { end: 'source' | 'target'; at: Point; port: string },
): string | null {
  const s = model.factors.find((f) => f.id === link.source);
  const t = model.factors.find((f) => f.id === link.target);
  if (!free) {
    if (!s || !t) return null;
    const exists = model.links.some((l) => l.id === link.id);
    const m = { ...model, links: exists ? model.links.map((l) => (l.id === link.id ? link : l)) : [...model.links, link] };
    const lp = assignPorts(m, previous).get(link.id);
    return lp ? arcGeometry(link, s, t, lp).pathD : null;
  }
  // `free.port` is the bullet on the fixed end, the card that stays.
  const fixed = free.end === 'target' ? s : t;
  if (!fixed) return null;
  const dock = portPoint(fixed, free.port);
  const d = Math.hypot(dock.x - free.at.x, dock.y - free.at.y) || 1;
  // The free end points back at the fixed bullet, as if a card faced it there.
  const loose = { x: free.at.x, y: free.at.y, n: { x: (dock.x - free.at.x) / d, y: (dock.y - free.at.y) / d } };
  const [a, b] = free.end === 'target' ? [dock, loose] : [loose, dock];
  const { start, end, c1, c2 } = curveBetween(a, b, free.end === 'target' ? 0 : TIP_GAP, clampCurvature(link.curvature), clampSkew(link.skew));
  return pathOf(start, c1, c2, end);
}

/**
 * The bow and skew that put the arrow's middle right under the pointer. Both move the two control points by the
 * same amount, which moves the middle of a cubic by three quarters of that, so the handle follows the pointer.
 */
export function shapeFromPointer(
  source: Factor,
  target: Factor,
  ports: LinkPorts,
  p: Point,
): { curvature: number; skew: number } {
  const { start, end, c1, c2, dist, chordN, chordT } = curve(source, target, ports, 0);
  const mid0 = cubic(start, c1, c2, end, 0.5);
  const dx = (p.x - mid0.x) / (0.75 * dist * BOW);
  const dy = (p.y - mid0.y) / (0.75 * dist * BOW);
  return { curvature: clampCurvature(dx * chordN.x + dy * chordN.y), skew: clampSkew(dx * chordT.x + dy * chordT.y) };
}

/** A faint line shown while a dragged card sits on another card's centre line. */
export interface SnapGuide {
  axis: 'x' | 'y';
  /** The shared centre: an x for a vertical line, a y for a horizontal one. */
  at: number;
  from: number;
  to: number;
}

/**
 * Snaps a card being dragged to `pos` onto the vertical or horizontal centre line of a nearby card, when it is
 * within `tolerance` (world units) of that line; each direction snaps on its own. Cards in `moving` are ignored.
 * Returns the position to use and the guides to draw; away from every line the position is unchanged.
 */
export function snapCard(
  factors: Factor[],
  moving: Set<string>,
  pos: Point,
  tolerance: number,
): { position: Point; guides: SnapGuide[] } {
  const cx = pos.x + CARD_W / 2;
  const cy = pos.y + CARD_H / 2;
  let bestX: Factor | undefined;
  let bestY: Factor | undefined;
  for (const f of factors) {
    if (moving.has(f.id)) continue;
    const dx = Math.abs(f.position.x + CARD_W / 2 - cx);
    const dy = Math.abs(f.position.y + CARD_H / 2 - cy);
    if (dx <= tolerance && (!bestX || dx < Math.abs(bestX.position.x + CARD_W / 2 - cx))) bestX = f;
    if (dy <= tolerance && (!bestY || dy < Math.abs(bestY.position.y + CARD_H / 2 - cy))) bestY = f;
  }
  const position = { x: bestX ? bestX.position.x : pos.x, y: bestY ? bestY.position.y : pos.y };
  const guides: SnapGuide[] = [];
  const margin = 18;
  if (bestX)
    guides.push({
      axis: 'x',
      at: bestX.position.x + CARD_W / 2,
      from: Math.min(position.y, bestX.position.y) - margin,
      to: Math.max(position.y, bestX.position.y) + CARD_H + margin,
    });
  if (bestY)
    guides.push({
      axis: 'y',
      at: bestY.position.y + CARD_H / 2,
      from: Math.min(position.x, bestY.position.x) - margin,
      to: Math.max(position.x, bestY.position.x) + CARD_W + margin,
    });
  return { position, guides };
}

export interface LoopMarker {
  key: string;
  code: string;
  type: 'R' | 'B';
  point: Point;
  /** Direction the loop runs on screen, which the marker's circular arrow follows. */
  clockwise: boolean;
  /** Run mode (B-108): the loop does not move in this run; the text says so on hover. */
  resting?: string;
}

/** The standard loop identifier for a causal loop diagram: placed at the centre of the loop's variables. */
export function loopMarker(model: ScenarioModel, loop: { key: string; code: string; type: 'R' | 'B'; factorIds: string[] }): LoopMarker | null {
  const pts = loop.factorIds.flatMap((id) => {
    const f = model.factors.find((x) => x.id === id);
    return f ? [center(f)] : [];
  });
  if (pts.length === 0) return null;
  const point = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
  // Shoelace sum; with the y axis pointing down a positive sum runs clockwise on screen.
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return { key: loop.key, code: loop.code, type: loop.type, point, clockwise: area >= 0 };
}
