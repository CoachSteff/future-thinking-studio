import { describe, expect, it } from 'vitest';
import { normalizeModel, tidyReferences } from './model';
import { decodeModel, encodeModel } from '../lib/share';
import { qrMatrix } from '../lib/qr';
import { localizeStarter, STARTER_TEXT } from '../templates/translations';
import { rate, robustness, scenarioOverrides, windTunnel } from './windtunnel';
import { detectLoops } from './loops';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { AGENCY, starterById } from '../templates/byId';
import { arcGeometry, assignPorts, CARD_H, CARD_W, edgePort, normalizePort, portPoint, PORTS, shapeFromPointer } from '../canvas/geometry';
import { engineFor } from './engine';
import { bindFormula } from './formula';
import { dominantLoop } from './stockflow';
import { readFactor, scaleOf } from './quantity';
import { classifyShape, SHAPES, shapeCurve } from './shape';
import { dominanceSegments } from './dominance';
import { loopMarker, snapCard } from '../canvas/geometry';

describe('Stock-flow engine on the starters', () => {
  it('runs every starter with finite values for every variable', () => {
    for (const template of BUILTIN_TEMPLATES) {
      const sim = engineFor(template).run(template, { loops: detectLoops(template) });
      expect(sim.times.length).toBeGreaterThan(100);
      for (const f of template.factors) for (const v of sim.values[f.id]) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('responds live to mid-run pulses', () => {
    const agency = starterById(AGENCY);
    const base = engineFor(agency).run(agency);
    const pulsed = engineFor(agency).run(agency, { nudges: [{ time: 6, factorId: 'workload', delta: 25 }] });
    const at7 = base.times.findIndex((t) => t >= 7);
    expect(pulsed.values.workload[at7]).toBeGreaterThan(base.values.workload[at7]);
  });

});

describe('Starter formulas', () => {
  it('bind in every language, so a translated starter computes the same as the English one', () => {
    for (const m of BUILTIN_TEMPLATES)
      for (const locale of ['en', 'nl', 'fr'] as const) {
        const local = localizeStarter(m, locale);
        for (const f of local.factors.filter((x) => x.formula)) {
          const bound = bindFormula(local, f.id);
          expect(bound && 'sources' in bound, `${locale}/${m.meta.id}/${f.id}: ${f.formula}`).toBe(true);
        }
        const a = engineFor(m).run(m).values;
        const b = engineFor(local).run(local).values;
        for (const f of m.factors) expect(b[f.id].at(-1)).toBeCloseTo(a[f.id].at(-1)!, 6);
      }
  });
});

describe('Starter stories', () => {
  const byId = (id: string) => BUILTIN_TEMPLATES.find((m) => m.meta.id === id)!;
  const run = (id: string, strategy?: string) => {
    const m = byId(id);
    return engineFor(m).run(m, { overrides: m.scenarios.find((s) => s.id === strategy)?.overrides });
  };
  const at = (r: ReturnType<typeof run>, id: string, t: number) => r.values[id][Math.round(t / 0.1)];
  const last = (r: ReturnType<typeof run>, id: string) => r.values[id].at(-1)!;

  it('agency: clients grow, then overloaded quality drives them away; building capacity first holds up better', () => {
    const base = run('agency-growth-burnout');
    expect(at(base, 'clients', 12)).toBeGreaterThan(2 * at(base, 'clients', 0));
    expect(Math.min(...base.values.quality)).toBeLessThan(45);
    expect(last(base, 'clients')).toBeLessThan(Math.max(...base.values.clients));
    const push = run('agency-growth-burnout', 'push-sales');
    const hire = run('agency-growth-burnout', 'hire-early');
    expect(last(hire, 'quality')).toBeGreaterThan(last(push, 'quality'));
    expect(last(hire, 'workload')).toBeLessThan(last(push, 'workload'));
    expect(last(hire, 'clients')).toBeGreaterThan(last(push, 'clients'));
  });

  it('freelancer: reactive selling swings from feast to famine; a protected habit stays steady and earns more', () => {
    const fallAfterPeak = (r: ReturnType<typeof run>) => {
      const p = r.values.projects;
      return Math.max(...p) - Math.min(...p.slice(p.indexOf(Math.max(...p))));
    };
    const reactive = run('feast-famine-freelancer');
    const habit = run('feast-famine-freelancer', 'steady-outreach');
    expect(fallAfterPeak(reactive)).toBeGreaterThan(20);
    expect(fallAfterPeak(habit)).toBeLessThan(10);
    expect(last(habit, 'cash')).toBeGreaterThan(1.3 * last(reactive, 'cash'));
  });

  it('discount spiral: discounting keeps eroding value; holding the price restores value and margin', () => {
    const base = run('discount-death-spiral');
    expect(last(base, 'brand')).toBeLessThan(at(base, 'brand', 0) / 2);
    expect(last(base, 'discounts')).toBeGreaterThan(at(base, 'discounts', 0));
    const hold = run('discount-death-spiral', 'hold-price');
    expect(last(hold, 'brand')).toBeGreaterThan(at(hold, 'brand', 0));
    expect(last(hold, 'margin')).toBeGreaterThan(last(base, 'margin'));
  });

  it('AI adoption: mandates buy usage at the cost of safety and skills; coaching first builds real adoption', () => {
    const mandate = run('ai-adoption-resistance', 'mandate-only');
    const coach = run('ai-adoption-resistance', 'coaching-first');
    expect(last(mandate, 'usage')).toBeGreaterThan(last(coach, 'usage'));
    expect(last(mandate, 'safety')).toBeLessThan(at(mandate, 'safety', 0) / 2);
    expect(last(coach, 'adoption')).toBeGreaterThan(2 * last(mandate, 'adoption'));
  });

  it('shop: supplier delay lets shelves run short before orders land, then refill; a safety stock keeps them fuller', () => {
    const base = run('shop-cash-inventory');
    const trough = Math.min(...base.values.stock);
    const after = base.values.stock.slice(base.values.stock.indexOf(trough));
    expect(trough).toBeLessThan(at(base, 'stock', 0) / 2);
    expect(Math.max(...after)).toBeGreaterThan(2 * trough);
    const safe = run('shop-cash-inventory', 'safety-stock');
    expect(Math.min(...safe.values.stock.slice(30))).toBeGreaterThan(Math.min(...base.values.stock.slice(30)));
  });
});

describe('Model format and readings', () => {
  it('runs every model on the stock-flow engine', () => {
    expect(engineFor(starterById(AGENCY)).kind).toBe('stock-flow');
  });

  it('converts a schema 1 model: 0..1 values become an index, or real values through their quantity', () => {
    const v1 = {
      schemaVersion: '1.0.0',
      meta: { id: 'old', title: 'Old', horizon: 24 },
      factors: [
        { id: 'a', label: 'A', initial: 0.3 },
        { id: 'b', label: 'B', initial: 0.5, quantity: { unit: 'clients', low: 0, high: 40, kind: 'stock' } },
        { id: 'c', label: 'C', role: 'lever', initial: 0.2 },
        { id: 'e', label: 'E', role: 'external', initial: 0.5 },
        { id: 'f', label: 'F', role: 'external', initial: 0.5 },
      ],
      links: [{ id: 'l', source: 'a', target: 'b', polarity: 1, strength: 'strong', delay: 'short' }],
      scenarios: [{ id: 's', name: 'S', overrides: { c: { initial: 0.8, bias: 0.2 } } }],
      scenarioMatrix: {
        x: { factorId: 'e', lowLabel: 'L', highLabel: 'H', low: 0.1, high: 0.9 },
        y: { factorId: 'f', lowLabel: 'L', highLabel: 'H', low: 0.2, high: 0.7 },
        scenarios: {},
      },
    };
    const m = normalizeModel(v1)!;
    expect(m.schemaVersion).toBe('2.0.0');
    expect(m.meta.engine).toBe('stock-flow');
    const [a, b] = m.factors;
    expect(a.initial).toBeCloseTo(30);
    expect(a.kind).toBeUndefined();
    expect(b).toMatchObject({ initial: 20, unit: 'clients', kind: 'stock' });
    expect(m.scenarios[0].overrides.c).toEqual({ initial: 80 });
    expect(m.scenarioMatrix!.x.low).toBeCloseTo(10);
    expect(m.scenarioMatrix!.y.high).toBeCloseTo(70);
    // A schema 2 model reads back as it is.
    expect(normalizeModel(m)).toEqual(m);
  });

  it('keeps the stock-flow fields of a schema 2 model and drops nonsense', () => {
    const m = normalizeModel({
      schemaVersion: '2.0.0',
      meta: { id: 'n', title: 'N' },
      factors: [
        { id: 'a', label: 'A', initial: 250, kind: 'stock', unit: ' EUR ', min: null, max: 1000 },
        { id: 'b', label: 'B', initial: -5, kind: 'flow', min: 'x', max: Infinity },
      ],
      links: [{ id: 'l', source: 'a', target: 'b', polarity: 1, strength: 'normal', delay: 'instant', rate: 35, delayTime: -3 }],
    })!;
    expect(m.factors[0]).toMatchObject({ initial: 250, kind: 'stock', unit: 'EUR', min: null, max: 1000 });
    expect(m.factors[1].kind).toBeUndefined();
    expect(m.factors[1].min).toBeUndefined();
    expect(m.factors[1].max).toBeUndefined();
    // Below its default floor of 0, a start value starts at the floor.
    expect(m.factors[1].initial).toBe(0);
    expect(m.links[0]).toMatchObject({ rate: 35, delayTime: 0 });
  });

  it('reads a value against its scale, and says how far beyond it a value has grown', () => {
    const index = starterById(AGENCY).factors.find((x) => !x.unit && x.max === undefined)!;
    expect(readFactor(index, 10).band).toBe('very-low');
    expect(readFactor(index, 50).band).toBe('medium');
    expect(readFactor(index, 300)).toMatchObject({ ratio: 1, band: 'very-high', beyond: 3 });
    const money = { ...index, unit: 'EUR', initial: 500, max: undefined };
    expect(scaleOf(money)).toBe(1000);
    expect(readFactor(money, 250)).toMatchObject({ ratio: 0.25, value: 250, unit: 'EUR', beyond: null });
    expect(scaleOf({ ...money, max: 600 })).toBe(600);
  });
});

describe('Behaviour shapes', () => {
  const curve = (f: (u: number) => number) => Array.from({ length: 50 }, (_, i) => f(i / 49));

  it('classifies the five basic shapes', () => {
    expect(classifyShape(curve((u) => 0.3 + 0.4 * u))).toBe('rise');
    expect(classifyShape(curve((u) => 0.7 - 0.4 * u))).toBe('fall');
    expect(classifyShape(curve(() => 0.5))).toBe('flat');
    expect(classifyShape(curve((u) => 0.4 + 0.3 * Math.sin(Math.PI * u)))).toBe('rise-fall');
    expect(classifyShape(curve((u) => 0.6 - 0.3 * Math.sin(Math.PI * u)))).toBe('fall-rise');
  });

  it('treats a peak that ends above the start but well below the top as rise-fall', () => {
    expect(classifyShape(curve((u) => 0.4 + 0.5 * Math.sin(Math.PI * u) + 0.08 * u))).toBe('rise-fall');
  });

  it('draws ghost curves that start where the factor starts and match their own shape', () => {
    for (const shape of SHAPES) {
      const pts = shapeCurve(shape, 0.5);
      expect(pts[0][1]).toBeCloseTo(0.5);
      expect(classifyShape(pts.map((p) => p[1]))).toBe(shape);
    }
  });
});

describe('Starter layout', () => {
  it('bows every two-way pair to opposite sides, so the pair reads as a lens and never overlaps', () => {
    // A reversed chord flips the side, so the same sign means opposite sides on screen.
    for (const m of BUILTIN_TEMPLATES) {
      for (const l of m.links) {
        const back = m.links.find((x) => x.source === l.target && x.target === l.source);
        if (back) expect(Math.sign(back.curvature), `${m.meta.id}: ${l.id}/${back.id}`).toBe(Math.sign(l.curvature));
      }
    }
  });
});

describe('Connector bullets', () => {
  const side = (id: string) => PORTS.find((p) => p.id === id)?.side;

  it('uses only the four side bullets in every starter', () => {
    for (const m of BUILTIN_TEMPLATES) {
      for (const lp of assignPorts(m).values()) {
        expect(['n', 'e', 's', 'w']).toContain(lp.source);
        expect(['n', 'e', 's', 'w']).toContain(lp.target);
      }
    }
  });

  it('maps bullets saved with the earlier ten-bullet names to their side', () => {
    expect(normalizePort('t3')).toBe('n');
    expect(normalizePort('r1')).toBe('e');
    expect(normalizePort('b2')).toBe('s');
    expect(normalizePort('l2')).toBe('w');
    expect(normalizePort(undefined)).toBeUndefined();
  });

  const pair = (bx: number, by: number, extra: Partial<(typeof BUILTIN_TEMPLATES)[0]['links'][0]> = {}) => {
    const base = starterById(AGENCY);
    const a = { ...base.factors[0], id: 'a', position: { x: 0, y: 0 } };
    const b = { ...base.factors[0], id: 'b', position: { x: bx, y: by } };
    const link = { id: 'l', source: 'a', target: 'b', polarity: 1 as const, strength: 'normal' as const, delay: 'instant' as const, curvature: 0, ...extra };
    return { ...base, factors: [a, b], links: [link] };
  };

  it('leaves on the side that faces the other card', () => {
    expect(side(assignPorts(pair(400, 0)).get('l')!.source)).toBe('right');
    expect(side(assignPorts(pair(400, 0)).get('l')!.target)).toBe('left');
    expect(side(assignPorts(pair(0, 300)).get('l')!.source)).toBe('bottom');
    expect(side(assignPorts(pair(-400, 20)).get('l')!.source)).toBe('left');
  });

  it('keeps bullets chosen by hand', () => {
    const p = assignPorts(pair(400, 0, { sourcePort: 'n', targetPort: 's' })).get('l')!;
    expect(p).toEqual({ source: 'n', target: 's' });
  });

  it('never draws a straight arrow, even between bullets that face each other', () => {
    const m = pair(400, 0, { sourcePort: 'e', targetPort: 'w', curvature: 0 });
    const g = arcGeometry(m.links[0], m.factors[0], m.factors[1], assignPorts(m).get('l')!);
    const chordMidY = (g.start.y + g.end.y) / 2;
    expect(Math.abs(g.mid.y - chordMidY)).toBeGreaterThan(2);
  });

  it('puts the middle of the arrow right under the pointer when reshaping, in any direction', () => {
    const m = pair(400, 60);
    const [a, b] = m.factors;
    const lp = assignPorts(m).get('l')!;
    for (const p of [{ x: 300, y: -40 }, { x: 260, y: 140 }, { x: 420, y: 10 }]) {
      const shape = shapeFromPointer(a, b, lp, p);
      const g = arcGeometry({ ...m.links[0], ...shape }, a, b, lp);
      expect(g.mid.x).toBeCloseTo(p.x, 0);
      expect(g.mid.y).toBeCloseTo(p.y, 0);
    }
  });

  it('keeps a bullet while another is only slightly better, so arrows do not flip during a drag', () => {
    // Diagonal placement: south wins at 300, east at 350 when chosen afresh.
    const before = assignPorts(pair(300, 240)).get('l')!;
    expect(before.source).toBe('s');
    expect(assignPorts(pair(350, 240)).get('l')!.source).toBe('e');
    expect(assignPorts(pair(350, 240), new Map([['l', before]])).get('l')!.source).toBe('s');
    // A bullet that faces away from the other card is still given up.
    expect(side(assignPorts(pair(0, 400), new Map([['l', { source: 'n', target: 's' }]])).get('l')!.source)).toBe('bottom');
  });

  it('docks an arrow end anywhere along a card edge', () => {
    const f = pair(400, 0).factors[0];
    expect(edgePort(f, { x: 44, y: -10 })).toBe('n:0.250');
    expect(edgePort(f, { x: CARD_W + 5, y: CARD_H / 4 })).toBe('e:0.250');
    expect(normalizePort('n:0.250')).toBe('n:0.250');
    const p = portPoint(f, 'n:0.250');
    expect(p).toMatchObject({ x: 44, y: 0, n: { x: 0, y: -1 } });
    expect(assignPorts(pair(400, 0, { sourcePort: 's:0.8' })).get('l')!.source).toBe('s:0.8');
  });
});

describe('Feedback loops, dominance and archetypes', () => {
  const byId = (id: string) => BUILTIN_TEMPLATES.find((m) => m.meta.id === id)!;

  it('classifies a loop as reinforcing when it has an even number of opposite links', () => {
    for (const m of BUILTIN_TEMPLATES) {
      for (const loop of engineFor(m).loops(m)) {
        const opposites = loop.linkIds.filter((id) => m.links.find((l) => l.id === id)?.polarity === -1).length;
        expect(loop.type, `${m.meta.id} ${loop.code}`).toBe(opposites % 2 === 0 ? 'R' : 'B');
      }
    }
  });

  it('recognises the archetype each starter is built around', () => {
    const types = (id: string) => {
      const m = byId(id);
      const e = engineFor(m);
      return e.archetypes(m, e.loops(m)).map((a) => a.type);
    };
    expect(types('agency-growth-burnout')).toContain('limits-to-growth');
    expect(types('discount-death-spiral')).toContain('fixes-that-fail');
    expect(types('feast-famine-freelancer')).toContain('balancing-with-delay');
    expect(types('ai-adoption-resistance')).toEqual(['shifting-the-burden']);
  });

  it('finds shifting the burden even when an unrelated fast balancing loop comes first', () => {
    const L = (id: string, source: string, target: string, polarity: 1 | -1, delay: 'instant' | 'long' = 'instant') => ({ id, source, target, polarity, delay });
    const m = normalizeModel({
      factors: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id })),
      links: [L('1', 'a', 'b', 1), L('2', 'b', 'a', -1), L('3', 'c', 'd', 1), L('4', 'd', 'c', -1), L('5', 'c', 'e', 1, 'long'), L('6', 'e', 'c', -1)],
    })!;
    const e = engineFor(m);
    expect(e.archetypes(m, e.loops(m)).map((a) => a.type)).toContain('shifting-the-burden');
  });

  it('shows the shift in dominance from growth to a brake in the agency starter', () => {
    const m = byId('agency-growth-burnout');
    const e = engineFor(m);
    const loops = e.loops(m);
    const run = e.run(m, { loops });
    const typeAt = (t: number) => loops.find((l) => l.key === run.dominantLoopByStep[Math.round(t / 0.1)])?.type;
    expect(typeAt(3)).toBe('R');
    const segs = dominanceSegments(run);
    expect(segs.some((s) => s.from > 8 && loops.find((l) => l.key === s.key)?.type === 'B')).toBe(true);
  });

  it('does not let the length of a loop weaken it when its links carry the whole change', () => {
    const loop = (key: string, linkIds: string[]) => ({ key, linkIds }) as Parameters<typeof dominantLoop>[0][number];
    const loops = [loop('short', ['1', '2']), loop('long', ['3', '4', '5', '6'])];
    // The long loop's links each carry all of their effect's change except one; the short loop has a weaker link.
    const score = new Map([['1', 1], ['2', 0.5], ['3', 1], ['4', 1], ['5', 1], ['6', 0.6]]);
    expect(dominantLoop(loops, score)).toBe('long');
    expect(dominantLoop(loops, new Map())).toBeNull();
  });

  it('finds the reinforcing loop dominant in a free pub, the brake in a braked one, and nothing at rest', () => {
    // With units, so the pub runs on the exact rule.
    const f = (id: string, initial: number, extra = {}) => ({ id, label: id, initial, unit: 'x', ...extra });
    const L = (id: string, source: string, target: string, extra = {}) => ({ id, source, target, polarity: 1, ...extra });
    const m = normalizeModel({
      schemaVersion: '2.0.0',
      meta: { id: 'pub', title: 'Pub', horizon: 60 },
      factors: [f('omzet', 45), f('promotie', 70), f('klanten', 65, { kind: 'stock' }), f('consumptie', 55),
        f('capaciteit', 100, { role: 'external' }), f('drukte', 0, { min: null })],
      links: [L('1', 'omzet', 'promotie', { delay: 'short' }), L('2', 'promotie', 'klanten', { delay: 'short' }), L('3', 'klanten', 'consumptie'),
        L('4', 'consumptie', 'omzet'), L('5', 'klanten', 'drukte'), L('6', 'capaciteit', 'drukte', { polarity: -1 }),
        L('7', 'drukte', 'klanten', { polarity: -1, strength: 'strong' })],
    })!;
    const e = engineFor(m);
    const loops = e.loops(m);
    const growth = loops.find((l) => l.type === 'R')!;
    const brake = loops.find((l) => l.type === 'B')!;
    // This brake works from the first customer on, so it leads from the start: the pub seeks its level.
    expect(e.run(m, { loops }).dominantLoopByStep[100]).toBe(brake.key);
    // Without the brake, growth leads throughout.
    const free = { ...m, links: m.links.filter((l) => ['1', '2', '3', '4'].includes(l.id)) };
    const freeLoops = e.loops(free);
    expect(new Set(e.run(free, { loops: freeLoops }).dominantLoopByStep.slice(1))).toEqual(new Set([growth.key]));
    // A model at rest has no dominant loop.
    const rest = { ...m, factors: m.factors.map((f) => ({ ...f, kind: undefined })) };
    expect(e.run(rest, { loops }).dominantLoopByStep.every((k) => k === null)).toBe(true);
  });

  it('covers the whole horizon with dominance periods that join up', () => {
    for (const m of BUILTIN_TEMPLATES) {
      const e = engineFor(m);
      const segs = dominanceSegments(e.run(m, { loops: e.loops(m) }));
      expect(segs[0].from).toBe(0);
      expect(segs.at(-1)!.to).toBeCloseTo(m.meta.horizon);
      for (let i = 1; i < segs.length; i++) expect(segs[i].from).toBe(segs[i - 1].to);
    }
  });

  it('names the side effect that undermines the fundamental solution', () => {
    const m = byId('ai-adoption-resistance');
    const e = engineFor(m);
    const loops = e.loops(m);
    const stb = e.archetypes(m, loops)[0];
    const side = loops.find((l) => l.key === stb.roles.side);
    expect(side?.type).toBe('R');
    expect(side?.factorIds).toContain('safety');
  });

  it('stores every starter loop name under a loop that exists', () => {
    for (const m of BUILTIN_TEMPLATES) {
      const keys = new Set(engineFor(m).loops(m).map((l) => l.key));
      for (const key of Object.keys(m.loopLabels)) expect(keys.has(key), `${m.meta.id}: ${key}`).toBe(true);
    }
  });

  it('uses the name a user gave a loop', () => {
    const m = byId('agency-growth-burnout');
    const first = engineFor(m).loops(m)[0];
    const named = { ...m, loopLabels: { [first.key]: 'De groeimotor' } };
    expect(engineFor(named).loops(named)[0].label).toBe('De groeimotor');
  });

  it('places a loop marker inside its loop, turning the way the loop runs', () => {
    const base = starterById(AGENCY);
    const f = (id: string, x: number, y: number) => ({ ...base.factors[0], id, position: { x, y } });
    const m = { ...base, factors: [f('a', 0, 0), f('b', 300, 0), f('c', 150, 300)] };
    const loop = { key: 'a>b>c', code: 'R1', type: 'R' as const, factorIds: ['a', 'b', 'c'] };
    const marker = loopMarker(m, loop)!;
    expect(marker.point.x).toBeCloseTo(150 + 88);
    expect(marker.clockwise).toBe(true);
    expect(loopMarker(m, { ...loop, factorIds: ['a', 'c', 'b'] })!.clockwise).toBe(false);
  });
});

