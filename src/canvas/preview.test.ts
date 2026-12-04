import { describe, expect, it, vi } from 'vitest';
import type { Factor, ScenarioModel } from '../engine/types';
import { arcGeometry, assignPorts, CARD_H, CARD_W, linkPreview, newLink, type Point } from './geometry';

// The store runs without a browser; it only needs the address and an event hook.
const memory = new Map<string, string>();
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {}, localStorage: storage });
const { useStudio } = await import('../store/useStudio');

const factor = (id: string, x: number, y: number): Factor => ({
  id,
  label: id,
  role: 'dynamic',
  tint: 'none',
  initial: 50,
  inertia: 0,
  pinnedToChart: false,
  position: { x, y },
});

function start(links: ScenarioModel['links'] = []): ScenarioModel {
  const base = useStudio.getState().model;
  const model: ScenarioModel = {
    ...base,
    factors: [factor('omzet', 0, 0), factor('promotie', 420, 160), factor('klanten', 120, 380)],
    links,
    notes: [],
  };
  useStudio.getState().loadModel(model, 'm-preview');
  return useStudio.getState().model;
}

/** What the canvas draws for a link after the drop, given the bullets it showed just before. */
function drawn(id: string, previous: ReturnType<typeof assignPorts>) {
  const m = useStudio.getState().model;
  const l = m.links.find((x) => x.id === id)!;
  const lp = assignPorts(m, previous).get(id)!;
  return arcGeometry(l, m.factors.find((f) => f.id === l.source)!, m.factors.find((f) => f.id === l.target)!, lp);
}

const parse = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);
/** Which side of the chord from a to b the curve's middle lies on. */
function side(d: string) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = parse(d);
  const mid: Point = { x: (x0 + 3 * x1 + 3 * x2 + x3) / 8, y: (y0 + 3 * y1 + 3 * y2 + y3) / 8 };
  return Math.sign((x3 - x0) * (mid.y - y0) - (y3 - y0) * (mid.x - x0));
}

describe('The dashed preview of a new arrow', () => {
  it('is the path of the arrow created on release, dropped on a card', () => {
    const before = start();
    const previous = assignPorts(before);
    const preview = linkPreview(before, newLink('preview', 'promotie', 'omzet', { sourcePort: 'w' }), previous);

    useStudio.getState().addLink('promotie', 'omzet', { sourcePort: 'w' });
    const id = useStudio.getState().selection!.id;
    expect(preview).toBe(drawn(id, previous).pathD);
  });

  it('is the path of the arrow created on release, dropped on a bullet', () => {
    const before = start();
    const previous = assignPorts(before);
    const preview = linkPreview(before, newLink('preview', 'omzet', 'klanten', { sourcePort: 's', targetPort: 'n' }), previous);

    useStudio.getState().addLink('omzet', 'klanten', { sourcePort: 's', targetPort: 'n' });
    expect(preview).toBe(drawn(useStudio.getState().selection!.id, previous).pathD);
  });

  it('bows to the other side for a return arrow beside an existing one, as the created arrow does', () => {
    const before = start([newLink('l1', 'omzet', 'promotie')]);
    const previous = assignPorts(before);
    const there = arcGeometry(before.links[0], before.factors[0], before.factors[1], previous.get('l1')!).pathD;
    const back = previous.get('l1')!.target;
    const preview = linkPreview(before, newLink('preview', 'promotie', 'omzet', { sourcePort: back }), previous)!;

    useStudio.getState().addLink('promotie', 'omzet', { sourcePort: back });
    expect(preview).toBe(drawn(useStudio.getState().selection!.id, previous).pathD);
    // A lens: seen from one card to the other, the two arrows bow to opposite sides.
    expect(side(preview)).toBe(side(there));
  });

  it('ends at the pointer with the same bow while no card is under it', () => {
    const before = start();
    const previous = assignPorts(before);
    const at = { x: 700, y: 40 };
    const free = linkPreview(before, newLink('preview', 'omzet', ''), previous, { end: 'target', at, port: 'e' })!;
    const [x0, y0, , , , , x3, y3] = parse(free);
    expect([x0, y0]).toEqual([CARD_W, CARD_H / 2]);
    expect([x3, y3]).toEqual([at.x, at.y]);
    // A new arrow bows left of its direction of travel, as DEFAULT_CURVATURE does on a finished arrow.
    expect(side(free)).toBe(1);
    const done = linkPreview(before, newLink('preview', 'omzet', 'promotie', { sourcePort: 'e' }), previous)!;
    expect(side(done)).toBe(side(free));
  });
});
