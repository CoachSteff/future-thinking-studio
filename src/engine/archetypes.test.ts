import { describe, expect, it } from 'vitest';
import { normalizeModel } from './model';
import { engineFor } from './engine';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { ARCHETYPE_ROLES, type ArchetypeRole, type ArchetypeType, type ScenarioModel } from './types';
import { en, fr, nl } from '../i18n/messages';
import { argNames, formatMessage } from '../i18n/icu';

// The ten reference archetypes of the hosted edition, inlined as structure only (stocks, auxiliaries, polarities,
// delays), in their current form and as proposed in the review of 30 November 2026, plus variants a learner might draw.
type Delay = 'instant' | 'short' | 'long';
type Arrow = [string, string, 1 | -1, Delay?, number?];

function build(stocks: string[], auxiliaries: string[], arrows: Arrow[]): ScenarioModel {
  return normalizeModel({
    schemaVersion: '2.0.0',
    meta: { id: 'archetype', title: 'Archetype', horizon: 36 },
    factors: [...stocks.map((id) => ({ id, kind: 'stock' })), ...auxiliaries.map((id) => ({ id }))],
    links: arrows.map(([source, target, polarity, delay = 'instant', delayTime], i) => ({
      id: `l${i + 1}`, source, target, polarity, delay, ...(delayTime !== undefined ? { delayTime } : {}),
    })),
  })!;
}

function detect(m: ScenarioModel) {
  const e = engineFor(m);
  const loops = e.loops(m);
  const found = e.archetypes(m, loops);
  /** The roles of the first archetype of this type, as loop keys. */
  const roles = (type: ArchetypeType) => found.find((a) => a.type === type)?.roles as Partial<Record<ArchetypeRole, string>>;
  return { types: found.map((a) => a.type), roles };
}

const BWD: Arrow[] = [['goal', 'gap', 1], ['gap', 'action', 1, 'short'], ['action', 'state', 1, 'long'], ['state', 'gap', -1]];
const LTG: Arrow[] = [['effort', 'performance', 1], ['performance', 'effort', 1], ['performance', 'brake', 1, 'long'], ['brake', 'performance', -1], ['limit', 'brake', -1]];
const FTF: Arrow[] = [['pressure', 'problem', 1], ['problem', 'fix', 1, 'short', 1], ['fix', 'problem', -1], ['fix', 'consequence', 1, 'long'], ['consequence', 'problem', 1]];
const STB: Arrow[] = [
  ['pressure', 'symptom', 1], ['symptom', 'quick', 1, 'short', 1], ['quick', 'symptom', -1], ['symptom', 'fundamental', 1],
  ['fundamental', 'symptom', -1, 'long'], ['quick', 'side', 1, 'short'], ['side', 'fundamental', -1],
];
const EG: Arrow[] = [['goal', 'gap', 1], ['gap', 'pressure', 1], ['pressure', 'goal', -1], ['gap', 'action', 1], ['action', 'state', 1, 'short'], ['state', 'gap', -1]];
const ESC: Arrow[] = [
  ['act-a', 'threat-b', 1], ['threat-b', 'act-b', 1], ['act-b', 'threat-a', 1], ['threat-a', 'act-a', 1],
  ['act-a', 'threat-a', -1], ['act-b', 'threat-b', -1],
];
const STS: Arrow[] = [
  ['alloc', 'res-a', 1], ['res-a', 'success-a', 1, 'short'], ['success-a', 'alloc', 1],
  ['alloc', 'res-b', -1], ['res-b', 'success-b', 1, 'short'], ['success-b', 'alloc', -1],
];
const TOC: Arrow[] = [
  ['act-a', 'gain-a', 1], ['gain-a', 'act-a', 1], ['act-b', 'gain-b', 1], ['gain-b', 'act-b', 1],
  ['act-a', 'resource', -1, 'long'], ['act-b', 'resource', -1, 'long'], ['resource', 'gain-a', 1], ['resource', 'gain-b', 1], ['regen', 'resource', 1],
];
const GU_BASE: Arrow[] = [
  ['effort', 'demand', 1], ['demand', 'effort', 1], ['demand', 'performance', -1], ['performance', 'investment', -1],
  ['investment', 'capacity', 1, 'long'], ['capacity', 'performance', 1],
];
const GU_STANDARD: Arrow[] = [['performance', 'standard', 1, 'long'], ['standard', 'investment', 1]];
const AA_PARTNERS: Arrow[] = [['success-a', 'act-a', 1], ['act-a', 'success-b', 1, 'short'], ['success-b', 'act-b', 1], ['act-b', 'success-a', 1, 'short']];
const AA_FIX_A: Arrow[] = [['success-a', 'fix-a', -1], ['fix-a', 'success-a', 1], ['fix-a', 'success-b', -1, 'long']];
const AA_FIX_B: Arrow[] = [['success-b', 'fix-b', -1], ['fix-b', 'success-b', 1], ['fix-b', 'success-a', -1, 'long']];

