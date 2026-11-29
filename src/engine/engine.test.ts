import { describe, expect, it } from 'vitest';
import { runSimulation } from './solver';
import { normalizeModel, tidyReferences } from './model';
import { decodeModel, encodeModel } from '../lib/share';
import { qrMatrix } from '../lib/qr';
import { localizeStarter, STARTER_TEXT } from '../templates/translations';
import { rate, robustness, scenarioOverrides, windTunnel } from './windtunnel';
import { detectLoops } from './loops';
import { detectArchetypes } from './archetypes';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { arcGeometry, assignPorts, CARD_H, CARD_W, edgePort, normalizePort, portPoint, PORTS, shapeFromPointer } from '../canvas/geometry';
import { engineFor } from './engine';
import { readFactor, toRatio } from './quantity';
import { classifyShape, SHAPES, shapeCurve } from './shape';
import { dominanceSegments } from './dominance';
import { loopMarker } from '../canvas/geometry';

describe('Tendency engine', () => {
  it('keeps all stocks strictly bounded inside (0, 1) across every starter model', () => {
    for (const template of BUILTIN_TEMPLATES) {
      const loops = detectLoops(template);
      const sim = runSimulation(template, { loops });
      expect(sim.times.length).toBeGreaterThan(100);
      for (const f of template.factors) {
        const series = sim.values[f.id];
        expect(series.length).toBe(sim.times.length);
        for (const v of series) {
          expect(Number.isFinite(v)).toBe(true);
          expect(v).toBeGreaterThan(0);
          expect(v).toBeLessThan(1);
        }
      }
    }
  });

  it('reproduces Limits to Growth in Agency growth & burnout (Hire early keeps quality above Push sales)', () => {
    const agency = BUILTIN_TEMPLATES[0];
    const loops = detectLoops(agency);
    expect(loops.some((l) => l.type === 'R')).toBe(true);
    expect(loops.some((l) => l.type === 'B' && l.hasDelay)).toBe(true);

    const archetypes = detectArchetypes(agency, loops);
    expect(archetypes.some((a) => a.type === 'limits-to-growth')).toBe(true);

    const pushSim = runSimulation(agency, {
      overrides: agency.scenarios.find((s) => s.id === 'push-sales')!.overrides,
      loops,
    });
    const hireEarlySim = runSimulation(agency, {
      overrides: agency.scenarios.find((s) => s.id === 'hire-early')!.overrides,
      loops,
    });

    const end = pushSim.times.length - 1;
    expect(hireEarlySim.values.quality[end]).toBeGreaterThan(pushSim.values.quality[end]);
    expect(hireEarlySim.values.workload[end]).toBeLessThan(pushSim.values.workload[end]);
  });

  it('responds live to mid-run user nudges', () => {
    const agency = BUILTIN_TEMPLATES[0];
    const base = runSimulation(agency);
    const nudged = runSimulation(agency, {
      nudges: [{ time: 6, factorId: 'workload', delta: 0.25 }],
    });
    const idxAt7 = base.times.findIndex((t) => t >= 7);
    expect(nudged.values.workload[idxAt7]).toBeGreaterThan(base.values.workload[idxAt7]);
  });
});

describe('Engine contract and quantities', () => {
  it('picks the tendency engine for models without an engine field', () => {
    const agency = BUILTIN_TEMPLATES[0];
    const engine = engineFor(agency);
    expect(engine.kind).toBe('tendency');
    expect(engine.run(agency).times.length).toBeGreaterThan(100);
  });

  it('reads a factor without a quantity as a tendency band', () => {
    const f = BUILTIN_TEMPLATES[0].factors.find((x) => !x.quantity)!;
    expect(readFactor(f, 0.1)).toMatchObject({ kind: 'tendency', band: 'very-low' });
    expect(readFactor(f, 0.5).band).toBe('medium');
    expect(readFactor(f, 0.95).band).toBe('very-high');
  });

  it('maps 0..1 onto a quantity and back', () => {
    const f = { ...BUILTIN_TEMPLATES[0].factors[0], quantity: { unit: 'clients', low: 0, high: 40, kind: 'level' as const } };
    const r = readFactor(f, 0.5);
    expect(r.kind).toBe('quantity');
    if (r.kind === 'quantity') expect(r.value).toBe(20);
    expect(toRatio(f, 30)).toBeCloseTo(0.75);
    expect(toRatio(f, 99)).toBe(1);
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
    const base = BUILTIN_TEMPLATES[0];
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

  it('classifies a loop as reinforcing when it has an even number of negative links', () => {
    for (const m of BUILTIN_TEMPLATES) {
      for (const loop of engineFor(m).loops(m)) {
        const negatives = loop.linkIds.filter((id) => m.links.find((l) => l.id === id)?.polarity === -1).length;
        expect(loop.type, `${m.meta.id} ${loop.code}`).toBe(negatives % 2 === 0 ? 'R' : 'B');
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

  it('shows the shift in dominance from growth to the burnout brake in the agency starter', () => {
    const m = byId('agency-growth-burnout');
    const e = engineFor(m);
    const loops = e.loops(m);
    const segs = dominanceSegments(e.run(m, { loops }));
    const types = segs.map((s) => loops.find((l) => l.key === s.key)?.type);
    expect(types[0]).toBe('R');
    expect(types).toContain('B');
  });

  it('does not let the length of a loop change its dominance score', () => {
    const f = (id: string, initial: number) => ({ id, initial });
    const L = (id: string, source: string, target: string) => ({ id, source, target, polarity: 1 });
    // A short loop and a slightly more active long loop: the long one must win.
    const m = normalizeModel({
      factors: [f('a', 0.8), f('b', 0.8), f('c', 0.82), f('d', 0.82), f('e', 0.82), f('g', 0.82)],
      links: [L('1', 'a', 'b'), L('2', 'b', 'a'), L('3', 'c', 'd'), L('4', 'd', 'e'), L('5', 'e', 'g'), L('6', 'g', 'c')],
    })!;
    const e = engineFor(m);
    const loops = e.loops(m);
    const long = loops.find((l) => l.factorIds.length === 4)!;
    expect(e.run(m, { loops }).dominantLoopByStep[0]).toBe(long.key);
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
    const base = BUILTIN_TEMPLATES[0];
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
          expect(ov.bias, `${m.meta.id}/${s.id}/${id} bias`).toBeUndefined();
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
    const withNote = { ...BUILTIN_TEMPLATES[0], notes: [{ id: 'n1', text: 'Why this loop?', position: { x: 10, y: 20 }, width: 260 }] };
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
      ['a', 'dynamic', 0.5],
      ['b', 'dynamic', 0.5],
    ]);
    expect(m.links).toHaveLength(1);
    expect(m.links[0]).toMatchObject({ source: 'a', target: 'b', polarity: -1, strength: 'normal', delay: 'instant' });
    expect(m.scenarios).toHaveLength(1);
    expect(engineFor(m).run(m).times.length).toBeGreaterThan(10);
  });

  it('caps the horizon and drops malformed strategies, axes and duplicates from outside input', () => {
    const base = BUILTIN_TEMPLATES[0];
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
    const base = BUILTIN_TEMPLATES[0];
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