describe('Scenario matrix and wind tunnelling', () => {
  const byId = (id: string) => BUILTIN_TEMPLATES.find((m) => m.meta.id === id)!;

  it('puts the matrix axes on exogenous variables and strategies on policy variables only', () => {
    for (const m of BUILTIN_TEMPLATES.filter((x) => x.scenarioMatrix)) {
      const role = (id: string) => m.factors.find((f) => f.id === id)?.role;
      expect(role(m.scenarioMatrix!.x.factorId)).toBe('external');
      expect(role(m.scenarioMatrix!.y.factorId)).toBe('external');
    }
    for (const m of BUILTIN_TEMPLATES) {
      const role = (id: string) => m.factors.find((f) => f.id === id)?.role;
      for (const s of m.scenarios)
        for (const [id, ov] of Object.entries(s.overrides)) {
          expect(role(id), `${m.meta.id}/${s.id}/${id}`).toBe('lever');
          expect(Object.keys(ov), `${m.meta.id}/${s.id}/${id}`).toEqual(['initial']);
        }
    }
  });

  it('sets each quadrant to the right poles', () => {
    const m = byId('agency-growth-burnout');
    const { x, y } = m.scenarioMatrix!;
    expect(scenarioOverrides(m, 'q1')).toEqual({ [x.factorId]: { initial: x.low }, [y.factorId]: { initial: y.high } });
    expect(scenarioOverrides(m, 'q4')).toEqual({ [x.factorId]: { initial: x.high }, [y.factorId]: { initial: y.low } });
  });

  it('rates on the five-step scale and judges robustness', () => {
    expect([rate(0.2), rate(0.05), rate(0), rate(-0.05), rate(-0.2)]).toEqual([2, 1, 0, -1, -2]);
    expect(robustness([0, 1, 2, 0])).toBe('robust');
    expect(robustness([0, -1, 2, 0])).toBe('fragile');
    expect(robustness([-1, -2, -1, 0])).toBe('not-robust');
  });

  it('finds the capacity-first strategy more robust than pushing sales in the agency starter', () => {
    const wt = windTunnel(byId('agency-growth-burnout'))!;
    expect(wt.cells).toHaveLength(3 * 4);
    const bad = (id: string) => wt.cells.filter((c) => c.strategyId === id && c.rating < 0).length;
    expect(bad('hire-early')).toBeLessThan(bad('push-sales'));
  });

  it('finds productised advisory more robust than hourly billing in the consultancy starter', () => {
    const wt = windTunnel(byId('consultancy-2x2-windtunnel'))!;
    const sum = (id: string) => wt.cells.filter((c) => c.strategyId === id).reduce((a, c) => a + c.delta, 0);
    expect(sum('productised-advisory')).toBeGreaterThan(sum('hourly-billing'));
  });

  it('returns nothing without a matrix or without performance indicators', () => {
    const m = byId('agency-growth-burnout');
    expect(windTunnel({ ...m, scenarioMatrix: undefined })).toBeNull();
    expect(windTunnel({ ...m, factors: m.factors.map((f) => ({ ...f, desirability: 0 as const })) })).toBeNull();
  });
});