const model = {
  bwd: (arrows = BWD) => build(['state'], ['goal', 'gap', 'action'], arrows),
  ltg: (arrows = LTG) => build(['performance'], ['effort', 'brake', 'limit'], arrows),
  ftf: (arrows = FTF) => build(['problem', 'consequence'], ['pressure', 'fix'], arrows),
  stb: (arrows = STB) => build(['symptom', 'side'], ['pressure', 'quick', 'fundamental'], arrows),
  eg: (arrows = EG) => build(['goal', 'state'], ['gap', 'pressure', 'action'], arrows),
  esc: () => build(['act-a', 'act-b'], ['threat-a', 'threat-b'], ESC),
  sts: (stocks = ['success-a', 'success-b']) => build(stocks, ['alloc', 'res-a', 'res-b', 'success-a', 'success-b'].filter((id) => !stocks.includes(id)), STS),
  toc: (arrows = TOC, users = ['a', 'b']) =>
    build([...users.map((u) => `act-${u}`), 'resource'], [...users.map((u) => `gain-${u}`), 'regen'], arrows),
  gu: (arrows: Arrow[]) => build(['demand', 'capacity'], ['effort', 'performance', 'investment', 'standard'], arrows),
  aa: (arrows: Arrow[]) => build(['success-a', 'success-b'], ['act-a', 'act-b', 'fix-a', 'fix-b'].filter((id) => arrows.some((a) => a.includes(id))), arrows),
};
const swap = (arrows: Arrow[], i: number, arrow: Arrow) => arrows.map((a, j) => (j === i ? arrow : a));

