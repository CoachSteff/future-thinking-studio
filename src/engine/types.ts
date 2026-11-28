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
  /** Normalized starting level in [0, 1] */
  initial: number;
  /** Equilibrium response time constant (time units, default 2.0) */
  inertia: number;
  position: { x: number; y: number };
  pinnedToChart: boolean;
  /** Optional plain-language definition / workshop assumption shown on hover */
  note?: string;
  /** Performance indicator: +1 higher is better, -1 lower is better, 0 or absent is not an indicator. */
  desirability?: 1 | -1 | 0;
  /**
   * Optional real-world meaning of the 0..1 value. Without it a factor is a pure tendency (shown as low/high).
   * The tendency engine ignores it; it only changes how values are shown, and it is what a future
   * stock-and-flow engine will read.
   */
  quantity?: FactorQuantity;
}

/**
 * Maps the engine's 0..1 value onto a real scale: 0 -> `low`, 1 -> `high`, in `unit` (e.g. "clients", "EUR").
 * `kind: 'level'` is a state you can read off at any moment (trust, workload); `kind: 'stock'` accumulates
 * inflow minus outflow (cash, inventory) and is only simulated as a true stock by a stock-and-flow engine.
 */
export interface FactorQuantity {
  unit: string;
  low: number;
  high: number;
  kind: 'level' | 'stock';
  /** Decimals to show; defaults to 0. */
  decimals?: number;
}

/** Which engine runs a model. Only 'tendency' exists today; 'stock-flow' is reserved. */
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
}

export interface ScenarioOverride {
  initial?: number;
  /** Constant external pressure shift in [-0.5, +0.5] */
  bias?: number;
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
  /** The variable's value (0..1) at each pole of the axis. */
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
  schemaVersion: '1.0.0';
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
  /** R = reinforcing (an even number of negative links), B = balancing (an odd number). */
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