describe('Model files and share links', () => {
  it('round-trips every starter through a share code unchanged', async () => {
    for (const m of BUILTIN_TEMPLATES) {
      const code = await encodeModel(m);
      expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(await decodeModel(code)).toEqual(normalizeModel(m));
    }
  });

  it('keeps share codes short enough for a link', async () => {
    for (const m of BUILTIN_TEMPLATES) expect((await encodeModel(m)).length).toBeLessThan(4000);
  });

  it('leaves a valid model as it is', () => {
    for (const m of BUILTIN_TEMPLATES) expect(normalizeModel(m)).toEqual(m);
    const withNote = { ...starterById(AGENCY), notes: [{ id: 'n1', text: 'Why this loop?', position: { x: 10, y: 20 }, width: 260 }] };
    expect(normalizeModel(withNote)).toEqual(withNote);
    expect(normalizeModel({ ...withNote, notes: [{ text: 5, width: 9999 }] })!.notes).toEqual([{ id: 'n1', text: '', position: { x: 0, y: 0 }, width: 640 }]);
  });

  it('rejects anything that is not a model', async () => {
    expect(normalizeModel(null)).toBeNull();
    expect(normalizeModel({ factors: 'x', links: [] })).toBeNull();
    expect(await decodeModel('not-a-code')).toBeNull();
  });

  it('repairs a sparse model and drops links to missing variables', () => {
    const m = normalizeModel({
      factors: [{ id: 'a', label: 'A' }, { id: 'b' }],
      links: [
        { source: 'a', target: 'b', polarity: -1 },
        { source: 'a', target: 'ghost' },
        { source: 'b', target: 'b' },
      ],
    })!;
    expect(m.factors.map((f) => [f.id, f.role, f.initial])).toEqual([
      ['a', 'dynamic', 50],
      ['b', 'dynamic', 50],
    ]);
    expect(m.links).toHaveLength(1);
    expect(m.links[0]).toMatchObject({ source: 'a', target: 'b', polarity: -1, strength: 'normal', delay: 'instant' });
    expect(m.scenarios).toHaveLength(1);
    expect(engineFor(m).run(m).times.length).toBeGreaterThan(10);
  });

  it('caps the horizon and drops malformed strategies, axes and duplicates from outside input', () => {
    const base = starterById(AGENCY);
    const m = normalizeModel({
      ...base,
      meta: { ...base.meta, horizon: 1e9 },
      factors: [...base.factors, base.factors[0]],
      links: [...base.links, { ...base.links[0], id: 'dup' }],
      scenarios: [null, { id: 's', overrides: { [base.factors[0].id]: 'x' } }],
      scenarioMatrix: { x: base.scenarioMatrix!.x },
      walkthrough: [null, { title: 5 }],
    })!;
    expect(m.meta.horizon).toBe(120);
    expect(m.factors).toHaveLength(base.factors.length);
    expect(m.links).toHaveLength(base.links.length);
    expect(m.scenarios).toEqual([{ id: 's', name: 'Strategy 2', colorIndex: 1, overrides: {} }]);
    expect(m.scenarioMatrix).toBeUndefined();
    expect(m.walkthrough).toEqual([{ id: 'w2', title: '', note: '', visibleFactorIds: [] }]);
  });

  it('removes references to a variable that is deleted or no longer plays its part', () => {
    const base = BUILTIN_TEMPLATES.find((x) => x.scenarioMatrix)!;
    const axisId = base.scenarioMatrix!.x.factorId;
    const gone = tidyReferences({ ...base, factors: base.factors.filter((f) => f.id !== axisId) });
    expect(gone.scenarioMatrix).toBeUndefined();
    const lever = base.factors.find((f) => f.role === 'lever')!;
    const withOverride = { ...base, scenarios: [{ id: 's', name: 'S', colorIndex: 0, overrides: { [lever.id]: { initial: 0.9 } } }] };
    const demoted = tidyReferences({ ...withOverride, factors: base.factors.map((f) => (f.id === lever.id ? { ...f, role: 'dynamic' as const } : f)) });
    expect(demoted.scenarios[0].overrides).toEqual({});
    expect(tidyReferences(withOverride).scenarios[0].overrides).toEqual({ [lever.id]: { initial: 0.9 } });
  });

  it('drops a scenario matrix whose axes point at missing variables', () => {
    const base = starterById(AGENCY);
    const broken = { ...base, scenarioMatrix: { ...base.scenarioMatrix!, x: { ...base.scenarioMatrix!.x, factorId: 'ghost' } } };
    expect(normalizeModel(broken)!.scenarioMatrix).toBeUndefined();
  });
});

