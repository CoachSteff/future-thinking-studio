import { detectArchetypes } from './archetypes';
import { detectLoops } from './loops';
import { runStockFlow, type StockFlowOptions } from './stockflow';
import { type TunnelResult, windTunnel } from './windtunnel';
import type {
  DetectedArchetype,
  DetectedLoop,
  EngineKind,
  ScenarioModel,
  SimulationResult,
} from './types';

/** Options for a run; `loops` lets an engine report which loop dominates when. */
export type RunOptions = StockFlowOptions & { loops?: DetectedLoop[] };

/**
 * The one contract the screens talk to. Values are real numbers in each variable's own unit (an index of
 * 0..100 when it has none); `quantity.ts` turns them into words, bars or units.
 */
export interface SimulationEngine {
  kind: EngineKind;
  run(model: ScenarioModel, options?: RunOptions): SimulationResult;
  loops(model: ScenarioModel): DetectedLoop[];
  archetypes(model: ScenarioModel, loops: DetectedLoop[]): DetectedArchetype[];
  windtunnel(model: ScenarioModel): TunnelResult | null;
}

/**
 * Stocks accumulate, auxiliaries follow their causes; nothing has a limit the model does not set (see
 * `stockflow.ts`).
 */
export const stockFlowEngine: SimulationEngine = {
  kind: 'stock-flow',
  run: (model, options) => runStockFlow(model, options),
  loops: detectLoops,
  archetypes: detectArchetypes,
  windtunnel: (model) => windTunnel(model),
};

/** Every model runs on the stock-flow engine; older files are converted when they are read. */
export function engineFor(_model: ScenarioModel): SimulationEngine {
  return stockFlowEngine;
}
