import { describe, expect, it } from 'vitest';
import { en, fr, nl } from '../i18n/messages';
import { IDLE, tick, toggle } from './presentPlay';

describe('presentPlay', () => {
  it('lights a loop arrow by arrow and goes round until paused', () => {
    let p = toggle(IDLE, 'loop', 3, false);
    expect(p).toEqual({ mode: 'playing', frame: 0 });
    const seen = [p.frame];
    for (let i = 0; i < 5; i++) seen.push((p = tick(p, 'loop', 3)).frame);
    expect(seen).toEqual([0, 1, 2, 0, 1, 2]);
    expect(p.mode).toBe('playing');
    expect(toggle(p, 'loop', 3, false)).toEqual({ mode: 'paused', frame: 2 });
  });

  it('draws a run from 0 to the horizon, then replays from 0', () => {
    let p = toggle(IDLE, 'run', 37, false);
    let last = -1;
    while (p.mode === 'playing') {
      expect(p.frame).toBeGreaterThan(last);
      last = p.frame;
      p = tick(p, 'run', 37);
    }
    expect(p).toEqual({ mode: 'done', frame: 36 });
    expect(toggle(p, 'run', 37, false)).toEqual({ mode: 'playing', frame: 0 });
  });

  it('resumes a paused run where it stopped', () => {
    const paused = toggle(tick(toggle(IDLE, 'run', 37, false), 'run', 37), 'run', 37, false);
    expect(paused.mode).toBe('paused');
    expect(toggle(paused, 'run', 37, false)).toEqual({ mode: 'playing', frame: paused.frame });
  });

  it('shows the final static state at once with reduced motion', () => {
    expect(toggle(IDLE, 'run', 37, true)).toEqual({ mode: 'done', frame: 36 });
    expect(toggle(IDLE, 'loop', 3, true)).toEqual({ mode: 'done', frame: 0 });
  });

  it('names Play, Pause and Replay in every language', () => {
    for (const key of ['present.play', 'present.pause', 'present.replay'] as const)
      for (const lang of [nl, en, fr]) expect(lang[key]?.trim()).toBeTruthy();
  });
});
