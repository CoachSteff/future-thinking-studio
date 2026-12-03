import type { ArchetypeType, LinkStrength } from './types';

/**
 * The textbook reference modes the studio's simulations are scored against (see `conformance.ts`): the five
 * basic modes of behaviour of Sterman and the ten system archetypes of Senge and Kim. Each case gives the
 * canonical causal loop diagram, the variables whose curve carries the reference mode, measurable shape
 * features (`features.ts`) and an expert version with stocks and formulas that a system dynamicist would build.
 *
 * Polarity: S = same direction, O = opposite. A gap is goal minus actual, so goal -> gap is S and actual -> gap
 * is O. A delay is the // of a causal loop diagram.
 */

export type Sign = 'S' | 'O';

/** A variable of the causal loop diagram. Without a role it is an ordinary (dynamic) variable. */
export interface CldVariable {
  id: string;
  label: string;
  role?: 'lever' | 'external';
  /** Marked as a stock on the simple face: an index that accumulates what flows in (B-064). */
  kind?: 'stock';
  /** "No ceiling" ticked on the simple face: an index that may grow past 100 (its maximum is none). */
  noCeiling?: true;
}

/**
 * An arrow of the causal loop diagram: from, to, polarity, a // delay, 'limit' for a limit arrow (B-065), and the
 * strength a participant picks for it on the simple face (Weak, Moderate, Strong; default normal, B-079).
 */
export type CldLink = [from: string, to: string, polarity: Sign, delay?: 'short' | 'long', kind?: 'limit', strength?: LinkStrength];

/** A goal: a fixed number, or the last value of a variable (the goal as it stands at the end). */
export type GoalRef = number | { variable: string };

/**
 * A measurable shape feature of one variable's curve. Shares (`min`, `depth`, `margin`) are of the curve's
 * magnitude (its largest absolute value); percentages (`max`, `within` of overshoot and goal) are of the
 * distance from the start to the goal. Windows are shares of the measured span (0 = its start, 1 = the end).
 */
export type Criterion = { id?: string; variable: string } & (
  /** It moves at all: its range is at least 1% of its magnitude. */
  | { kind: 'moves' }
  /** Only goes one way (reversals under 2% of its range are ignored). */
  | { kind: 'monotone'; dir: 'up' | 'down' }
  /** Changes direction at least `min` and at most `max` times (swings under 5% of its range are ignored). */
  | { kind: 'turningPoints'; min?: number; max?: number }
  /** Bends from speeding up to slowing down somewhere inside the curve: the S of S-shaped growth. */
  | { kind: 'inflection' }
  /** Levels off (or keeps moving): over its last 20%, it changes by less than 2% of its range. */
  | { kind: 'plateau'; present: boolean }
  /** Grows faster and faster: its last third moves at least `min` times as much as its first. */
  | { kind: 'accelerating'; min: number }
  /** Runs past its goal by at least `min` and at most `max` percent of the distance to it. */
  | { kind: 'overshoot'; goal: GoalRef; min?: number; max?: number }
  /** Ends within `within` percent of the distance to its goal. */
  | { kind: 'finalNearGoal'; goal: GoalRef; within: number }
  /** Rises to a peak inside `window`, then falls back by at least `fallBack` of what it gained. */
  | { kind: 'riseThenFall'; window: [number, number]; fallBack: number }
  /**
   * Dips to a trough inside `window`, at least `depth` (a share of the start value) below its start, then comes
   * back by at least `back` of the dip (1 = back where it started, above 1 = worse than before).
   */
  | { kind: 'dip'; window: [number, number]; depth: number; back: number }
  /** Ends above (up) or below (down) its start by at least `min`. */
  | { kind: 'trend'; dir: 'up' | 'down'; min: number }
  /** Its growth stalls: over the last 20% it climbs at most `max` times as fast as over its steepest 20%. */
  | { kind: 'stalls'; max: number }
  /** Ends below where `other` started, by at least `margin`. */
  | { kind: 'endsBelow'; other: string; margin: number }
);

/** A variable of the expert version: units, stocks and formulas, as set behind ƒx. */
export interface ExpertVariable {
  id: string;
  label: string;
  role?: 'lever' | 'external';
  kind?: 'stock';
  unit: string;
  initial: number;
  formula?: string;
  min?: number | null;
  max?: number | null;
}

/** An arrow of the expert version. Into a stock, `rate` is the share of the cause that flows per time unit (100 = all of it). */
export type ExpertLink = [from: string, to: string, polarity: Sign, options?: { rate?: number; delay?: 'short' | 'long' }];

export interface ExpertModel {
  variables: ExpertVariable[];
  links: ExpertLink[];
}

export interface ReferenceCase {
  id: string;
  name: string;
  kind: 'mode' | 'archetype';
  /** The archetype the studio should recognise in the causal loop diagram. */
  archetype?: ArchetypeType;
  /** Book and chapter. No page number unless checked in the book itself. */
  source: string;
  /** The reference mode in words. */
  referenceMode: string;
  /** Time units of the run, in every style. */
  horizon: number;
  cld: { variables: CldVariable[]; links: CldLink[] };
  /** The variables whose curves carry the reference mode. */
  carriers: string[];
  /** Style (b): the one disturbance added to the diagram, as a nudge (the studio's live push). */
  disturbance: { factorId: string; time: number; delta: number; why: string };
  criteria: Criterion[];
  /**
   * A mode whose textbook structure is non-linear (a limit, a depleting stock) is drawn in `cld` with that structure,
   * the way a participant marks it on the simple face: a limit arrow (B-065) or a variable marked as stock. The same
   * diagram with ordinary arrows only stays here: reported in style (b) as its own case, `<id>-linear`, but not
   * scored, because linear arrows cannot make the reference mode (Sterman, Business Dynamics, ch. 9).
   */
  linearOnly?: { cld: { variables: CldVariable[]; links: CldLink[] }; why: string; disturbance?: ReferenceCase['disturbance'] };
  /**
   * Style (c): the expert version. `k` scales every rate (not the delays): 1 normal, 0.5 gentle, 2 strong. The
   * carriers and goal variables keep their ids.
   */
  expert: (k: number) => ExpertModel;
}

const v = (id: string, label: string, role?: CldVariable['role']): CldVariable => (role ? { id, label, role } : { id, label });
const stock = (id: string, label: string, initial: number, unit: string, extra: Partial<ExpertVariable> = {}): ExpertVariable => ({
  id, label, kind: 'stock', unit, initial, ...extra,
});
/** A flow or other auxiliary computed by a formula; may go below 0, so it can be a net flow. */
const aux = (id: string, label: string, formula: string, unit: string, extra: Partial<ExpertVariable> = {}): ExpertVariable => ({
  id, label, unit, initial: 0, formula, min: null, ...extra,
});
const lever = (id: string, label: string, initial: number, unit: string): ExpertVariable => ({ id, label, role: 'lever', unit, initial });
const n = (x: number) => Number(x.toPrecision(6)).toString();

