import { dominanceSegments } from '../engine/dominance';
import { QUADRANTS, type Quadrant, type ScenarioModel } from '../engine/types';
import type { Formatter, MessageKey, Translate } from '../i18n';
import { shownSignposts } from '../components/Signposts';
import { chartFactors, type PresentationData, type Slide } from './presentationSlides';
import { unitKey } from './timeReading';

/**
 * The LinkedIn carousel's pages (B-133), planned from the Presentation's slides: a cover with the model's title and
 * one question, one idea per page, and a closing page with the takeaway and the studio's credit. Every page holds
 * at most `MAX_TITLE_WORDS` words of title and `MAX_BODY_WORDS` of everything else (chart legends and scenario names
 * included), so it can be set in large type and read on a phone. Kept apart from the drawing so it can be tested
 * without the PDF library.
 *
 * Condensing, so that no starter needs more than `MAX_PAGES` pages:
 * - the walkthrough's build-up keeps at most 3 steps (first, middle, last), and leaves out a step that already shows
 *   every variable, because the complete map follows;
 * - runs keep at most 3 strategies, in the model's order, and as many charted lines as their legend has words for;
 * - each future gets a page of its own only when the model gives it a narrative or a signpost;
 * - loops take the pages that are left, strongest first: longest dominant in the base run, then in detection order;
 * - the closing page leads with the wind tunnel's verdict, then the other findings in the Presentation's order;
 * - a text longer than its budget keeps its first whole sentences, or else its first words and an ellipsis; a
 *   later paragraph on the same page comes only as whole sentences.
 * Every word comes from the model or the interface catalogue.
 */

export const MAX_PAGES = 20;
export const MAX_TITLE_WORDS = 12;
export const MAX_BODY_WORDS = 30;
const MAX_BUILDS = 3;
const MAX_RUNS = 3;
/** Variables drawn per run chart, each with a legend line. */
export const MAX_SERIES = 3;

/** Steff's house style (slide-designer skill, "House style"): a flat dark page with her accent colours. */
export const HOUSE = {
  page: '#393939',
  card: '#474747',
  white: '#FFFFFF',
  muted: '#C9C5BD',
  orange: '#F37A21',
  sunflower: '#FFCC01',
  lime: '#AED002',
  blue: '#00BFFF',
} as const;
/** The accent a white headline's key word takes inside the carousel, in turn from page to page. */
export const ACCENTS = [HOUSE.orange, HOUSE.sunflower, HOUSE.lime, HOUSE.blue];
/** Line colours for a run's chart: the house accents. */
const SERIES = [HOUSE.orange, HOUSE.lime, HOUSE.blue];
export const chartLegendColor = (i: number) => SERIES[i % SERIES.length];

/**
 * The headline's key word, the one set in the second colour: its longest word (letters and digits counted), the first
 * of equals; none when the headline has a single word.
 */
export function accentWord(headline: string): number {
  const ws = headline.split(/\s+/).filter(Boolean);
  if (ws.length < 2) return -1;
  const len = (w: string) => (w.match(/[\p{L}\p{N}]/gu) ?? []).length;
  return ws.reduce((best, w, i) => (len(w) > len(ws[best]) ? i : best), 0);
}

/** WCAG contrast ratio of two #RRGGBB colours. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export type CarouselKind = 'cover' | 'forces' | 'build' | 'map' | 'loop' | 'run' | 'futures' | 'scenario' | 'tunnel' | 'closing';

export interface CarouselPage {
  kind: CarouselKind;
  /** The blue caps line above the headline; its words count in the body's. */
  kicker: string;
  title: string;
  /** Paragraphs, drawn one under the other. */
  body: string[];
  /** build, map, loop: the variables shown; with `crop`, the picture frames only them. */
  factorIds?: string[];
  crop?: boolean;
  loopKey?: string;
  /** run: which of `PresentationData.runs`; legend: its legend lines (counted in the body's words). */
  run?: number;
  legend?: string[];
  /** futures: the four names, counted in the body's words with their Q labels. */
  names?: string[];
  quadrant?: Quadrant;
}

/** Words as a reader counts them: runs of text holding a letter or a digit, so arrows and colons are not words. */
export const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
export const wordCount = (texts: string[]) => texts.reduce((n, s) => n + words(s).length, 0);