describe('System archetypes: the ten reference structures', () => {
  it('balancing process with delay, current and proposed (shorter action delay)', () => {
    for (const m of [model.bwd(), model.bwd(swap(BWD, 2, ['action', 'state', 1, 'long', 3]))]) {
      const { types, roles } = detect(m);
      expect(types).toEqual(['balancing-with-delay']);
      expect(roles('balancing-with-delay')).toEqual({ b: 'action>state>gap' });
    }
  });

  it('limits to growth, current and proposed (short delay on the brake)', () => {
    for (const m of [model.ltg(), model.ltg(swap(LTG, 2, ['performance', 'brake', 1, 'short']))]) {
      const { types, roles } = detect(m);
      expect(types).toEqual(['limits-to-growth']);
      expect(roles('limits-to-growth')).toEqual({ r: 'effort>performance', b: 'brake>performance' });
    }
  });

  it('fixes that fail: the consequence runs through the fix', () => {
    const { types, roles } = detect(model.ftf());
    expect(types).toEqual(['fixes-that-fail']);
    expect(roles('fixes-that-fail')).toEqual({ b: 'fix>problem', r: 'consequence>problem>fix' });
  });

  it('shifting the burden, with the side effect through the quick fix', () => {
    const { types, roles } = detect(model.stb());
    expect(types).toEqual(['shifting-the-burden']);
    expect(roles('shifting-the-burden')).toEqual({ fast: 'quick>symptom', slow: 'fundamental>symptom', side: 'fundamental>symptom>quick>side' });
  });

  it('eroding goals, not shifting the burden', () => {
    const { types, roles } = detect(model.eg());
    expect(types).toEqual(['eroding-goals']);
    expect(roles('eroding-goals')).toEqual({ goal: 'gap>pressure>goal', correction: 'action>state>gap' });
  });

  it('escalation: two balancing loops of the same shape and one reinforcing loop through both', () => {
    const { types, roles } = detect(model.esc());
    expect(types).toEqual(['escalation']);
    const r = roles('escalation');
    expect([r.partyA, r.partyB].sort()).toEqual(['act-a>threat-a', 'act-b>threat-b']);
    expect(r.spiral).toBe('act-a>threat-b>act-b>threat-a');
  });

  it('success to the successful, with stocks (current) and on plain levels (proposed)', () => {
    for (const m of [model.sts(), model.sts([])]) {
      const { types, roles } = detect(m);
      expect(types).toEqual(['success-to-the-successful']);
      const r = roles('success-to-the-successful');
      expect([r.partyA, r.partyB].sort()).toEqual(['alloc>res-a>success-a', 'alloc>res-b>success-b']);
    }
  });

  it('tragedy of the commons, not limits to growth', () => {
    const { types, roles } = detect(model.toc());
    expect(types).toEqual(['tragedy-of-the-commons']);
    expect(roles('tragedy-of-the-commons')).toEqual({
      growthA: 'act-a>gain-a', depleteA: 'act-a>resource>gain-a', growthB: 'act-b>gain-b', depleteB: 'act-b>resource>gain-b',
    });
  });

  it('growth and underinvestment, current and proposed (performance slows the growth effort), not limits to growth', () => {
    const current = [...GU_BASE, ['performance', 'demand', 1, 'long'], ...GU_STANDARD] as Arrow[];
    const proposed = [...GU_BASE, ['performance', 'effort', 1, 'long'], ...GU_STANDARD] as Arrow[];
    for (const [arrows, limit] of [[current, 'demand>performance'], [proposed, 'demand>performance>effort']] as const) {
      const { types, roles } = detect(model.gu(arrows));
      expect(types).toEqual(['growth-and-underinvestment']);
      expect(roles('growth-and-underinvestment')).toEqual({
        r: 'demand>effort', b: limit, invest: 'capacity>performance>investment', standard: 'capacity>performance>standard>investment',
      });
    }
  });

  it('accidental adversaries: the unintended harm is the hostility loop, not the partnership', () => {
    const { types, roles } = detect(model.aa([...AA_PARTNERS, ...AA_FIX_A, ...AA_FIX_B]));
    expect(types).toEqual(['accidental-adversaries']);
    expect(roles('accidental-adversaries')).toEqual({
      partnership: 'act-a>success-b>act-b>success-a', fixA: 'fix-a>success-a', fixB: 'fix-b>success-b', hostility: 'fix-a>success-b>fix-b>success-a',
    });
  });
});