const STERMAN = 'Sterman, Business Dynamics (2000), ch. 4 (fundamental modes of dynamic behavior)';
const SENGE = 'Senge, The Fifth Discipline (1990), Appendix 2';
const KIM = 'Kim & Anderson, Systems Archetype Basics (1998)';

const goalSeekingCld = (delays: { action?: 'short' | 'long'; decision?: 'short' | 'long' }) => ({
  variables: [v('goal', 'Goal', 'lever'), v('gap', 'Gap'), v('action', 'Corrective action'), v('state', 'State')],
  links: [
    ['goal', 'gap', 'S'],
    ['state', 'gap', 'O'],
    ['gap', 'action', 'S', delays.decision],
    ['action', 'state', 'S', delays.action],
  ].map((l) => l.filter((x) => x !== undefined)) as CldLink[],
});

/** A stock that closes the gap to a goal through a corrective action, optionally with delays in the loop. */
const goalSeekingExpert = (k: number, gain: number, delays: { action?: 'short' | 'long'; decision?: 'short' | 'long' }): ExpertModel => ({
  variables: [
    lever('goal', 'Goal', 80, 'units'),
    aux('gap', 'Gap', '[Goal] - [State]', 'units'),
    aux('action', 'Corrective action', `[Gap] * ${n(gain * k)}`, 'units/month'),
    stock('state', 'State', 20, 'units'),
  ],
  links: [
    ['goal', 'gap', 'S'],
    ['state', 'gap', 'O'],
    ['gap', 'action', 'S', { delay: delays.decision }],
    ['action', 'state', 'S', { rate: 100, delay: delays.action }],
  ],
});