const sentences = (text: string) =>
  text
    .trim()
    .split(/(?<=[.!?…])\s+/)
    .filter(Boolean);

/**
 * Cuts `text` to at most `max` words: whole sentences while they fit, else (with `cut`) its first words and an
 * ellipsis, or (without) nothing.
 */
export function fit(text: string, max: number, cut = true): string {
  if (max <= 0) return '';
  if (words(text).length <= max) return text.trim();
  let out = '';
  for (const s of sentences(text)) {
    const next = out ? `${out} ${s}` : s;
    if (words(next).length > max) break;
    out = next;
  }
  if (out || !cut) return out;
  // The first sentence alone is too long: keep its first `max` words.
  const tokens = text.trim().split(/\s+/);
  const kept: string[] = [];
  let n = 0;
  for (const tok of tokens) {
    const isWord = /[\p{L}\p{N}]/u.test(tok);
    if (isWord && n === max) break;
    kept.push(tok);
    if (isWord) n++;
  }
  return `${kept.join(' ').replace(/[\s,;:.–-]+$/, '')}…`;
}

/** Paragraphs in order within `max` words: the first cut to fit, every later one only with whole sentences. */
function fill(paragraphs: string[], max: number): string[] {
  const out: string[] = [];
  let left = max;
  for (const p of paragraphs.map((s) => s.trim()).filter(Boolean)) {
    const cut = fit(p, left, out.length === 0);
    if (!cut) continue;
    out.push(cut);
    left -= words(cut).length;
  }
  return out;
}

/** Up to `n` items spread evenly: the first, the last, and those in between. */
const spread = <T>(items: T[], n: number) =>
  items.length <= n ? items : Array.from({ length: n }, (_, i) => items[Math.round((i * (items.length - 1)) / (n - 1))]);

