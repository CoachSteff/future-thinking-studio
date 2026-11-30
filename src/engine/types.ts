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
   * share of the cause that flows in (or out, for an opposite link) per time unit; into an auxiliary, how many
   * units the effect moves per unit the cause moves.
   */
  rate?: number;
  /** Stock-flow engine, set behind ƒx: the delay in time units, in place of `delay`. */
  delayTime?: number;
}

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

export interface ScenarioMatrix {
  x: CriticalUncertainty;
  y: CriticalUncertainty;
  scenarios: Record<Quadrant, { name: string; narrative: string }>;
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
  };
  factors: Factor[];
  links: CausalLink[];
  /** Commentary text boxes on the map; absent in older files. */
  notes?: CanvasNote[];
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

export type ArchetypeType = 'limits-to-growth' | 'fixes-that-fail' | 'shifting-the-burden' | 'balancing-with-delay';

/** A recognised system archetype: which loops play which role in it. Wording lives in the interface. */
export interface DetectedArchetype {
  id: string;
  type: ArchetypeType;
  /**
   * Loop keys by role: `r` and `b` for the reinforcing and balancing loop; `fast`, `slow` and `side` for the
   * symptomatic solution, the fundamental solution and the side effect in shifting the burden.
   */
  roles: Partial<Record<'r' | 'b' | 'fast' | 'slow' | 'side', string>>;
  involvedFactorIds: string[];
}