export const REFERENCE_CASES: ReferenceCase[] = [
  // ---- The five basic modes ----
  {
    id: 'exponential-growth',
    name: 'Exponential growth',
    kind: 'mode',
    source: `${STERMAN}; ch. 8 (first-order positive feedback)`,
    referenceMode: 'A reinforcing loop grows faster and faster, with no plateau: the J-curve.',
    horizon: 36,
    cld: { variables: [v('population', 'Population'), v('births', 'Births')], links: [['population', 'births', 'S'], ['births', 'population', 'S']] },
    carriers: ['population'],
    disturbance: { factorId: 'population', time: 1, delta: 10, why: 'A reinforcing loop at rest needs a first push.' },
    criteria: [
      { kind: 'moves', variable: 'population' },
      { kind: 'monotone', variable: 'population', dir: 'up' },
      { kind: 'accelerating', variable: 'population', min: 1.5 },
      { kind: 'plateau', variable: 'population', present: false },
    ],
    expert: (k) => ({
      variables: [stock('population', 'Population', 10, 'people'), aux('births', 'Births', `[Population] * ${n(0.08 * k)}`, 'people/month')],
      links: [['population', 'births', 'S'], ['births', 'population', 'S', { rate: 100 }]],
    }),
  },
  {
    id: 'goal-seeking',
    name: 'Goal seeking',
    kind: 'mode',
    source: `${STERMAN}; ch. 8 (first-order negative feedback)`,
    referenceMode: 'A balancing loop without delay closes the gap to its goal ever more slowly, without overshoot, and settles on the goal.',
    horizon: 36,
    cld: goalSeekingCld({}),
    carriers: ['state'],
    disturbance: { factorId: 'goal', time: 1, delta: 30, why: 'The goal is raised from 50 to 80: a step, the standard test input.' },
    criteria: [
      { kind: 'moves', variable: 'state' },
      { kind: 'monotone', variable: 'state', dir: 'up' },
      { kind: 'overshoot', variable: 'state', goal: { variable: 'goal' }, max: 2 },
      { kind: 'finalNearGoal', variable: 'state', goal: { variable: 'goal' }, within: 5 },
      { kind: 'plateau', variable: 'state', present: true },
    ],
    expert: (k) => goalSeekingExpert(k, 0.25, {}),
  },
  {
    id: 's-shaped-growth',
    name: 'S-shaped growth',
    kind: 'mode',
    source: `${STERMAN}; ch. 9 (S-shaped growth)`,
    referenceMode: 'Growth that first speeds up, then slows down as a limit nears, and levels off: an S-curve with an inflection point and a plateau. *On the simple face:* crowding (population relative to carrying capacity) is a limit arrow on births, the non-linear brake of the logistic model.',
    horizon: 60,
    cld: {
      variables: [
        v('population', 'Population'),
        v('births', 'Births'),
        v('crowding', 'Population relative to carrying capacity'),
        v('capacity', 'Carrying capacity', 'lever'),
      ],
      links: [
        ['population', 'births', 'S'],
        ['births', 'population', 'S'],
        ['population', 'crowding', 'S'],
        ['capacity', 'crowding', 'O'],
        ['crowding', 'births', 'O', undefined, 'limit'],
      ],
    },
    linearOnly: {
      why: 'With ordinary arrows the brake is linear: it pulls population back in proportion, so growth settles at once instead of first speeding up. The S needs a non-linear limit (Sterman, ch. 9).',
      cld: {
        variables: [v('population', 'Population'), v('births', 'Births'), v('adequacy', 'Resource adequacy'), v('capacity', 'Carrying capacity', 'lever')],
        links: [
          ['population', 'births', 'S'],
          ['births', 'population', 'S'],
          ['population', 'adequacy', 'O'],
          ['capacity', 'adequacy', 'S'],
          ['adequacy', 'births', 'S'],
        ],
      },
    },
    carriers: ['population'],
    disturbance: {
      factorId: 'population', time: 1, delta: 2,
      why: 'Growth from rest needs a first push, and a logistic starts small against its limit (Sterman, ch. 9): the population has 50 points of room, so a push of 10 already starts it at a fifth of the way to its plateau and the speeding-up half of the S is too short to show.',
    },
    criteria: [
      { kind: 'moves', variable: 'population' },
      { kind: 'monotone', variable: 'population', dir: 'up' },
      { kind: 'inflection', variable: 'population' },
      { kind: 'plateau', variable: 'population', present: true },
    ],
    expert: (k) => ({
      variables: [
        stock('population', 'Population', 2, 'people'),
        aux('births', 'Births', `[Population] * ${n(0.4 * k)} * [Resource adequacy]`, 'people/month'),
        aux('adequacy', 'Resource adequacy', '1 - [Population] / max(1, [Carrying capacity])', 'share'),
        lever('capacity', 'Carrying capacity', 100, 'people'),
      ],
      links: [
        ['population', 'births', 'S'],
        ['births', 'population', 'S', { rate: 100 }],
        ['population', 'adequacy', 'O'],
        ['capacity', 'adequacy', 'S'],
        ['adequacy', 'births', 'S'],
      ],
    }),
  },
  {
    id: 'overshoot-and-collapse',
    name: 'Overshoot and collapse',
    kind: 'mode',
    source: `${STERMAN}; ch. 9 (overshoot and collapse)`,
    referenceMode: 'Growth that consumes the resource it depends on: the population rises, peaks and collapses; the resource only declines. *On the simple face:* the population is a stock, and as in the tragedy of the commons (B-077) consumption fills a second stock, Resource used up, that is a limit arrow on the population; a stock that a limit arrow leaves never refills by itself, so the resource left only declines. The population feels the shrinking resource late: the // on consumption, on the resource left and on births is the delay in perceiving and responding to the limit that lets it overshoot (Sterman, ch. 9).',
    horizon: 120,
    cld: {
      variables: [
        { ...v('population', 'Population'), kind: 'stock' },
        v('births', 'Net births'),
        v('resource', 'Resource'),
        v('consumption', 'Consumption'),
        { ...v('used', 'Resource used up'), kind: 'stock' },
      ],
      links: [
        ['population', 'births', 'S'],
        ['births', 'population', 'S'],
        ['population', 'consumption', 'S', 'long'],
        ['consumption', 'used', 'S'],
        ['used', 'resource', 'O', 'long'],
        ['resource', 'births', 'S', 'long'],
        ['used', 'population', 'O', undefined, 'limit'],
      ],
    },
    linearOnly: {
      why: 'Without a stock the resource has no memory: it follows consumption at once and comes back as soon as the population falls, so it cannot be used up. The collapse needs the resource as a stock that is depleted (Sterman, ch. 4).',
      cld: {
        variables: [
          v('population', 'Population'),
          v('births', 'Net births'),
          v('adequacy', 'Resource adequacy'),
          v('resource', 'Resource'),
          v('consumption', 'Consumption'),
        ],
        links: [
          ['population', 'births', 'S'],
          ['births', 'population', 'S'],
          ['population', 'adequacy', 'O'],
          ['resource', 'adequacy', 'S'],
          ['adequacy', 'births', 'S'],
          ['population', 'consumption', 'S'],
          ['consumption', 'resource', 'O'],
        ],
      },
    },
    carriers: ['population', 'resource'],
    disturbance: { factorId: 'population', time: 1, delta: 10, why: 'Growth from rest needs a first push.' },
    criteria: [
      { kind: 'riseThenFall', variable: 'population', window: [0.1, 0.7], fallBack: 0.3 },
      { kind: 'monotone', variable: 'resource', dir: 'down' },
      { kind: 'trend', variable: 'resource', dir: 'down', min: 0.2 },
    ],
    expert: (k) => ({
      variables: [
        stock('population', 'Population', 2, 'people'),
        aux('births', 'Net births', `[Population] * ${n(0.3 * k)} * ([Resource adequacy] - 0.4)`, 'people/month'),
        aux('adequacy', 'Resource adequacy', '[Resource] / 100', 'share'),
        stock('resource', 'Resource', 100, 'tons'),
        aux('consumption', 'Consumption', `[Population] * ${n(0.02 * k)}`, 'tons/month'),
      ],
      links: [
        ['population', 'births', 'S'],
        ['births', 'population', 'S', { rate: 100 }],
        ['resource', 'adequacy', 'S'],
        ['adequacy', 'births', 'S'],
        ['population', 'consumption', 'S'],
        ['consumption', 'resource', 'O', { rate: 100 }],
      ],
    }),
  },
  {
    id: 'oscillation',
    name: 'Oscillation',
    kind: 'mode',
    source: STERMAN,
    referenceMode: 'A balancing loop with delays in perceiving and acting overshoots its goal again and again: repeated swings around the goal.',
    horizon: 90,
    cld: goalSeekingCld({ decision: 'short', action: 'long' }),
    carriers: ['state'],
    disturbance: { factorId: 'goal', time: 1, delta: 30, why: 'The goal is raised from 50 to 80: a step, the standard test input.' },
    criteria: [
      { kind: 'moves', variable: 'state' },
      { kind: 'turningPoints', variable: 'state', min: 4 },
      { kind: 'overshoot', variable: 'state', goal: { variable: 'goal' }, min: 10 },
    ],
    expert: (k) => goalSeekingExpert(k, 0.45, { decision: 'short', action: 'long' }),
  },

  // ---- The ten archetypes ----
  {
    id: 'limits-to-growth',
    name: 'Limits to growth',
    kind: 'archetype',
    archetype: 'limits-to-growth',
    source: `${SENGE}, 'Limits to growth'; ${KIM}, 'Limits to Success'`,
    referenceMode: 'Growth that slows as the limit bites and levels off: an S-curve with a plateau. *On the simple face:* the slowing action is a limit arrow: as it nears its maximum, it leaves performance ever less room to grow.',
    horizon: 60,
    cld: {
      variables: [v('effort', 'Growing action'), v('performance', 'Performance'), v('slowing', 'Slowing action'), v('constraint', 'Limiting condition', 'lever')],
      links: [
        ['effort', 'performance', 'S'],
        ['performance', 'effort', 'S'],
        ['performance', 'slowing', 'S', 'short'],
        ['slowing', 'performance', 'O', undefined, 'limit'],
        ['constraint', 'slowing', 'O'],
      ],
    },
    carriers: ['performance'],
    disturbance: { factorId: 'effort', time: 1, delta: 10, why: 'The growing action gets a first push.' },
    linearOnly: {
      why: 'With ordinary arrows the slowing action pulls performance back in proportion: growth runs into the index ceiling of 100 or settles at once, without the bend of an S. The limit has to bite harder as it nears (Senge, App. 2; Sterman, ch. 9).',
      cld: {
        variables: [v('effort', 'Growing action'), v('performance', 'Performance'), v('slowing', 'Slowing action'), v('constraint', 'Limiting condition', 'lever')],
        links: [
          ['effort', 'performance', 'S'],
          ['performance', 'effort', 'S'],
          ['performance', 'slowing', 'S', 'short'],
          ['slowing', 'performance', 'O'],
          ['constraint', 'slowing', 'O'],
        ],
      },
    },
    criteria: [
      { kind: 'moves', variable: 'performance' },
      { kind: 'monotone', variable: 'performance', dir: 'up' },
      { kind: 'inflection', variable: 'performance' },
      { kind: 'plateau', variable: 'performance', present: true },
    ],
    expert: (k) => ({
      variables: [
        aux('effort', 'Growing action', `[Performance] * ${n(0.4 * k)}`, 'clients/month'),
        stock('performance', 'Performance', 2, 'clients'),
        aux('slowing', 'Slowing action', '[Growing action] * [Performance] / max(1, [Limiting condition])', 'clients/month'),
        lever('constraint', 'Limiting condition', 100, 'clients'),
      ],
      links: [
        ['effort', 'performance', 'S', { rate: 100 }],
        ['performance', 'effort', 'S'],
        ['performance', 'slowing', 'S'],
        ['effort', 'slowing', 'S'],
        ['slowing', 'performance', 'O', { rate: 100 }],
        ['constraint', 'slowing', 'O'],
      ],
    }),
  },
  {
    id: 'shifting-the-burden',
    name: 'Shifting the burden',
    kind: 'archetype',
    archetype: 'shifting-the-burden',
    source: `${SENGE}, 'Shifting the burden'; ${KIM}, 'Shifting the Burden'`,
    referenceMode: 'The symptomatic solution relieves the symptom, which then returns; its side effect, the reliance on the quick fix, grows while the fundamental solution erodes.',
    horizon: 60,
    cld: {
      variables: [v('symptom', 'Problem symptom'), v('quickFix', 'Symptomatic solution'), v('fundamental', 'Fundamental solution'), v('side', 'Side effect')],
      links: [
        ['symptom', 'quickFix', 'S'],
        ['quickFix', 'symptom', 'O'],
        ['symptom', 'fundamental', 'S'],
        ['fundamental', 'symptom', 'O', 'long'],
        ['quickFix', 'side', 'S'],
        ['side', 'fundamental', 'O'],
      ],
    },
    carriers: ['symptom', 'side', 'fundamental'],
    disturbance: { factorId: 'symptom', time: 1, delta: 20, why: 'The problem flares up.' },
    criteria: [
      { kind: 'dip', variable: 'symptom', window: [0, 0.4], depth: 0.05, back: 0.3 },
      { kind: 'trend', variable: 'side', dir: 'up', min: 0.05 },
      { kind: 'trend', variable: 'fundamental', dir: 'down', min: 0.05 },
    ],
    expert: (k) => ({
      variables: [
        lever('load', 'Problem pressure', 10, 'issues/month'),
        stock('symptom', 'Problem symptom', 40, 'issues'),
        aux('quickFix', 'Symptomatic solution', `[Problem symptom] * ${n(0.3 * k)}`, 'issues/month'),
        aux('cure', 'Fundamental relief', `[Fundamental solution] * ${n(0.5 * k)}`, 'issues/month'),
        stock('fundamental', 'Fundamental solution', 10, 'capability'),
        aux('build', 'Building capability', `[Problem symptom] * ${n(0.02 * k)}`, 'capability/month'),
        stock('side', 'Side effect', 0, 'dependence'),
        aux('erosion', 'Erosion of capability', `[Fundamental solution] * [Side effect] * ${n(0.03 * k)}`, 'capability/month'),
      ],
      links: [
        ['load', 'symptom', 'S', { rate: 100 }],
        ['symptom', 'quickFix', 'S'],
        ['quickFix', 'symptom', 'O', { rate: 100 }],
        ['fundamental', 'cure', 'S'],
        ['cure', 'symptom', 'O', { rate: 100 }],
        ['symptom', 'build', 'S'],
        ['build', 'fundamental', 'S', { rate: 100, delay: 'long' }],
        ['quickFix', 'side', 'S', { rate: 2 * k }],
        ['fundamental', 'erosion', 'S'],
        ['side', 'erosion', 'S'],
        ['erosion', 'fundamental', 'O', { rate: 100 }],
      ],
    }),
  },
  {
    id: 'eroding-goals',
    name: 'Eroding goals',
    kind: 'archetype',
    archetype: 'eroding-goals',
    source: `${SENGE}, 'Eroding goals'; ${KIM}, 'Drifting Goals'`,
    referenceMode: 'When performance falls short, the goal is lowered instead: the goal drifts down and performance never gets back to the original goal. *On the simple face:* performance is a stock, and a pressure on performance (an external variable with an opposite arrow into it) keeps dragging it down, so the gap never closes on its own.',
    horizon: 60,
    cld: {
      variables: [
        v('goal', 'Goal'),
        v('gap', 'Gap'),
        v('action', 'Corrective action'),
        { ...v('state', 'Actual performance'), kind: 'stock' },
        v('pressure', 'Pressure to lower the goal'),
        v('drag', 'Pressure on performance', 'external'),
      ],
      links: [
        ['goal', 'gap', 'S'],
        ['state', 'gap', 'O'],
        ['gap', 'action', 'S'],
        ['action', 'state', 'S', 'long'],
        ['gap', 'pressure', 'S'],
        ['pressure', 'goal', 'O'],
        ['drag', 'state', 'O'],
      ],
    },
    linearOnly: {
      why: 'With one push on performance and nothing that keeps dragging it down, the gap closes: the pressure loop lowers the goal at once, the delayed corrective action then carries performance past it, the gap turns negative and the goal rises back by about a third of its fall. Measured in B-076: no strength or delay of the sweeps keeps the gap from changing sign. The steady drift needs a lasting pressure on performance (Senge, App. 2; Kim & Anderson).',
      cld: {
        variables: [v('goal', 'Goal'), v('gap', 'Gap'), v('action', 'Corrective action'), v('state', 'Actual performance'), v('pressure', 'Pressure to lower the goal')],
        links: [
          ['goal', 'gap', 'S'],
          ['state', 'gap', 'O'],
          ['gap', 'action', 'S'],
          ['action', 'state', 'S', 'long'],
          ['gap', 'pressure', 'S'],
          ['pressure', 'goal', 'O'],
        ],
      },
      disturbance: { factorId: 'state', time: 1, delta: -20, why: 'Performance falls behind the goal.' },
    },
    carriers: ['goal', 'state'],
    disturbance: { factorId: 'drag', time: 1, delta: 10, why: 'Something starts dragging performance down and keeps doing so.' },
    criteria: [
      { kind: 'trend', variable: 'goal', dir: 'down', min: 0.05 },
      { kind: 'monotone', variable: 'goal', dir: 'down' },
      { kind: 'endsBelow', variable: 'state', other: 'goal', margin: 0.05 },
    ],
    expert: (k) => ({
      variables: [
        stock('goal', 'Goal', 80, 'units'),
        aux('gap', 'Gap', '[Goal] - [Actual performance]', 'units'),
        aux('action', 'Corrective action', `[Gap] * ${n(0.25 * k)}`, 'units/month'),
        stock('state', 'Actual performance', 80, 'units'),
        aux('pressure', 'Pressure to lower the goal', `max(0, [Gap]) * ${n(0.05 * k)}`, 'units/month'),
        lever('wear', 'Wear', 3, 'units/month'),
      ],
      links: [
        ['goal', 'gap', 'S'],
        ['state', 'gap', 'O'],
        ['gap', 'action', 'S'],
        ['action', 'state', 'S', { rate: 100, delay: 'long' }],
        ['gap', 'pressure', 'S'],
        ['pressure', 'goal', 'O', { rate: 100 }],
        ['wear', 'state', 'O', { rate: 100 }],
      ],
    }),
  },
  {
    id: 'escalation',
    name: 'Escalation',
    kind: 'archetype',
    archetype: 'escalation',
    source: `${SENGE}, 'Escalation' (each party's wish to be ahead); ${KIM}, 'Escalation'; Sterman, Business Dynamics (2000), arms race (desired level = the other's plus a margin)`,
    referenceMode: "Each party answers the other's move to feel safe again: both activities climb, faster and faster.",
    horizon: 36,
    // B-073: each party's activity builds up (a stock), its own activity reassures it, the other's results threaten
    // it, and a lever says how far it wants to be ahead. Results pass the other's activity on at the arrow's strength
    // (130 % at normal), so each party weighs the other's gains above its own: the margin that makes the two
    // balancing loops escalate.
    cld: {
      variables: [
        { id: 'actA', label: "A's activity", kind: 'stock' },
        v('resA', 'Results of A'),
        v('threatA', 'Threat to A'),
        v('aheadA', "A's wish to be ahead", 'lever'),
        { id: 'actB', label: "B's activity", kind: 'stock' },
        v('resB', 'Results of B'),
        v('threatB', 'Threat to B'),
        v('aheadB', "B's wish to be ahead", 'lever'),
      ],
      links: [
        ['actA', 'resA', 'S'],
        ['actA', 'threatA', 'O'],
        ['resB', 'threatA', 'S'],
        ['aheadA', 'threatA', 'S'],
        ['threatA', 'actA', 'S'],
        ['actB', 'resB', 'S'],
        ['actB', 'threatB', 'O'],
        ['resA', 'threatB', 'S'],
        ['aheadB', 'threatB', 'S'],
        ['threatB', 'actB', 'S'],
      ],
    },
    linearOnly: {
      why: 'Senge\'s figure-eight through "A relative to B": both threats read that one variable, with a same and an opposite arrow of equal strength, so whatever pushes A up pushes B down as much. A\'s and B\'s activity keep their sum after the first move, under any linear rule and with activity as a stock as well (B-073), and settle on their average.',
      cld: {
        variables: [
          v('actA', "A's activity"),
          v('resA', 'Results of A'),
          v('rel', 'Results of A relative to B'),
          v('threatA', 'Threat to A'),
          v('actB', "B's activity"),
          v('resB', 'Results of B'),
          v('threatB', 'Threat to B'),
        ],
        links: [
          ['actA', 'resA', 'S'],
          ['resA', 'rel', 'S'],
          ['resB', 'rel', 'O'],
          ['rel', 'threatA', 'O'],
          ['threatA', 'actA', 'S'],
          ['rel', 'threatB', 'S'],
          ['threatB', 'actB', 'S'],
          ['actB', 'resB', 'S'],
        ],
      },
      disturbance: { factorId: 'actA', time: 1, delta: 10, why: 'A makes a move.' },
    },
    carriers: ['actA', 'actB'],
    disturbance: { factorId: 'aheadA', time: 1, delta: 10, why: 'A decides it wants to be ahead, not level.' },
    criteria: [
      { kind: 'trend', variable: 'actA', dir: 'up', min: 0.1 },
      { kind: 'trend', variable: 'actB', dir: 'up', min: 0.1 },
      { kind: 'monotone', variable: 'actB', dir: 'up' },
      { kind: 'accelerating', variable: 'actB', min: 1.2 },
    ],
    expert: (k) => ({
      variables: [
        stock('actA', "A's activity", 12, 'units'),
        aux('resA', 'Results of A', "[A's activity]", 'units'),
        aux('rel', 'Results of A relative to B', '[Results of A] - [Results of B]', 'units'),
        aux('threatA', 'Threat to A', `${n(0.3 * k)} * (0.25 * [Results of A] - 1.25 * [Results of A relative to B])`, 'units/month'),
        stock('actB', "B's activity", 10, 'units'),
        aux('resB', 'Results of B', "[B's activity]", 'units'),
        aux('threatB', 'Threat to B', `${n(0.3 * k)} * (0.25 * [Results of B] + 1.25 * [Results of A relative to B])`, 'units/month'),
      ],
      links: [
        ['actA', 'resA', 'S'],
        ['resA', 'rel', 'S'],
        ['resB', 'rel', 'O'],
        ['rel', 'threatA', 'O'],
        ['resA', 'threatA', 'S'],
        ['threatA', 'actA', 'S', { rate: 100 }],
        ['rel', 'threatB', 'S'],
        ['resB', 'threatB', 'S'],
        ['threatB', 'actB', 'S', { rate: 100 }],
        ['actB', 'resB', 'S'],
      ],
    }),
  },
  {
    id: 'success-to-the-successful',
    name: 'Success to the successful',
    kind: 'archetype',
    archetype: 'success-to-the-successful',
    source: `${SENGE}, 'Success to the successful'; ${KIM}, 'Success to the Successful'`,
    referenceMode: 'A small early lead wins more resources: the successful party keeps rising while the other declines.',
    horizon: 36,
    cld: {
      variables: [
        v('alloc', 'Allocation to A instead of B'),
        v('resA', 'Resources to A'),
        v('succA', 'Success of A'),
        v('resB', 'Resources to B'),
        v('succB', 'Success of B'),
      ],
      links: [
        ['alloc', 'resA', 'S'],
        ['resA', 'succA', 'S'],
        ['succA', 'alloc', 'S'],
        ['alloc', 'resB', 'O'],
        ['resB', 'succB', 'S'],
        ['succB', 'alloc', 'O'],
      ],
    },
    carriers: ['succA', 'succB'],
    disturbance: { factorId: 'succA', time: 1, delta: 10, why: 'A gets an early lead.' },
    criteria: [
      { kind: 'trend', variable: 'succA', dir: 'up', min: 0.1 },
      { kind: 'trend', variable: 'succB', dir: 'down', min: 0.1 },
      { kind: 'monotone', variable: 'succA', dir: 'up' },
      { kind: 'monotone', variable: 'succB', dir: 'down' },
    ],
    expert: (k) => ({
      variables: [
        aux('alloc', 'Allocation to A instead of B', '[Success of A]^2 / max(1, [Success of A]^2 + [Success of B]^2)', 'share'),
        aux('resA', 'Resources to A', `${n(10 * k)} * [Allocation to A instead of B]`, 'points/month'),
        stock('succA', 'Success of A', 55, 'points'),
        aux('decayA', 'Wear of A', `[Success of A] * ${n(0.1 * k)}`, 'points/month'),
        aux('resB', 'Resources to B', `${n(10 * k)} * (1 - [Allocation to A instead of B])`, 'points/month'),
        stock('succB', 'Success of B', 45, 'points'),
        aux('decayB', 'Wear of B', `[Success of B] * ${n(0.1 * k)}`, 'points/month'),
      ],
      links: [
        ['alloc', 'resA', 'S'],
        ['resA', 'succA', 'S', { rate: 100 }],
        ['succA', 'alloc', 'S'],
        ['alloc', 'resB', 'O'],
        ['resB', 'succB', 'S', { rate: 100 }],
        ['succB', 'alloc', 'O'],
        ['succA', 'decayA', 'S'],
        ['decayA', 'succA', 'O', { rate: 100 }],
        ['succB', 'decayB', 'S'],
        ['decayB', 'succB', 'O', { rate: 100 }],
      ],
    }),
  },
  {
    id: 'tragedy-of-the-commons',
    name: 'Tragedy of the commons',
    kind: 'archetype',
    archetype: 'tragedy-of-the-commons',
    source: `${SENGE}, 'Tragedy of the commons'; ${KIM}, 'Tragedy of the Commons'`,
    referenceMode: 'Each party grows its use of a shared resource; the gain per activity falls and total activity rises, then collapses. *On the simple face:* the shared resource is a stock, Resource used up, that total activity fills; it is a limit arrow on each party\'s activity and, after a //, drags the gain per activity down. A stock that a limit arrow leaves is used up and never refills by itself (B-077), so once the parties have exhausted it, their activity collapses and stays low.',
    horizon: 60,
    cld: {
      variables: [
        v('actA', "A's activity"),
        v('gainA', 'Net gains for A'),
        v('actB', "B's activity"),
        v('gainB', 'Net gains for B'),
        v('total', 'Total activity'),
        v('perUnit', 'Gain per individual activity'),
        v('limit', 'Resource limit', 'lever'),
        { ...v('used', 'Resource used up'), kind: 'stock' },
      ],
      links: [
        ['actA', 'gainA', 'S'],
        ['gainA', 'actA', 'S'],
        ['actB', 'gainB', 'S'],
        ['gainB', 'actB', 'S'],
        ['actA', 'total', 'S'],
        ['actB', 'total', 'S'],
        ['total', 'used', 'S'],
        ['used', 'perUnit', 'O', 'long'],
        ['limit', 'perUnit', 'S'],
        ['perUnit', 'gainA', 'S'],
        ['perUnit', 'gainB', 'S'],
        ['used', 'actA', 'O', undefined, 'limit'],
        ['used', 'actB', 'O', undefined, 'limit'],
      ],
    },
    carriers: ['total', 'perUnit', 'gainA'],
    // A shared push: with only A pushed, A's growth starves B at once (success to the successful, B-065).
    disturbance: { factorId: 'perUnit', time: 1, delta: 5, why: 'A good season: the resource pays a little more per activity, for both parties.' },
    linearOnly: {
      disturbance: { factorId: 'actA', time: 1, delta: 10, why: 'A steps up its use of the resource.' },
      why: 'With ordinary arrows and no stock nothing is used up: total activity runs into the index ceiling of 100 and stays there instead of collapsing. The resource has to be a stock that is depleted, and the depletion has to bite as it nears its limit (Senge, App. 2).',
      cld: {
        variables: [
          v('actA', "A's activity"),
          v('gainA', 'Net gains for A'),
          v('actB', "B's activity"),
          v('gainB', 'Net gains for B'),
          v('total', 'Total activity'),
          v('perUnit', 'Gain per individual activity'),
          v('limit', 'Resource limit', 'lever'),
        ],
        links: [
          ['actA', 'gainA', 'S'],
          ['gainA', 'actA', 'S'],
          ['actB', 'gainB', 'S'],
          ['gainB', 'actB', 'S'],
          ['actA', 'total', 'S'],
          ['actB', 'total', 'S'],
          ['total', 'perUnit', 'O', 'long'],
          ['limit', 'perUnit', 'S'],
          ['perUnit', 'gainA', 'S'],
          ['perUnit', 'gainB', 'S'],
        ],
      },
    },
    criteria: [
      { kind: 'riseThenFall', variable: 'total', window: [0.1, 0.8], fallBack: 0.2 },
      { kind: 'riseThenFall', variable: 'gainA', window: [0.05, 0.7], fallBack: 0.3 },
      { kind: 'trend', variable: 'perUnit', dir: 'down', min: 0.1 },
    ],
    expert: (k) => ({
      variables: [
        stock('actA', "A's activity", 1.2, 'boats'),
        aux('gainA', 'Net gains for A', "[A's activity] * [Gain per individual activity]", 'tons/month'),
        aux('growA', 'Investment by A', `${n(0.3 * k)} * ([Net gains for A] - 0.3 * [A's activity])`, 'boats/month'),
        stock('actB', "B's activity", 1, 'boats'),
        aux('gainB', 'Net gains for B', "[B's activity] * [Gain per individual activity]", 'tons/month'),
        aux('growB', 'Investment by B', `${n(0.3 * k)} * ([Net gains for B] - 0.3 * [B's activity])`, 'boats/month'),
        aux('total', 'Total activity', "[A's activity] + [B's activity]", 'boats'),
        stock('resource', 'Resource', 100, 'tons'),
        aux('perUnit', 'Gain per individual activity', '[Resource] / max(1, [Resource limit])', 'tons/boat/month'),
        lever('limit', 'Resource limit', 100, 'tons'),
        aux('harvest', 'Harvest', `[Total activity] * [Gain per individual activity] * ${n(0.5 * k)}`, 'tons/month'),
        aux('regrowth', 'Regrowth', `${n(0.25 * k)} * [Resource] * (1 - [Resource] / max(1, [Resource limit]))`, 'tons/month'),
      ],
      links: [
        ['actA', 'gainA', 'S'],
        ['gainA', 'growA', 'S'],
        ['actA', 'growA', 'O'],
        ['growA', 'actA', 'S', { rate: 100 }],
        ['actB', 'gainB', 'S'],
        ['gainB', 'growB', 'S'],
        ['actB', 'growB', 'O'],
        ['growB', 'actB', 'S', { rate: 100 }],
        ['actA', 'total', 'S'],
        ['actB', 'total', 'S'],
        ['total', 'harvest', 'S'],
        ['perUnit', 'harvest', 'S'],
        ['harvest', 'resource', 'O', { rate: 100 }],
        ['resource', 'regrowth', 'S'],
        ['limit', 'regrowth', 'S'],
        ['regrowth', 'resource', 'S', { rate: 100 }],
        ['resource', 'perUnit', 'S'],
        ['limit', 'perUnit', 'O'],
        ['perUnit', 'gainA', 'S'],
        ['perUnit', 'gainB', 'S'],
      ],
    }),
  },
  {
    id: 'fixes-that-fail',
    name: 'Fixes that fail',
    kind: 'archetype',
    archetype: 'fixes-that-fail',
    source: `${SENGE}, 'Fixes that fail'; ${KIM}, 'Fixes That Backfire'`,
    referenceMode: 'The fix relieves the symptom once, then its delayed unintended consequence brings the symptom back, worse than before: one dip, then a return above the start. *On the simple face:* the problem symptom and the unintended consequence are stocks; the consequence builds up.',
    horizon: 60,
    cld: {
      variables: [
        { ...v('symptom', 'Problem symptom'), kind: 'stock' },
        v('fix', 'Fix'),
        { ...v('consequence', 'Unintended consequence'), kind: 'stock' },
      ],
      links: [
        ['symptom', 'fix', 'S'],
        ['fix', 'symptom', 'O'],
        ['fix', 'consequence', 'S', 'long'],
        ['consequence', 'symptom', 'S'],
      ],
    },
    linearOnly: {
      why: 'Without stocks the fix is what accumulates and the consequence follows it; both run into 100, where their equal arrows cancel on the symptom, so it comes back exactly to its flare and never worse (measured in B-076: back 100%). The symptom and the consequence that builds up are stocks in the textbook diagram (Senge, App. 2; Kim & Anderson).',
      cld: {
        variables: [v('symptom', 'Problem symptom'), v('fix', 'Fix'), v('consequence', 'Unintended consequence')],
        links: [
          ['symptom', 'fix', 'S'],
          ['fix', 'symptom', 'O'],
          ['fix', 'consequence', 'S', 'long'],
          ['consequence', 'symptom', 'S'],
        ],
      },
    },
    carriers: ['symptom'],
    disturbance: { factorId: 'symptom', time: 1, delta: 20, why: 'The problem flares up.' },
    criteria: [
      { kind: 'dip', variable: 'symptom', window: [0, 0.5], depth: 0.05, back: 1.05 },
      { kind: 'turningPoints', variable: 'symptom', max: 2 },
    ],
    expert: (k) => ({
      variables: [
        lever('load', 'Problem pressure', 10, 'issues/month'),
        stock('symptom', 'Problem symptom', 60, 'issues'),
        aux('fix', 'Fix', `[Problem symptom] * ${n(0.3 * k)}`, 'issues/month'),
        stock('consequence', 'Unintended consequence', 0, 'issues/month'),
      ],
      links: [
        ['load', 'symptom', 'S', { rate: 100 }],
        ['symptom', 'fix', 'S'],
        ['fix', 'symptom', 'O', { rate: 100 }],
        ['fix', 'consequence', 'S', { rate: 5 * k, delay: 'long' }],
        ['consequence', 'symptom', 'S', { rate: 100 }],
      ],
    }),
  },
  {
    id: 'growth-and-underinvestment',
    name: 'Growth and underinvestment',
    kind: 'archetype',
    archetype: 'growth-and-underinvestment',
    source: `${SENGE}, 'Growth and underinvestment'; ${KIM}, 'Growth and Underinvestment'`,
    referenceMode: 'Demand grows until performance drops for lack of capacity; investment comes too late and too little, so growth stalls.',
    horizon: 90,
    cld: {
      variables: [
        v('growth', 'Growing action'),
        v('demand', 'Demand'),
        v('performance', 'Performance'),
        v('need', 'Perceived need to invest'),
        v('investment', 'Investment in capacity'),
        v('capacity', 'Capacity'),
        v('standard', 'Performance standard', 'lever'),
      ],
      links: [
        ['growth', 'demand', 'S'],
        ['demand', 'growth', 'S'],
        ['demand', 'performance', 'O'],
        ['performance', 'demand', 'S'],
        ['performance', 'need', 'O'],
        ['standard', 'need', 'S'],
        ['need', 'investment', 'S'],
        ['investment', 'capacity', 'S', 'long'],
        ['capacity', 'performance', 'S'],
      ],
    },
    carriers: ['demand', 'performance', 'capacity'],
    disturbance: { factorId: 'growth', time: 1, delta: 10, why: 'The growing action gets a first push.' },
    criteria: [
      { kind: 'trend', variable: 'demand', dir: 'up', min: 0.05 },
      { kind: 'stalls', variable: 'demand', max: 0.3 },
      { kind: 'trend', variable: 'performance', dir: 'down', min: 0.05 },
      { kind: 'trend', variable: 'capacity', dir: 'up', min: 0.05 },
    ],
    expert: (k) => ({
      variables: [
        aux('growth', 'Growing action', `[Demand] * ${n(0.15 * k)} * ([Performance] - 0.8)`, 'clients/month'),
        stock('demand', 'Demand', 10, 'clients'),
        aux('performance', 'Performance', 'min(1.5, [Capacity] / max(1, [Demand]))', 'share'),
        aux('need', 'Perceived need to invest', 'max(0, [Performance standard] - [Performance])', 'share'),
        aux('investment', 'Investment in capacity', `[Perceived need to invest] * ${n(3 * k)}`, 'clients/month'),
        stock('capacity', 'Capacity', 20, 'clients'),
        stock('standard', 'Performance standard', 1.2, 'share'),
        aux('drift', 'Drift of the standard', `([Performance] - [Performance standard]) * ${n(0.1 * k)}`, 'share/month'),
      ],
      links: [
        ['growth', 'demand', 'S', { rate: 100 }],
        ['demand', 'growth', 'S'],
        ['demand', 'performance', 'O'],
        ['performance', 'growth', 'S'],
        ['performance', 'need', 'O'],
        ['standard', 'need', 'S'],
        ['need', 'investment', 'S'],
        ['investment', 'capacity', 'S', { rate: 100, delay: 'long' }],
        ['capacity', 'performance', 'S'],
        ['performance', 'drift', 'S'],
        ['standard', 'drift', 'O'],
        ['drift', 'standard', 'S', { rate: 100 }],
      ],
    }),
  },
  {
    id: 'accidental-adversaries',
    name: 'Accidental adversaries',
    kind: 'archetype',
    archetype: 'accidental-adversaries',
    source:
      "Senge et al., The Fifth Discipline Fieldbook (1994), 'Accidental Adversaries' (not among the archetypes of Appendix 2 of The Fifth Discipline; chapter not checked in the book)",
    referenceMode: "Partners first gain from helping each other; then each one's own fix, which happens to hurt the other, turns the partnership hostile and both decline.",
    horizon: 60,
    // B-079: drawn as the Fieldbook tells it. Each party's success is a stock and grows on the other's activity (the
    // partnership); each raises its sights as it succeeds (ambition, a stock without a ceiling), and its own fix answers
    // the gap between ambition and success. The fix helps its own success a little (Weak) and, after a //, hurts the
    // other's a lot (Strong), as in the expert version (rate 50 against 150). Partners first gain; then ambition outruns
    // success, the fixes grow, and the hostility loop takes both down.
    cld: {
      variables: [
        v('actA', "A's activity for B"),
        { id: 'succB', label: "B's success", kind: 'stock' },
        v('actB', "B's activity for A"),
        { id: 'succA', label: "A's success", kind: 'stock' },
        { id: 'fixA', label: "A's own fix", noCeiling: true },
        { id: 'fixB', label: "B's own fix", noCeiling: true },
        { id: 'ambitionA', label: "A's ambition", kind: 'stock', noCeiling: true },
        { id: 'ambitionB', label: "B's ambition", kind: 'stock', noCeiling: true },
      ],
      links: [
        ['actA', 'succB', 'S', undefined, undefined, 'strong'],
        ['succB', 'actB', 'S'],
        ['actB', 'succA', 'S', undefined, undefined, 'strong'],
        ['succA', 'actA', 'S'],
        ['succA', 'fixA', 'O'],
        ['fixA', 'succA', 'S', undefined, undefined, 'gentle'],
        ['succB', 'fixB', 'O'],
        ['fixB', 'succB', 'S', undefined, undefined, 'gentle'],
        ['fixA', 'succB', 'O', 'short', undefined, 'strong'],
        ['fixB', 'succA', 'O', 'short', undefined, 'strong'],
        ['succA', 'ambitionA', 'S', undefined, undefined, 'strong'],
        ['ambitionA', 'fixA', 'S', undefined, undefined, 'strong'],
        ['succB', 'ambitionB', 'S', undefined, undefined, 'strong'],
        ['ambitionB', 'fixB', 'S', undefined, undefined, 'strong'],
      ],
    },
    linearOnly: {
      cld: {
        variables: [
          v('actA', "A's activity for B"),
          v('succB', "B's success"),
          v('actB', "B's activity for A"),
          v('succA', "A's success"),
          v('fixA', "A's own fix"),
          v('fixB', "B's own fix"),
        ],
        links: [
          ['actA', 'succB', 'S'],
          ['succB', 'actB', 'S'],
          ['actB', 'succA', 'S'],
          ['succA', 'actA', 'S'],
          ['succA', 'fixA', 'O'],
          ['fixA', 'succA', 'S'],
          ['succB', 'fixB', 'O'],
          ['fixB', 'succB', 'S'],
          ['fixA', 'succB', 'O', 'short'],
          ['fixB', 'succA', 'O', 'short'],
        ],
      },
      why:
        'The six-variable diagram with equal arrows is cooperative: read with each fix counted the other way round, every arrow reinforces, so a push up only moves every variable up (B-076). The fix needs something that outruns success (ambition, without a ceiling) and a harm stronger than its help.',
    },
    carriers: ['succA', 'succB'],
    disturbance: { factorId: 'actA', time: 1, delta: 10, why: 'A starts helping B.' },
    criteria: [
      { kind: 'riseThenFall', variable: 'succA', window: [0.02, 0.9], fallBack: 0.3 },
      { kind: 'riseThenFall', variable: 'succB', window: [0.02, 0.9], fallBack: 0.3 },
    ],
    expert: (k) => ({
      variables: [
        aux('actA', "A's activity for B", `${n(0.2 * k)} * [A's success]`, 'points/month'),
        stock('succB', "B's success", 20, 'points'),
        aux('actB', "B's activity for A", `${n(0.2 * k)} * [B's success]`, 'points/month'),
        stock('succA', "A's success", 20, 'points'),
        aux('fixA', "A's own fix", `${n(0.1 * k)} * max(0, [A's ambition] - [A's success])`, 'points/month'),
        aux('fixB', "B's own fix", `${n(0.1 * k)} * max(0, [B's ambition] - [B's success])`, 'points/month'),
        stock('ambitionA', "A's ambition", 20, 'points'),
        stock('ambitionB', "B's ambition", 20, 'points'),
        aux('raiseA', "A raises its sights", `${n(0.15 * k)} * [A's success]`, 'points/month'),
        aux('raiseB', "B raises its sights", `${n(0.15 * k)} * [B's success]`, 'points/month'),
        aux('wearA', "Wear of A's success", `${n(0.1 * k)} * [A's success]`, 'points/month'),
        aux('wearB', "Wear of B's success", `${n(0.1 * k)} * [B's success]`, 'points/month'),
      ],
      links: [
        ['actA', 'succB', 'S', { rate: 100 }],
        ['succB', 'actB', 'S'],
        ['actB', 'succA', 'S', { rate: 100 }],
        ['succA', 'actA', 'S'],
        ['succA', 'fixA', 'O'],
        ['ambitionA', 'fixA', 'S'],
        ['fixA', 'succA', 'S', { rate: 50 }],
        ['succB', 'fixB', 'O'],
        ['ambitionB', 'fixB', 'S'],
        ['fixB', 'succB', 'S', { rate: 50 }],
        ['fixA', 'succB', 'O', { rate: 150, delay: 'short' }],
        ['fixB', 'succA', 'O', { rate: 150, delay: 'short' }],
        ['succA', 'wearA', 'S'],
        ['wearA', 'succA', 'O', { rate: 100 }],
        ['succB', 'wearB', 'S'],
        ['wearB', 'succB', 'O', { rate: 100 }],
        ['succA', 'raiseA', 'S'],
        ['raiseA', 'ambitionA', 'S', { rate: 100 }],
        ['succB', 'raiseB', 'S'],
        ['raiseB', 'ambitionB', 'S', { rate: 100 }],
      ],
    }),
  },
  {
    id: 'balancing-loop-with-delay',
    name: 'Balancing loop with delay',
    kind: 'archetype',
    archetype: 'balancing-with-delay',
    source: `${SENGE}, 'Balancing process with delay'; ${STERMAN}`,
    referenceMode: 'Corrective action that works with a delay overshoots the goal and swings back before it settles.',
    horizon: 60,
    cld: goalSeekingCld({ action: 'long' }),
    carriers: ['state'],
    disturbance: { factorId: 'goal', time: 1, delta: 30, why: 'The goal is raised from 50 to 80: a step, the standard test input.' },
    criteria: [
      { kind: 'moves', variable: 'state' },
      { kind: 'overshoot', variable: 'state', goal: { variable: 'goal' }, min: 5 },
      { kind: 'turningPoints', variable: 'state', min: 2 },
      { kind: 'finalNearGoal', variable: 'state', goal: { variable: 'goal' }, within: 10 },
    ],
    expert: (k) => goalSeekingExpert(k, 1, { action: 'long' }),
  },
];
