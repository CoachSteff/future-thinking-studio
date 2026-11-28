import { describe, expect, it } from 'vitest';
import inspector from '../components/Inspector.tsx?raw';
import modelPanel from '../components/ModelPanel.tsx?raw';
import { en, fr, nl } from './messages';

const sources = `${inspector}\n${modelPanel}`;

describe('Side panel help', () => {
  it('has a title and an explanation in every language for every topic the panel names', () => {
    const fixed = [...sources.matchAll(/data-help="([\w.]+)"|help(?:=|: )["']([\w.]+)["']/g)].map((m) => m[1] ?? m[2]);
    const topics = new Set([
      ...fixed,
      ...['title', 'question', 'boundary', 'description'].map((k) => `frame.${k}`),
      'loop.R',
      'loop.B',
    ]);
    expect(topics.size).toBeGreaterThan(25);
    for (const topic of topics)
      for (const [lang, cat] of Object.entries({ nl, en, fr }) as [string, Record<string, string>][]) {
        expect(cat[`help.${topic}`], `${lang} help.${topic}`).toBeTruthy();
        expect(cat[`help.${topic}.title`], `${lang} help.${topic}.title`).toBeTruthy();
      }
  });
});