describe('System archetypes: variants a learner might draw', () => {
  it('keeps fixes that fail and shifting the burden when the quick fix has no delay', () => {
    const ftf = detect(model.ftf(swap(FTF, 1, ['problem', 'fix', 1])));
    expect(ftf.roles('fixes-that-fail')).toEqual({ b: 'fix>problem', r: 'consequence>problem>fix' });
    const stb = detect(model.stb(swap(STB, 1, ['symptom', 'quick', 1])));
    expect(stb.roles('shifting-the-burden')?.fast).toBe('quick>symptom');
  });

  it('keeps eroding goals when the correction has no delay, and when the goal is lowered directly', () => {
    expect(detect(model.eg(swap(EG, 4, ['action', 'state', 1]))).types).toEqual(['eroding-goals']);
    const direct = build(['goal', 'state'], ['gap', 'action'], [['goal', 'gap', 1], ['gap', 'goal', -1], ['gap', 'action', 1], ['action', 'state', 1, 'short'], ['state', 'gap', -1]]);
    expect(detect(direct).roles('eroding-goals')).toEqual({ goal: 'gap>goal', correction: 'action>state>gap' });
  });

  it('finds escalation in Senge’s figure-eight, two balancing loops meeting in A relative to B', () => {
    const m = build(['res-a', 'res-b'], ['rel', 'act-a', 'act-b'], [
      ['res-a', 'rel', 1], ['res-b', 'rel', -1], ['rel', 'act-a', -1], ['rel', 'act-b', 1], ['act-a', 'res-a', 1, 'short'], ['act-b', 'res-b', 1, 'short'],
    ]);
    const { types, roles } = detect(m);
    expect(types).toEqual(['escalation']);
    expect(roles('escalation').spiral).toBeUndefined();
  });

  it('finds the tragedy with three users', () => {
    const c: Arrow[] = [['act-c', 'gain-c', 1], ['gain-c', 'act-c', 1], ['act-c', 'resource', -1, 'long'], ['resource', 'gain-c', 1]];
    expect(detect(model.toc([...TOC, ...c], ['a', 'b', 'c'])).types).toEqual(['tragedy-of-the-commons']);
  });

  it('reads one user of a resource as limits to growth', () => {
    const one = TOC.filter((a) => !a.some((id) => typeof id === 'string' && id.endsWith('-b')));
    expect(detect(model.toc(one, ['a'])).types).toEqual(['limits-to-growth']);
  });

  it('finds growth and underinvestment without the drifting standard', () => {
    const { roles } = detect(model.gu([...GU_BASE, ['performance', 'demand', 1, 'long']]));
    expect(roles('growth-and-underinvestment')).toEqual({ r: 'demand>effort', b: 'demand>performance', invest: 'capacity>performance>investment' });
  });

  it('reads one partner’s fix that harms the other as fixes that fail, with the harm as the consequence', () => {
    const { types, roles } = detect(model.aa([...AA_PARTNERS, ...AA_FIX_A]));
    expect(types).toEqual(['fixes-that-fail']);
    expect(roles('fixes-that-fail')).toEqual({ b: 'fix-a>success-a', r: 'act-b>success-a>fix-a>success-b' });
  });

  it('leaves a drain out in both orientations, but not a fix that acts elsewhere too', () => {
    // A growth loop with an outflow (stock to flow same, flow to stock opposite) and with forgetting inside the
    // inflow (stock to flow opposite, flow to stock same): neither drain is an archetype loop.
    const outflow = build(['s'], ['grow', 'out', 'limit'], [['s', 'grow', 1, 'short'], ['grow', 's', 1], ['s', 'out', 1], ['out', 's', -1], ['limit', 'out', 1]]);
    expect(detect(outflow).types).toEqual([]);
    const inflow = build(['s'], ['learn', 'coach'], [['coach', 'learn', 1], ['learn', 's', 1], ['s', 'learn', -1]]);
    expect(detect(inflow).types).toEqual([]);
    // The quick fix of fixes that fail, without any delay: it also feeds the consequence, so it is no drain.
    expect(detect(model.ftf(swap(FTF, 1, ['problem', 'fix', 1]))).types).toEqual(['fixes-that-fail']);
  });
});

describe('System archetypes: the starters keep their intended archetype', () => {
  const starter = (id: string) => structuredClone(BUILTIN_TEMPLATES.find((m) => m.meta.id === id)!);

  it('agency: limits to growth', () => {
    expect(detect(starter('agency-growth-burnout')).types).toEqual(['limits-to-growth']);
  });

  it('freelancer and shop: balancing process with delay', () => {
    expect(detect(starter('feast-famine-freelancer')).types).toEqual(['balancing-with-delay']);
    expect(detect(starter('shop-cash-inventory')).types).toEqual(['balancing-with-delay']);
  });

  it('discount: fixes that fail', () => {
    expect(detect(starter('discount-death-spiral')).types).toEqual(['fixes-that-fail']);
  });

  it('AI adoption: shifting the burden with the mandates as the fast fix, forgetting inside learning or split out', () => {
    const expected = {
      fast: 'mandates>usage>pressure',
      slow: 'adoption>pressure>coaching>learning>skills',
      side: 'adoption>pressure>mandates>safety>learning>skills',
    };
    const m = starter('ai-adoption-resistance');
    expect(detect(m).types).toEqual(['shifting-the-burden']);
    expect(detect(m).roles('shifting-the-burden')).toEqual(expected);
    // The split proposed for the starter wave: forgetting as a drain of its own.
    const split = structuredClone(m);
    split.links = split.links.filter((l) => !(l.source === 'skills' && l.target === 'learning'));
    split.factors.push({ ...split.factors.find((f) => f.id === 'learning')!, id: 'forgetting', formula: undefined });
    split.links.push(
      { ...split.links[0], id: 'forget-1', source: 'skills', target: 'forgetting', polarity: 1, delay: 'instant' },
      { ...split.links[0], id: 'forget-2', source: 'forgetting', target: 'skills', polarity: -1, delay: 'instant', rate: 100 },
    );
    expect(detect(split).types).toEqual(['shifting-the-burden']);
    expect(detect(split).roles('shifting-the-burden')).toEqual(expected);
  });

  it('consultancy wind tunnel: limits to growth, a reinvestment moat that copycats catch up with', () => {
    expect(detect(starter('consultancy-2x2-windtunnel')).types).toEqual(['limits-to-growth']);
  });
});