describe('QR codes', () => {
  it('makes a small, square code for a starter link', () => {
    const cells = qrMatrix('https://coachsteff.github.io/future-thinking-studio/?starter=agency-growth-burnout#/frame', 'M')!;
    expect(cells.length).toBeGreaterThan(20);
    expect(cells.length).toBeLessThan(60);
    expect(cells.every((row) => row.length === cells.length)).toBe(true);
  });

  it('fits the full share link of every starter in one code', async () => {
    for (const m of BUILTIN_TEMPLATES) {
      const url = `https://coachsteff.github.io/future-thinking-studio/?m=${await encodeModel(m)}#/frame`;
      expect(qrMatrix(url, 'L'), m.meta.id).not.toBeNull();
    }
  });

  it('refuses text that no QR code can hold', () => {
    expect(qrMatrix('x'.repeat(5000), 'L')).toBeNull();
  });
});

describe('Starter models in Dutch and French', () => {
  const keys = (o: object | undefined) => Object.keys(o ?? {}).sort();

  for (const locale of ['nl', 'fr'] as const) {
    it(`has ${locale.toUpperCase()} text for every word in every starter, and nothing extra`, () => {
      const texts = STARTER_TEXT[locale]!;
      expect(keys(texts)).toEqual(BUILTIN_TEMPLATES.map((m) => m.meta.id).sort());
      for (const m of BUILTIN_TEMPLATES) {
        const t = texts[m.meta.id];
        const id = `${locale}/${m.meta.id}`;
        expect(keys(t.factors), id).toEqual(m.factors.map((f) => f.id).sort());
        expect(keys(t.strategies), id).toEqual(m.scenarios.map((s) => s.id).sort());
        expect(keys(t.walkthrough), id).toEqual(m.walkthrough.map((w) => w.id).sort());
        expect(keys(t.loops), id).toEqual(keys(m.loopLabels));
        expect(Boolean(t.matrix), id).toBe(Boolean(m.scenarioMatrix));
        for (const f of Object.values(t.factors)) expect(f.label.length * f.note.length, id).toBeGreaterThan(0);
      }
    });

    it(`changes only words when localising to ${locale.toUpperCase()}`, () => {
      for (const m of BUILTIN_TEMPLATES) {
        const l = localizeStarter(m, locale);
        expect(l.meta.title).not.toBe(m.meta.title);
        expect(l.factors.map((f) => [f.id, f.role, f.initial, f.position])).toEqual(m.factors.map((f) => [f.id, f.role, f.initial, f.position]));
        expect(l.links).toEqual(m.links);
        expect(l.scenarios.map((s) => s.overrides)).toEqual(m.scenarios.map((s) => s.overrides));
        expect(engineFor(l).windtunnel(l)).toEqual(engineFor(m).windtunnel(m));
      }
    });
  }

  it('keeps English as it is', () => {
    for (const m of BUILTIN_TEMPLATES) expect(localizeStarter(m, 'en')).toBe(m);
  });
});

