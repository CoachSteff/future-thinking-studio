import { Grid2X2, Network, Play, Presentation, Repeat, Target, Wind, type LucideIcon } from 'lucide-react';
import type { MessageKey } from '../i18n';

export type StepId = 'frame' | 'map' | 'run' | 'loops' | 'futures' | 'stress' | 'present';

export interface StepDef {
  id: StepId;
  /** Position on the path; Present has none, it sits apart at the bottom. */
  n?: number;
  /** The build phase that brings this screen (see docs/00-review-and-plan.md). */
  phase: number;
  icon: LucideIcon;
}

export const STEPS: StepDef[] = [
  { id: 'frame', n: 1, phase: 1, icon: Target },
  { id: 'map', n: 2, phase: 2, icon: Network },
  { id: 'run', n: 3, phase: 2, icon: Play },
  { id: 'loops', n: 4, phase: 3, icon: Repeat },
  { id: 'futures', n: 5, phase: 4, icon: Grid2X2 },
  { id: 'stress', n: 6, phase: 4, icon: Wind },
  { id: 'present', phase: 5, icon: Presentation },
];

/** The phase that is built; screens of later phases show a "coming in phase N" note. */
export const CURRENT_PHASE = 5;

export const stepLabel = (id: StepId) => `steps.${id}.label` as MessageKey;
export const stepHint = (id: StepId) => `steps.${id}.hint` as MessageKey;

export const isStepId = (v: string): v is StepId => STEPS.some((s) => s.id === v);
