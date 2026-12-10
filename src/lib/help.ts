import { kindOf } from '../engine/stockflow';
import type { DetectedLoop, ScenarioModel } from '../engine/types';
import type { Selection } from '../store/useStudio';
import type { StepId } from './steps';

/** The steps that explain themselves in the help box when nothing in them is selected. */
export const HELP_STEPS = ['projects', 'forces', 'map', 'futures', 'stress', 'present'] as const satisfies readonly StepId[];

/**
 * The help topic for what is selected on the canvas (a key under `help.` in the catalogue): a variable by what it
 * is (stock, flow, or its role), a link by its direction, a loop by its type, a comment box. Null when nothing is.
 */
export function selectionTopic(model: ScenarioModel, selection: Selection, loops: DetectedLoop[]): string | null {
  if (!selection) return null;
  if (selection.kind === 'note') return model.notes?.some((n) => n.id === selection.id) ? 'item.note' : null;
  if (selection.kind === 'loop') {
    const loop = loops.find((l) => l.key === selection.id);
    return loop ? `loop.${loop.type}` : null;
  }
  if (selection.kind === 'link') {
    const link = model.links.find((l) => l.id === selection.id);
    return link ? (link.limit ? 'link.limit' : link.polarity === 1 ? 'link.same' : 'link.opposite') : null;
  }
  const f = model.factors.find((x) => x.id === selection.id);
  if (!f) return null;
  if (f.role === 'lever') return 'role.lever';
  if (f.role === 'external') return 'role.external';
  if (f.kind === 'stock') return 'kind.stock';
  // A flow: a variable whose arrow runs into a stock.
  const intoStock = model.links.some((l) => {
    if (l.source !== f.id) return false;
    const to = model.factors.find((x) => x.id === l.target);
    return !!to && kindOf(to, true) === 'stock';
  });
  return intoStock ? 'kind.flow' : 'role.dynamic';
}
