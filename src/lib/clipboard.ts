import { normalizeModel, parseJson } from '../engine/model';
import type { CanvasNote, CausalLink, Factor, ScenarioModel } from '../engine/types';

/** Marks clipboard text as cards from the studio, so other copied text is left alone on paste. */
const KIND = 'future-thinking-studio/cards';

export interface Cards {
  factors: Factor[];
  notes: CanvasNote[];
  /** Only the arrows whose both ends are among the cards. */
  links: CausalLink[];
}

/** The given variables and text boxes, with the arrows between them, as JSON for the clipboard. */
export function cardsToText(model: ScenarioModel, factorIds: string[], noteIds: string[]): string {
  const ids = new Set(factorIds);
  const cards = {
    kind: KIND,
    // Version 2: values as the stock-flow engine has them (schema 2). Version 1 held 0..1 values.
    version: 2,
    factors: model.factors.filter((f) => ids.has(f.id)),
    notes: (model.notes ?? []).filter((n) => noteIds.includes(n.id)),
    links: model.links.filter((l) => ids.has(l.source) && ids.has(l.target)),
  };
  return JSON.stringify(cards, null, 2);
}

/** Cards from clipboard text, checked like a model file; null when the text is not cards from the studio. */
export function cardsFromText(text: string): Cards | null {
  let raw: unknown;
  try {
    raw = parseJson(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null || (raw as { kind?: unknown }).kind !== KIND) return null;
  const { factors, notes, links, version } = raw as Record<string, unknown>;
  const model = normalizeModel({
    schemaVersion: version === 1 ? '1.0.0' : '2.0.0',
    factors: Array.isArray(factors) ? factors : [],
    notes,
    links: Array.isArray(links) ? links : [],
  });
  if (!model || (model.factors.length === 0 && (model.notes?.length ?? 0) === 0)) return null;
  return { factors: model.factors, notes: model.notes ?? [], links: model.links };
}
