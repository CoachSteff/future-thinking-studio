import { QUADRANTS, type ScenarioModel } from '../engine/types';
import type { Formatter, MessageKey, Translate } from '../i18n';
import { shownSignposts, signpostWatch } from '../components/Signposts';
import { chartFactors, loopTitle, type PresentationData, type Slide } from './presentationSlides';

/**
 * A video script of the Presentation (B-134): one scene per slide, each with what the viewer sees, what the
 * narrator says and how long that takes. Every name comes from the model and every sentence from the slides or
 * the interface catalogue, so the script tells the same story as the slideshow and the PDF, and invents nothing.
 */

/** A calm explainer-video pace. */
export const WORDS_PER_MINUTE = 140;
/** No scene shorter than this, so the viewer can take in the screen even when little is said. */
export const MIN_SCENE_SECONDS = 6;

export interface ScriptContext {
  data: PresentationData;
  t: Translate;
  fmt: Formatter;
}

export interface Scene {
  title: string;
  onScreen: string;
  narration: string;
  seconds: number;
}

/** The words a narrator speaks: tokens with a letter or a digit, so arrows and punctuation do not count. */
export const wordCount = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export const sceneSeconds = (narration: string) => Math.max(MIN_SCENE_SECONDS, Math.ceil((wordCount(narration) * 60) / WORDS_PER_MINUTE));

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** One line of text, ending like a sentence. */
const sentence = (s: string) => {
  const line = s.replace(/\s+/g, ' ').trim();
  return !line || /[.!?…]$/.test(line) ? line : `${line}.`;
};
const join = (parts: string[]) => parts.map(sentence).filter(Boolean).join(' ');

export function scriptScenes(slides: Slide[], model: ScenarioModel, { data, t, fmt }: ScriptContext): Scene[] {
  const name = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
  const list = (items: string[]) => items.join(', ');
  const m = model.scenarioMatrix;
  const scenarioName = (i: number) => (m ? m.scenarios[QUADRANTS[i]].name || `Q${i + 1}` : '');

  // What a loop type and a delay mean is said once, at the first loop that needs it; a viewer remembers.
  const explained = new Set<string>();
  const once = (text: string, note: string) => {
    if (!note.includes(text)) return note;
    if (!explained.has(text)) return explained.add(text), note;
    return note.replace(text, '');
  };

  return slides.map((slide) => {
    let onScreen = '';
    let narration: string[] = [slide.note];
    const ids = slide.factorIds ?? [];
    switch (slide.kind) {
      case 'forces': {
        const forces = (model.forces ?? []).filter((f) => f.name.trim());
        onScreen = t('script.screen.forces', { n: forces.length });
        if (forces.length > 0) narration.push(t('script.forces.list', { list: list(forces.map((f) => f.name.trim())) }));
        break;
      }
      case 'build':
        onScreen = t('script.screen.build', { n: ids.length, list: list(ids.map(name)) });
        if (!slide.note.trim()) narration = [slide.title];
        break;
      case 'map':
        onScreen = t('script.screen.map', { n: ids.length });
        break;
      case 'loop': {
        const loop = data.loops.find((l) => l.key === slide.loopKey);
        if (!loop) break;
        const names = loop.factorIds.map(name);
        onScreen = t('script.screen.loop', { loop: loopTitle(loop, t), list: list(names) });
        // The slide's note opens with the chain drawn with arrows; a narrator says it in words instead.
        const type = t(`loops.type.${loop.type}` as MessageKey);
        const arrows = t('present.loop.chain', { type, chain: [...names, names[0]].join(' → ') });
        let rest = slide.note.startsWith(arrows) ? slide.note.slice(arrows.length) : slide.note;
        rest = once(t(`loops.type.${loop.type}.explain` as MessageKey), rest);
        if (loop.hasDelay) rest = once(t('loops.delay.explain'), rest);
        narration = [t('script.loop.chain', { type, chain: list(names), first: names[0] }), rest];
        break;
      }
      case 'run': {
        const run = data.runs[slide.run ?? 0];
        onScreen = t('script.screen.run', { list: list(chartFactors(model).map((f) => f.label)), strategy: run?.name || 'none' });
        if (!slide.note.trim()) narration = [slide.title];
        break;
      }
      case 'futures':
        if (!m) break;
        onScreen = t('script.screen.futures', { x: name(m.x.factorId), y: name(m.y.factorId), list: list(QUADRANTS.map((_, i) => scenarioName(i))) });
        QUADRANTS.forEach((q, i) => {
          const story = m.scenarios[q].narrative.trim();
          narration.push(story ? t('script.futures.story', { name: scenarioName(i), story: sentence(story) }) : '');
        });
        break;
      case 'signposts': {
        if (!m) break;
        const quadrants = slide.quadrants ?? [];
        onScreen = t('script.screen.signposts', { list: list(quadrants.map((q) => scenarioName(QUADRANTS.indexOf(q)))) });
        for (const q of quadrants) {
          const signs = shownSignposts(m.scenarios[q].signposts).map((s) =>
            [s.text.replace(/[.!?]+\s*$/, '').trim(), signpostWatch(s, model.factors, t, fmt)].filter(Boolean).join(': '),
          );
          narration.push(t('script.signposts.watch', { name: scenarioName(QUADRANTS.indexOf(q)), list: signs.join('; ') }));
        }
        break;
      }
      case 'tunnel':
        onScreen = t('script.screen.tunnel', { list: list(model.scenarios.map((s) => s.name)) });
        break;
      case 'conclusion':
        onScreen = t('script.screen.conclusion', { n: slide.points?.length ?? 0 });
        narration = [slide.note, ...(slide.points ?? [])];
        break;
    }
    const text = join(narration) || sentence(slide.title);
    return { title: slide.title, onScreen: onScreen || sentence(slide.title), narration: text, seconds: sceneSeconds(text) };
  });
}

/** The script as Markdown: title, running time, one `##` scene per slide, and the studio's credit at the end. */
export function videoScript(slides: Slide[], model: ScenarioModel, ctx: ScriptContext): string {
  const { t } = ctx;
  const scenes = scriptScenes(slides, model, ctx);
  const total = scenes.reduce((sum, s) => sum + s.seconds, 0);
  const out = [
    `# ${t('script.title', { title: model.meta.title })}`,
    '',
    `**${t('script.total')}** ${clock(total)} (${t('script.scenes', { n: scenes.length })})`,
    '',
    t('script.pace', { wpm: WORDS_PER_MINUTE, min: MIN_SCENE_SECONDS }),
    '',
  ];
  scenes.forEach((s, i) => {
    out.push(
      `## ${t('script.scene', { n: i + 1, title: s.title })}`,
      '',
      `**${t('script.onScreen')}** ${s.onScreen}`,
      '',
      `**${t('script.narration')}** ${s.narration}`,
      '',
      `**${t('script.duration')}** ${clock(s.seconds)}`,
      '',
    );
  });
  out.push('---', '', t('present.credit'), '');
  return out.join('\n');
}
