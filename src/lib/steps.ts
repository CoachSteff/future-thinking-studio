import { FolderOpen, Grid2X2, Network, Presentation, Radar, Settings, Wind, type LucideIcon } from 'lucide-react';
import type { MessageKey } from '../i18n';

export type StepId = 'projects' | 'forces' | 'map' | 'futures' | 'stress' | 'present' | 'settings';

export interface StepDef {
  id: StepId;
  /** Model steps work on the open model and sit together in the sidebar; the others are around it. */
  model: boolean;
  icon: LucideIcon;
}

export const STEPS: StepDef[] = [
  { id: 'projects', model: false, icon: FolderOpen },
  // Driving forces come before the map in the method: they frame what pushes on the question from outside.
  { id: 'forces', model: true, icon: Radar },
  { id: 'map', model: true, icon: Network },
  { id: 'futures', model: true, icon: Grid2X2 },
  { id: 'stress', model: true, icon: Wind },
  { id: 'present', model: true, icon: Presentation },
  { id: 'settings', model: false, icon: Settings },
];

export const stepLabel = (id: StepId) => `steps.${id}.label` as MessageKey;
export const stepHint = (id: StepId) => `steps.${id}.hint` as MessageKey;

export const isStepId = (v: string): v is StepId => STEPS.some((s) => s.id === v);