export function carouselPages(model: ScenarioModel, slides: Slide[], data: PresentationData, t: Translate, fmt: Formatter): CarouselPage[] {
  if (slides.length === 0) return [];
  const name = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
  const title = (s: string) => fit(s, MAX_TITLE_WORDS);
  const of = (kind: Slide['kind']) => slides.filter((s) => s.kind === kind);
  const all = model.factors.length;
  const kicker = fit(model.meta.title, 6);
  /** An inner page's words, less its kicker's. */
  const B = MAX_BODY_WORDS - words(kicker).length;

  const cover: CarouselPage = {
    kind: 'cover',
    kicker: t('present.carousel.kicker'),
    title: title(model.meta.title),
    body: fill([model.meta.question?.trim() || t('present.carousel.question'), t('present.carousel.swipe')], MAX_BODY_WORDS - words(t('present.carousel.kicker')).length),
  };

  const before: CarouselPage[] = [];
  for (const s of of('forces')) before.push({ kind: 'forces', kicker: '', title: title(s.title), body: fill([s.note], B) });
  const builds = of('build').filter((s) => (s.factorIds?.length ?? all) < all && (s.factorIds?.length ?? 0) > 0);
  for (const s of spread(builds, MAX_BUILDS))
    before.push({ kind: 'build', kicker: '', title: title(s.title), body: fill([s.note], B), factorIds: s.factorIds, crop: true });
  for (const s of of('map')) before.push({ kind: 'map', kicker: '', title: title(s.title), body: fill([s.note], B), factorIds: s.factorIds });

  const after: CarouselPage[] = [];
  const unit = unitKey(model.meta.timeUnit);
  const charted = chartFactors(model).slice(0, MAX_SERIES);
  const num = (v: number) => fmt.number(v, { maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0 });
  for (const s of of('run').slice(0, MAX_RUNS)) {
    const run = data.runs[s.run ?? 0];
    if (!run) continue;
    const series = charted.flatMap((f) => {
      const v = run.result.values[f.id];
      const u = f.unit ? ` ${f.unit}` : '';
      return v?.length ? [t('present.run.change', { name: f.label, from: `${num(v[0])}${u}`, to: `${num(v.at(-1)!)}${u}` })] : [];
    });
    const strategy = model.scenarios.find((x) => x.id === run.strategyId);
    const axis = 2 + words(t('run.chart.timeAxis', { unit, name: model.meta.timeUnit.trim().toLowerCase() })).length;
    // The chart keeps as many of its lines as its legend has words for, the first always.
    const legend = series.filter((_, i) => i === 0 || wordCount(series.slice(0, i + 1)) + axis <= B);
    after.push({
      kind: 'run',
      kicker: '',
      title: title(s.title),
      body: fill([strategy?.description ?? ''], B - wordCount(legend) - axis),
      run: s.run ?? 0,
      legend,
    });
  }
  const m = model.scenarioMatrix;
  if (m) {
    const names = QUADRANTS.map((q, i) => fit(m.scenarios[q].name || `Q${i + 1}`, 6));
    // The matrix's axes are said only when they fit whole beside the four names and their Q labels.
    const room = B - wordCount(names) - QUADRANTS.length;
    for (const s of of('futures')) after.push({ kind: 'futures', kicker: '', title: title(s.title), body: words(s.note).length <= room ? [s.note] : [], names });
    QUADRANTS.forEach((q, i) => {
      const sc = m.scenarios[q];
      const first = shownSignposts(sc.signposts)[0]?.text.trim();
      const body = fill([first ? t('present.carousel.watch', { signpost: fit(first, 14) }) : '', sc.narrative ?? ''], B);
      // The signpost reads best after the story, so it goes last once both are cut to size.
      if (body.length > 1) body.push(body.shift()!);
      if (body.length > 0) after.push({ kind: 'scenario', kicker: '', title: title(names[i]), body, quadrant: q });
    });
  }
  const tunnel = data.tunnel;
  if (tunnel && of('tunnel').length > 0) {
    const verdicts = model.scenarios.map((s) => `${s.name}: ${t(`robust.${tunnel.robustness[s.id]}` as MessageKey).toLowerCase()}`);
    after.push({ kind: 'tunnel', kicker: '', title: title(t('present.tunnel')), body: fill(verdicts, B) });
  }
  // The takeaway leads with what holds up in every future, when the model has a wind tunnel.
  const conclusion = of('conclusion')[0];
  const lead = [t('present.conclusion.robust', { list: '\u0000' }).split('\u0000')[0], t('present.conclusion.noRobust')];
  const first = (p: string) => (lead.some((l) => p.startsWith(l)) ? 0 : 1);
  const closing: CarouselPage = {
    kind: 'closing',
    kicker: '',
    title: title(t('present.carousel.closing')),
    body: fill([...(conclusion?.points ?? [])].sort((a, b) => first(a) - first(b)), B),
  };

  // The loops take what is left, strongest first, and are shown in the order they were found.
  const base = data.runs[0]?.result;
  const time = new Map<string, number>();
  if (base) for (const seg of dominanceSegments(base)) for (const k of seg.keys) time.set(k, (time.get(k) ?? 0) + seg.to - seg.from);
  const loopSlides = of('loop');
  const room = Math.max(0, MAX_PAGES - 2 - before.length - after.length);
  const kept = new Set(
    [...loopSlides]
      .sort((a, b) => (time.get(b.loopKey!) ?? 0) - (time.get(a.loopKey!) ?? 0))
      .slice(0, room)
      .map((s) => s.loopKey),
  );
  const loops: CarouselPage[] = loopSlides
    .filter((s) => kept.has(s.loopKey))
    .flatMap((s) => {
      const loop = data.loops.find((l) => l.key === s.loopKey);
      if (!loop) return [];
      const chain = [...loop.factorIds, loop.factorIds[0]].map(name).join(' → ');
      const dominant = time.get(loop.key) ? '' : t('loops.dominance.never');
      return [
        {
          kind: 'loop' as const,
          kicker: '',
          title: title(s.title),
          body: fill(
            // The loop type's general explanation is left out: it repeats on every loop page and takes the diagram's room.
            [t('present.loop.chain', { type: t(`loops.type.${loop.type}` as MessageKey), chain }), dominant],
            B,
          ),
          factorIds: loop.factorIds,
          crop: true,
          loopKey: loop.key,
        },
      ];
    });
  if (loops.length < loopSlides.length) {
    const map = before.find((p) => p.kind === 'map');
    if (map) map.body = fill([...map.body, t('present.carousel.loops', { shown: loops.length, total: loopSlides.length })], B);
  }
  // Inside the carousel the kicker is the model's title.
  return [cover, ...[...before, ...loops, ...after, closing].map((p) => ({ ...p, kicker }))];
}
