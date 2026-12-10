import type { ScenarioModel } from '../engine/types';
import { BUILTIN_TEMPLATES } from './starters';

export const AGENCY = 'agency-growth-burnout';

/** A built-in starter by its id. Tests use this, never a position: the order of the starters is free to change. */
export function starterById(id: string): ScenarioModel {
  const m = BUILTIN_TEMPLATES.find((t) => t.meta.id === id);
  if (!m) throw new Error(`No built-in starter with id ${id}`);
  return m;
}
