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
  /** The simulation panel under the canvas is open. */
  open: boolean;
  /** The optional prediction card is showing. */
  predicting: boolean;
  setTime: (time: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: 1 | 2) => void;
  nudge: (factorId: string, delta: number) => void;
  /**
   * The disturbance test: the run starts over with one step (`delta` at `at`) as its only nudge and plays. Like any
   * nudge it lives only in the run, so the model, its share code and the undo history stay as they were.
   */
  disturb: (factorId: string, delta: number, at: number) => void;
  /**
   * A push from the flat-run notice (B-092): one nudge now (from the start if the run has ended) and play. Like any
   * nudge it lives only in the run.
   */
  push: (factorId: string, delta: number, horizon: number) => void;
  predict: (prediction: Prediction) => void;
  setOpen: (open: boolean) => void;
  setPredicting: (predicting: boolean) => void;
  /** Back to the start: time 0, no nudges, and a fresh prediction. The panel stays as it is. */
  reset: () => void;
}

/** Playback state of the simulation under the canvas. Not saved: a refresh starts the run over, the model itself is kept. */
export const useRun = create<RunState>()((set, get) => ({
  time: 0,
  playing: false,
  speed: 1,
  nudges: [],
  prediction: null,
  open: false,
  predicting: false,
  setTime: (time) => set({ time }),
  setPlaying: (playing) => set({ playing }),
  setSpeed: (speed) => set({ speed }),
  nudge: (factorId, delta) => set({ nudges: [...get().nudges, { time: get().time, factorId, delta }] }),
  disturb: (factorId, delta, at) =>
    set({ nudges: [{ time: Math.max(0, at), factorId, delta }], time: 0, playing: true, open: true, predicting: false }),
  push: (factorId, delta, horizon) => {
    if (get().time >= horizon - 1e-6) set({ time: 0 });
    get().nudge(factorId, delta);
    set({ open: true, playing: true, predicting: false });
  },
  predict: (prediction) => set({ prediction, predicting: false, playing: true }),
  setOpen: (open) => set({ open }),
  setPredicting: (predicting) => set({ predicting }),
  reset: () => set({ time: 0, playing: false, nudges: [], prediction: null, predicting: false }),
}));
