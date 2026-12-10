export type FactorRole = 'dynamic' | 'lever' | 'external';
/** The variable's colour on the map, in the chart and in the simulation; 'none' is neutral. */
export type FactorTint = 'none' | 'blue' | 'teal' | 'green' | 'yellow' | 'amber' | 'coral' | 'pink' | 'purple';
export type LinkStrength = 'gentle' | 'normal' | 'strong';
export type LinkDelay = 'instant' | 'short' | 'long';
export type LinkPolarity = 1 | -1;

export interface Factor {
  id: string;
  label: string;
  role: FactorRole;
  tint: FactorTint;
  /**
   * Starting value, in `unit`. Without a unit it is an index: 50 is average, 100 is high, and a stock may grow
   * well beyond it.
   */
  initial: number;
  /** Not used by the stock-flow engine; kept so older files keep their shape. */
  inertia: number;
  position: { x: number; y: number };
  pinnedToChart: boolean;
  /** Optional plain-language definition / workshop assumption shown on hover */
  note?: string;
  /** Performance indicator: +1 higher is better, -1 lower is better, 0 or absent is not an indicator. */
  desirability?: 1 | -1 | 0;
  /** What the value counts, such as "clients" or "EUR". Absent: an index without a unit. */
  unit?: string;
  /**
   * Stock-flow engine. A stock accumulates what flows in through its causes; an auxiliary follows its causes
   * directly. Absent means auxiliary.
   */
  kind?: FactorKind;
  /** Stock-flow engine: lower limit. Absent is 0; null is no lower limit, so the value may go negative. */
  min?: number | null;
  /** Stock-flow engine: upper limit. Absent or null is no upper limit. */
  max?: number | null;
  /**
   * Stock-flow engine, set behind ƒx: an auxiliary's value as a formula over its causes, in place of the
   * percentages on its arrows (see `formula.ts`). Ignored on a stock.
   */
  formula?: string;
  /**
   * An uploaded data series (B-048, hosted edition). With mode 'follow' the variable is a data variable: its value
   * at each time unit is the series, interpolated (see `seriesAt`), and its causes play no part. With 'compare' it
   * runs as modelled and the chart shows the series beside it. Share links and exported files leave `points` out
   * (`withoutSeries`); a data variable without them runs at its starting value.
   */
  data?: FactorData;
}

export interface FactorData {
  mode: 'follow' | 'compare';
  /** The file's name and the value column's header, as plain text from the file: shown, never interpreted. */
  source: string;
  column: string;
  /** Show the series as reference dots on the chart "Behaviour over time". */
  showOnChart?: boolean;
  /** [time, value] pairs, rising in time with no repeats (`normalizeSeries`). Absent once shared or exported. */
  points?: [number, number][];
}

export type FactorKind = 'stock' | 'auxiliary';


/** Which engine runs a model. Every model is stock-flow since schema 2.0.0; 'tendency' is the retired 0..1 engine. */
export type EngineKind = 'tendency' | 'stock-flow';

export interface CausalLink {
  id: string;
  source: string;
  target: string;
  polarity: LinkPolarity;
  strength: LinkStrength;
  delay: LinkDelay;
  /** Sideways bow of the arrow as a share of its length; the sign picks the side. Never zero on screen. */
  curvature: number;
  /** Slides the bend along the arrow, as a share of its length; absent means centred. */
  skew?: number;
  /** Connector bullet on the source card chosen by hand ('e', or a free spot 'e:0.3'); absent means picked automatically. */
  sourcePort?: string;
  /** Connector bullet on the target card chosen by hand; absent means picked automatically. */
  targetPort?: string;
  label?: string;
  /**
   * Stock-flow engine, set behind ƒx: the exact effect in percent, in place of `strength`. Into a stock, the
   * share of the cause that flows in (or out, for an opposite link) per time unit, an index cause counted from
   * its middle (50); into an auxiliary, how many
   * units the effect moves per unit the cause moves.
   */
  rate?: number;
  /** Stock-flow engine, set behind ƒx: the delay in time units, in place of `delay`. */
  delayTime?: number;
  /**
   * A limit arrow (B-065): the cause brakes the effect's growth instead of pushing it. The effect's growth is
   * multiplied by (1 - x/K), x the cause within its range and K its maximum, whichever direction the arrow has;
   * loops count it as opposite, as it always brakes. See `runStockFlow`. Absent: an ordinary arrow.
   */
  limit?: boolean;
}

