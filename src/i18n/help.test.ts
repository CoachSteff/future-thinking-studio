import { describe, expect, it } from 'vitest';
import inspector from '../components/Inspector.tsx?raw';
import modelPanel from '../components/ModelPanel.tsx?raw';
import forcesSection from '../components/ForcesSection.tsx?raw';
import scenarios from '../steps/ScenariosStep.tsx?raw';
import tunnel from '../steps/WindTunnelStep.tsx?raw';
import type { ScenarioModel } from '../engine/types';
import { HELP_STEPS, selectionTopic } from '../lib/help';
import { STEPS } from '../lib/steps';
import { en, fr, nl } from './messages';

const sources = `${inspector}\n${modelPanel}\n${forcesSection}\n${scenarios}\n${tunnel}`;
const catalogues = Object.entries({ nl, en, fr }) as [string, Record<string, string>][];
const explained = (topic: string) => {
  for (const [lang, cat] of catalogues) {
    expect(cat[`help.${topic}`], `${lang} help.${topic}`).toBeTruthy();
    expect(cat[`help.${topic}.title`], `${lang} help.${topic}.title`).toBeTruthy();
  }
};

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
    for (const topic of topics) explained(topic);
  });

  it('offers the name test for a selected variable in every language', () => {
    expect(inspector).toContain("t('help.factor.test')");
    for (const [lang, cat] of catalogues) {
      for (const key of ['help.factor.name', 'help.factor.test']) {
        expect(cat[key], `${lang} ${key}`).toBeTruthy();
        expect(cat[key], `${lang} ${key} has no em dash`).not.toMatch(/—/);
      }
    }
  });

  it('explains every step except Settings when nothing in it is selected', () => {
    expect([...HELP_STEPS].sort()).toEqual(STEPS.map((s) => s.id).filter((id) => id !== 'settings').sort());
    for (const step of HELP_STEPS) explained(`step.${step}`);
  });

  it('explains whatever can be selected on the canvas', () => {
    const factor = (id: string, extra: object) => ({ id, label: id, role: 'dynamic', tint: 'none', initial: 50, inertia: 2, position: { x: 0, y: 0 }, ...extra });
    const link = (id: string, source: string, target: string, polarity: 1 | -1) => ({ id, source, target, polarity, strength: 'medium', delay: 'none', curvature: 0.2 });
    const model = {
      factors: [factor('stock', { kind: 'stock' }), factor('flow', {}), factor('aux', {}), factor('lever', { role: 'lever' }), factor('ext', { role: 'external' })],
      links: [link('in', 'flow', 'stock', 1), link('out', 'stock', 'aux', -1)],
      notes: [{ id: 'n', text: '', position: { x: 0, y: 0 }, width: 200 }],
    } as unknown as ScenarioModel;
    const loops = [{ key: 'r', type: 'R' }, { key: 'b', type: 'B' }] as never[];
    const expected = {
      stock: 'kind.stock', flow: 'kind.flow', aux: 'role.dynamic', lever: 'role.lever', ext: 'role.external',
    };
    for (const [id, topic] of Object.entries(expected)) expect(selectionTopic(model, { kind: 'factor', id }, loops)).toBe(topic);
    expect(selectionTopic(model, { kind: 'link', id: 'in' }, loops)).toBe('link.same');
    expect(selectionTopic(model, { kind: 'link', id: 'out' }, loops)).toBe('link.opposite');
    const limited = { ...model, links: [{ ...model.links[0], limit: true }] } as ScenarioModel;
    expect(selectionTopic(limited, { kind: 'link', id: 'in' }, loops)).toBe('link.limit');
    for (const topic of ['link.limit', 'link.push', 'link.effect']) explained(topic);
    expect(selectionTopic(model, { kind: 'loop', id: 'r' }, loops)).toBe('loop.R');
    expect(selectionTopic(model, { kind: 'loop', id: 'b' }, loops)).toBe('loop.B');
    expect(selectionTopic(model, { kind: 'note', id: 'n' }, loops)).toBe('item.note');
    expect(selectionTopic(model, null, loops)).toBeNull();
    for (const topic of [...Object.values(expected), 'link.same', 'link.opposite', 'loop.R', 'loop.B', 'item.note']) explained(topic);
  });

  it('teaches the rules of a good scenario set in at most six short lines', () => {
    for (const [lang, cat] of catalogues) {
      const lines = ['step.futures', 'scenario.quadrant'].flatMap((topic) => cat[`help.${topic}`].split('\n'));
      expect(lines.length, lang).toBeLessThanOrEqual(6);
      for (const line of lines) expect(line.length, `${lang}: ${line}`).toBeLessThanOrEqual(140);
    }
  });
});