describe('Snapping a dragged card', () => {
  const card = (id: string, x: number, y: number) =>
    ({ id, label: id, role: 'dynamic', tint: 'none', initial: 50, inertia: 2, position: { x, y }, pinnedToChart: true }) as const;
  const others = [card('a', 0, 0), card('b', 400, 300)];

  it('snaps onto a nearby centre line, each direction on its own, with a guide', () => {
    const near = snapCard([...others], new Set(['m']), { x: 5, y: 200 }, 7);
    expect(near.position).toEqual({ x: 0, y: 200 });
    expect(near.guides).toEqual([expect.objectContaining({ axis: 'x', at: 0 + CARD_W / 2 })]);
    const both = snapCard([...others], new Set(['m']), { x: 3, y: 296 }, 7);
    expect(both.position).toEqual({ x: 0, y: 300 });
    expect(both.guides.map((g) => g.axis).sort()).toEqual(['x', 'y']);
  });

  it('moves freely away from every line and ignores the cards being moved', () => {
    const free = snapCard([...others], new Set(['m']), { x: 150, y: 150 }, 7);
    expect(free).toEqual({ position: { x: 150, y: 150 }, guides: [] });
    const own = snapCard([...others], new Set(['a', 'b']), { x: 2, y: 2 }, 7);
    expect(own.position).toEqual({ x: 2, y: 2 });
  });
});