describe('System archetypes: interface words', () => {
  const TYPES: ArchetypeType[] = [
    'balancing-with-delay', 'limits-to-growth', 'fixes-that-fail', 'shifting-the-burden', 'eroding-goals',
    'escalation', 'success-to-the-successful', 'tragedy-of-the-commons', 'growth-and-underinvestment', 'accidental-adversaries',
  ];

  it('names, explains and asks the leverage question for every archetype in every language, with roles only', () => {
    const params = Object.fromEntries(ARCHETYPE_ROLES.map((r) => [r, 'none']));
    for (const [lang, cat] of Object.entries({ nl, en, fr }) as [string, Record<string, string>][]) {
      for (const type of TYPES) {
        for (const part of ['name', 'desc', 'question']) {
          const message = cat[`archetype.${type}.${part}`];
          expect(message, `${lang} ${type}.${part}`).toBeTruthy();
          expect(message).not.toMatch(/—/);
          for (const arg of argNames(message)) expect(ARCHETYPE_ROLES, `${lang} ${type}.${part}: {${arg}}`).toContain(arg);
          expect(formatMessage(message, params)).not.toMatch(/[{}]/);
        }
      }
    }
  });
});

describe('limit arrows (B-065)', () => {
  // The reference cases drawn with a limit arrow, against the same diagram with ordinary arrows only (`linearOnly`).
  it('leave the loops and the archetype recognised, a limit counting as opposite whichever direction it is drawn', async () => {
    const { REFERENCE_CASES } = await import('./referenceModes');
    const { buildModel } = await import('./conformance');
    for (const c of REFERENCE_CASES.filter((x) => x.archetype && x.cld.links.some((l) => l[4] === 'limit'))) {
      const variant = c;
      const plain = buildModel({ ...c, cld: c.linearOnly!.cld }, 'b').model;
      for (const flip of [false, true]) {
        const { model } = buildModel(variant, 'b');
        expect(model.links.filter((l) => l.limit).length, c.id).toBeGreaterThan(0);
        if (flip) model.links = model.links.map((l) => (l.limit ? { ...l, polarity: 1 } : l));
        const engine = engineFor(model);
        const loops = engine.loops(model);
        const plainLoops = engineFor(plain).loops(plain);
        // Every loop of the plain diagram is still there, with the same type. A diagram that adds a variable (the
        // tragedy's resource stock, B-077) routes a loop through it and may add loops of its own, so there it keeps at
        // least as many loops of each type.
        const extra = c.cld.variables.length > c.linearOnly!.cld.variables.length;
        if (!extra) for (const l of plainLoops) expect(loops.find((x) => x.key === l.key)?.type, `${c.id} ${l.key}`).toBe(l.type);
        else for (const type of ['R', 'B'])
          expect(loops.filter((x) => x.type === type).length, `${c.id} ${type}`).toBeGreaterThanOrEqual(plainLoops.filter((x) => x.type === type).length);
        expect(engine.archetypes(model, loops).map((a) => a.type), c.id).toContain(c.archetype);
      }
    }
  });
});
