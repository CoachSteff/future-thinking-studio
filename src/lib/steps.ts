import { Grid2X2, Network, Presentation, Target, Wind, type LucideIcon } from 'lucide-react';
import type { MessageKey } from '../i18n';

export type StepId = 'frame' | 'map' | 'futures' | 'stress' | 'present';

export interface StepDef {
  id: StepId;
  /** Position on the path; Present has none, it sits apart at the bottom. */
  n?: number;
  icon: LucideIcon;
}

export const STEPS: StepDef[] = [
  { id: 'frame', n: 1, icon: Target },
  { id: 'map', n: 2, icon: Network },
  { id: 'futures', n: 3, icon: Grid2X2 },
  { id: 'stress', n: 4, icon: Wind },
  { id: 'present', icon: Presentation },
];

export const stepLabel = (id: StepId) => `steps.${id}.label` as MessageKey;
export const stepHint = (id: StepId) => `steps.${id}.hint` as MessageKey;

export const isStepId = (v: string): v is StepId => STEPS.some((s) => s.id === v);
