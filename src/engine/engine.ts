import { detectArchetypes } from './archetypes';
import { detectLoops } from './loops';
import { runSimulation, type RunOptions } from './solver';
import { type TunnelResult, windTunnel } from './windtunnel';
import type {
  DetectedArchetype,
  DetectedLoop,
  EngineKind,
  ScenarioModel,
  SimulationResult,
} from './types';

/**
 * The one contract the screens talk to. Every engine computes on 0..1 values per factor, so screens never
 * care which engine ran; `quantity.ts` turns those values into words, percentages or real units.
 */
export interface SimulationEngine {
  kind: EngineKind;
  run(model: ScenarioModel, options?: RunOptions): SimulationResult;
  loops(model: ScenarioModel): DetectedLoop[];
  archetypes(model: ScenarioModel, loops: DetectedLoop[]): DetectedArchetype[];
  windtunnel(model: ScenarioModel): TunnelResult | null;
}

/**
 * The tendency model: each factor drifts towards a target set by the direction, strength and delay of its
 * causes. It shows direction and feedback, not forecasts. Nothing accumulates.
 */
export const tendencyEngine: SimulationEngine = {
  kind: 'tendency',
  run: runSimulation,
  loops: detectLoops,
  archetypes: detectArchetypes,
  windtunnel: (model) => windTunnel(model),
};

const ENGINES: Partial<Record<EngineKind, SimulationEngine>> = { tendency: tendencyEngine };

/** The engine a model asks for, falling back to the tendency engine until others exist. */
export function engineFor(model: ScenarioModel): SimulationEngine {
  return ENGINES[model.meta.engine ?? 'tendency'] ?? tendencyEngine;
}