/** The direction a link works in for loops: a limit always brakes, so it counts as opposite. */
export const signOf = (link: Pick<CausalLink, 'polarity' | 'limit'>): LinkPolarity => (link.limit ? -1 : link.polarity);

export interface ScenarioOverride {
  /** The variable's value in this strategy or scenario, in its own unit. */
  initial?: number;
}

/**
 * A strategy: a set of values for the policy variables. Stored under `scenarios` in model files for
 * backward compatibility; in the interface and in foresight terms a scenario is an external future
 * (a quadrant of the scenario matrix), and this is a strategy.
 */
export interface Scenario {
  id: string;
  name: string;
  description?: string;
  colorIndex: number;
  overrides: Record<string, ScenarioOverride>;
}

/** One axis of the scenario matrix: a critical uncertainty, carried by an exogenous variable. */
export interface CriticalUncertainty {
  /** The exogenous variable that carries this uncertainty. */
  factorId: string;
  lowLabel: string;
  highLabel: string;
  /** The variable's value at each pole of the axis, in its own unit. */
  low: number;
  high: number;
}

/** The quadrants: q1 top left (x low, y high), q2 top right, q3 bottom left, q4 bottom right (x high, y low). */
export type Quadrant = 'q1' | 'q2' | 'q3' | 'q4';
export const QUADRANTS: Quadrant[] = ['q1', 'q2', 'q3', 'q4'];

/** At most this many signposts per scenario (B-116). */
export const MAX_SIGNPOSTS = 5;

/**
 * A signpost (B-116): an observable early sign that a scenario is arriving. It may watch a model variable crossing
 * a threshold in that variable's own unit, such as "Client budgets rising above 70". Nothing matches it
 * automatically; it is there to watch for.
 */
export interface Signpost {
  text: string;
  /** The variable it watches; absent: a sign without a variable. */
  factorId?: string;
  /** With a variable: whether the sign is the variable rising above or falling below the threshold. */
  direction?: 'above' | 'below';
  /** With a variable: the threshold, in the variable's own unit. */
  threshold?: number;
}

export interface MatrixScenario {
  name: string;
  narrative: string;
  /** Absent or empty: none yet. */
  signposts?: Signpost[];
}

export interface ScenarioMatrix {
  x: CriticalUncertainty;
  y: CriticalUncertainty;
  scenarios: Record<Quadrant, MatrixScenario>;
}

export interface WalkthroughStep {
  id: string;
  title: string;
  note: string;
  visibleFactorIds: string[];
}

/** A free text box on the map for commentary. It is not part of the model's behaviour. */
export interface CanvasNote {
  id: string;
  text: string;
  position: { x: number; y: number };
  /** Width in canvas pixels; the height follows the text. */
  width: number;
  /** Background colour from the same pastel palette as variables; absent or 'none' is neutral. */
  tint?: FactorTint;
}

/** The five STEEP sectors a driving force belongs to (B-117). */
export const STEEP = ['social', 'technological', 'economic', 'environmental', 'political'] as const;
export type SteepCategory = (typeof STEEP)[number];
/** A predetermined element (it will happen, only its pace is open) or a critical uncertainty (it can go either way). */
export type ForceKind = 'predetermined' | 'uncertainty';
export const FORCE_KINDS: ForceKind[] = ['predetermined', 'uncertainty'];
/** Impact on the research question, 1 (small) to 5 (decisive). */
export const MAX_IMPACT = 5;

/**
 * A driving force from outside the system, collected while framing the question (B-117). It is not part of the
 * model's behaviour until it is placed on the map, as an exogenous variable that `factorId` then names.
 */
export interface DrivingForce {
  id: string;
  name: string;
  category: SteepCategory;
  kind: ForceKind;
  impact: number;
  factorId?: string;
  /**
   * The colour of a force that is not on the map yet (B-143). A placed force has no colour of its own: it shows its
   * variable's tint, and placing hands this colour to the variable.
   */
  tint?: FactorTint;
}

