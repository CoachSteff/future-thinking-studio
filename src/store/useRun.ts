import { create } from 'zustand';
import type { Shape } from '../engine/shape';
import type { LiveNudge } from '../engine/types';

export interface Prediction {
  factorId: string;
  shape: Shape;
}

interface RunState {
  time: number;
  playing: boolean;
  speed: 1 | 2;
  nudges: LiveNudge[];
  prediction: Prediction | null;
  /** The participant chose to play without predicting. */
  skipped: boolean;
  setTime: (time: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: 1 | 2) => void;
  nudge: (factorId: string, delta: number) => void;
  predict: (prediction: Prediction) => void;
  skip: () => void;
  /** Back to the start: time 0, no nudges, and a fresh prediction. */
  reset: () => void;
}

/** Playback state of the Run step. Not saved: a refresh starts the run over, the model itself is kept. */
export const useRun = create<RunState>()((set, get) => ({
  time: 0,
  playing: false,
  speed: 1,
  nudges: [],
  prediction: null,
  skipped: false,
  setTime: (time) => set({ time }),
  setPlaying: (playing) => set({ playing }),
  setSpeed: (speed) => set({ speed }),
  nudge: (factorId, delta) => set({ nudges: [...get().nudges, { time: get().time, factorId, delta }] }),
  predict: (prediction) => set({ prediction, skipped: false, playing: true }),
  skip: () => set({ skipped: true, playing: true }),
  reset: () => set({ time: 0, playing: false, nudges: [], prediction: null, skipped: false }),
}));
