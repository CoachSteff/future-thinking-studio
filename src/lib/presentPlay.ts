import type { PresentationData, Slide } from './presentationSlides';

/**
 * Playing a Presentation slide (B-130): a loop slide lights its arrows one at a time in loop order, a run slide
 * draws its run from time 0 to the horizon. This is view state only; it never touches the model or the run.
 */
export type PlayMode = 'idle' | 'playing' | 'paused' | 'done';
export interface Playback {
  mode: PlayMode;
  frame: number;
}
export const IDLE: Playback = { mode: 'idle', frame: 0 };

/** How long one lit arrow stays lit, and how long a whole run takes to draw. */
export const LOOP_STEP_MS = 900;
export const RUN_MS = 6000;
export const RUN_TICK_MS = 50;

/** The frames a slide plays through (loop: its arrows; run: its time steps), or 0 when it cannot play. */
export function playFrames(slide: Slide | undefined, data: PresentationData): number {
  if (slide?.kind === 'loop') return data.loops.find((l) => l.key === slide.loopKey)?.linkIds.length ?? 0;
  if (slide?.kind === 'run') return data.runs[slide.run ?? 0]?.result.times.length ?? 0;
  return 0;
}

/** Pressing Play (or Space). Reduced motion jumps straight to the final, static state. */
export function toggle(p: Playback, kind: Slide['kind'], frames: number, reduced: boolean): Playback {
  if (p.mode === 'playing') return { ...p, mode: 'paused' };
  if (reduced) return { mode: 'done', frame: kind === 'run' ? frames - 1 : 0 };
  if (p.mode === 'paused') return { ...p, mode: 'playing' };
  return { mode: 'playing', frame: 0 };
}

/** One timer tick while playing: a loop goes round until paused, a run stops at the horizon. */
export function tick(p: Playback, kind: Slide['kind'], frames: number): Playback {
  if (kind === 'loop') return { ...p, frame: (p.frame + 1) % frames };
  const step = Math.max(1, Math.round(((frames - 1) * RUN_TICK_MS) / RUN_MS));
  const frame = Math.min(frames - 1, p.frame + step);
  return { mode: frame >= frames - 1 ? 'done' : 'playing', frame };
}