export interface ScenarioModel {
  schemaVersion: '2.0.0';
  meta: {
    id: string;
    title: string;
    description: string;
    category?: string;
    author?: string;
    timeUnit: string;
    horizon: number;
    dt: number;
    isCustomTemplate?: boolean;
    /** Defaults to 'tendency' when absent. */
    engine?: EngineKind;
    /** Framing: the question the model helps to answer. */
    question?: string;
    /** Framing: what lies inside the system boundary, and what is left outside. */
    boundary?: string;
    /** Seed for `random` and `normal` in formulas, set by "New draw"; a model without one draws with seed 0. */
    seed?: number;
    /**
     * The horizon the model's pace is set for (B-090): at this horizon the simple time constants run as written, at
     * twice it twice as slow. Absent: the constants run as written. Set by "Slow down time" (B-090) or exactly behind ƒx.
     */
    paceHorizon?: number;
  };
  factors: Factor[];
  links: CausalLink[];
  /** Commentary text boxes on the map; absent in older files. */
  notes?: CanvasNote[];
  /** Driving forces from the framing panel (B-117); absent when there are none. */
  forces?: DrivingForce[];
  loopLabels: Record<string, string>;
  scenarios: Scenario[];
  scenarioMatrix?: ScenarioMatrix;
  walkthrough: WalkthroughStep[];
}

export interface LiveNudge {
  time: number;
  factorId: string;
  delta: number;
}

export interface SimulationResult {
  times: number[];
  /** values[factorId][stepIndex] in [0, 1] */
  values: Record<string, number[]>;
  /** Instantaneous signed signal intensity per link at each step */
  linkSignals: Record<string, number[]>;
  /** Dominant loop key at each step (if loops exist) */
  dominantLoopByStep: Array<string | null>;
  /** Every loop that dominates at each step: the top loop and loops of its polarity with a near-equal score. */
  dominantLoopsByStep?: string[][];
}

export interface DetectedLoop {
  /** Stable identity: the variable ids of the cycle, rotated to start at the smallest id. */
  key: string;
  /** R1, R2, B1, B2: numbered per type, shortest loops first. */
  code: string;
  /** R = reinforcing (an even number of opposite links), B = balancing (an odd number). */
  type: 'R' | 'B';
  /** The name the user gave the loop, if any. All other wording lives in the interface catalogue. */
  label?: string;
  factorIds: string[];
  linkIds: string[];
  hasDelay: boolean;
}

export type ArchetypeType =
  | 'balancing-with-delay'
  | 'limits-to-growth'
  | 'fixes-that-fail'
  | 'shifting-the-burden'
  | 'eroding-goals'
  | 'escalation'
  | 'success-to-the-successful'
  | 'tragedy-of-the-commons'
  | 'growth-and-underinvestment'
  | 'accidental-adversaries';

/**
 * The part a loop plays in an archetype, by type:
 * - balancing with delay: `b`, the delayed correction;
 * - limits to growth: `r`, the growth engine, and `b`, the limit;
 * - fixes that fail: `b`, the quick fix, and `r`, its unintended consequence;
 * - shifting the burden: `fast`, the symptomatic solution, `slow`, the fundamental solution, and `side`, the side
 *   effect (optional);
 * - eroding goals: `goal`, the loop that lowers the goal, and `correction`, the loop that corrects the state;
 * - escalation: `partyA` and `partyB`, each party's balancing loop, and `spiral`, the reinforcing loop through both
 *   (absent when the two loops meet in one variable, the figure-eight);
 * - success to the successful: `partyA` and `partyB`, each party's reinforcing loop;
 * - tragedy of the commons: `growthA` and `growthB`, each user's growth loop, and `depleteA` and `depleteB`, each
 *   user's balancing loop through the shared resource;
 * - growth and underinvestment: `r`, the growth engine, `b`, the limit, `invest`, the delayed investment in
 *   capacity, and `standard`, the drifting performance standard (optional);
 * - accidental adversaries: `partnership`, the reinforcing loop of mutual help, `fixA` and `fixB`, each partner's
 *   own fix, and `hostility`, the reinforcing loop through both fixes.
 */
export const ARCHETYPE_ROLES = [
  'r', 'b', 'fast', 'slow', 'side', 'goal', 'correction', 'partyA', 'partyB', 'spiral',
  'growthA', 'growthB', 'depleteA', 'depleteB', 'invest', 'standard', 'partnership', 'fixA', 'fixB', 'hostility',
] as const;
export type ArchetypeRole = (typeof ARCHETYPE_ROLES)[number];

/** A recognised system archetype: which loops play which role in it. Wording lives in the interface. */
export interface DetectedArchetype {
  id: string;
  type: ArchetypeType;
  /** Loop keys by role; see `ArchetypeRole`. */
  roles: Partial<Record<ArchetypeRole, string>>;
  involvedFactorIds: string[];
}
