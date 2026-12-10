import { create } from 'zustand';
import { engineFor } from '../engine/engine';
import { QUADRANTS } from '../engine/types';
import { useStudio } from '../store/useStudio';

/**
 * What the member is looking at right now, in plain terms, for an assistant: the step, and on that step what is
 * selected or shown. An edition sends it along with the model, so a question such as "why is this one red?"
 * is answered about the thing on screen. Names, not ids, wherever a person would use a name.
 */
export interface StudioView {
  step: string;
  [detail: string]: unknown;
}

/**
 * The slide Present is on: it lives in that step's own state, so the step reports it here. `request` asks the
 * step to show a slide by number (an assistant's action); the step clears it once shown.
 */
export const usePresentSlide = create<{ slide: { number: number; of: number; title: string } | null; request: number | null }>(() => ({
  slide: null,
  request: null,
}));

export function currentView(): StudioView {
  const { step, screen, model, selection } = useStudio.getState();
  if (screen) return { step: `screen:${screen}` };
  const name = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;

  if (step === 'map') {
    if (!selection) return { step };
    if (selection.kind === 'factor') return { step, selected: { variable: name(selection.id) } };
    if (selection.kind === 'link') {
      const l = model.links.find((x) => x.id === selection.id);
      return l ? { step, selected: { link: { from: name(l.source), to: name(l.target), polarity: l.polarity === 1 ? '+' : '-' } } } : { step };
    }
    if (selection.kind === 'loop') {
      const loop = engineFor(model).loops(model).find((x) => x.key === selection.id);
      return loop
        ? { step, selected: { loop: { code: loop.code, name: loop.label, variables: loop.factorIds.map(name) } } }
        : { step };
    }
    const note = model.notes?.find((n) => n.id === selection.id);
    return note ? { step, selected: { comment: note.text } } : { step };
  }

  if (step === 'forces') {
    const forces = model.forces ?? [];
    return {
      step,
      forces: forces.map((f) => ({ name: f.name, sector: f.category, kind: f.kind, impact: f.impact, ...(f.factorId ? { variable: name(f.factorId) } : {}) })),
    };
  }

  if (step === 'futures') {
    const m = model.scenarioMatrix;
    if (!m) return { step, matrix: 'not made yet' };
    return {
      step,
      axes: { x: name(m.x.factorId), y: name(m.y.factorId) },
      scenarios: QUADRANTS.map((q) => m.scenarios[q].name || q),
    };
  }

  if (step === 'stress') {
    const tunnel = engineFor(model).windtunnel(model);
    if (!tunnel) return { step, windTunnel: model.scenarioMatrix ? 'no performance indicators yet' : 'no scenario matrix yet' };
    const scenarios = model.scenarioMatrix?.scenarios;
    // Ratings on the standard scale: 2 is ++, 1 is +, 0 is neutral, -1 is -, -2 is --.
    return {
      step,
      windTunnel: model.scenarios.map((s) => ({
        strategy: s.name,
        verdict: tunnel.robustness[s.id],
        ratings: Object.fromEntries(tunnel.cells.filter((c) => c.strategyId === s.id).map((c) => [scenarios?.[c.quadrant].name || c.quadrant, c.rating])),
      })),
      indicators: tunnel.indicatorIds.map(name),
    };
  }

  if (step === 'present') {
    const slide = usePresentSlide.getState().slide;
    return slide ? { step, slide } : { step };
  }

  return { step };
}
