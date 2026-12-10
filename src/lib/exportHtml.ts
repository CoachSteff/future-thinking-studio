import { FORCE_KINDS, QUADRANTS, type ScenarioModel, STEEP } from '../engine/types';
import type { Formatter, Locale, MessageKey, Translate } from '../i18n';
import { shownSignposts, signpostWatch } from '../components/Signposts';
import { ratingSymbol } from '../components/Sparkline';
import { COPYRIGHT, fileName, modelToSvg, save, SOFTWARE } from './exportImage';
import { RADAR_R, radarMarks, sectorAngle } from './forces';
import { DEFAULT_EXPORT_STYLE, type PolarityNotation } from './preferences';
import { chartFactors, chartShares, type PresentationData, type Slide } from './presentationSlides';
import { LOOP_STEP_MS, RUN_MS, RUN_TICK_MS } from './presentPlay';
import { timeAxisLabel, timeReading } from './timeReading';

/**
 * The presentation as one HTML file that plays offline in any browser (B-135): the same slides as
 * `presentationSlides`, drawn as static markup and inline SVG, with one small player script for paging (keys,
 * buttons, swipe) and for Play (a loop's arrows lit in turn, a run growing to the horizon, as B-130). It loads
 * nothing: no fonts, no images, no scripts or styles from elsewhere. Its only link is the studio credit.
 */

export interface HtmlContext {
  data: PresentationData;
  t: Translate;
  fmt: Formatter;
  locale: Locale;
  notation?: PolarityNotation;
}

/** The one address in the file: the credit's link, which loads nothing. */
export const STUDIO_URL = 'https://futurethinkingstudio.coachsteff.live';

const DIAGRAM: Slide['kind'][] = ['build', 'map', 'loop'];
const SERIES = ['#F37A21', '#7E00FF', '#1E88A8', '#2E7D4F', '#B3261E', '#8A6D00', '#C2185B', '#455A64'];
/** At most this many points per line of a run's chart; a longer run is thinned evenly. */
const MAX_POINTS = 300;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (v: number) => Math.round(v * 10) / 10;
/** JSON that is safe inside a script element. */
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

/** The diagram scales to its box: the fixed size goes, the viewBox stays; the RDF metadata is left out. */
const fluid = (svg: string) =>
  svg
    .replace(/^<svg ([^>]*?)width="\d+" height="\d+"/, '<svg $1preserveAspectRatio="xMidYMid meet" class="fig"')
    .replace(/<metadata>[\s\S]*?<\/metadata>\n?/, '');

function radar(model: ScenarioModel, t: Translate): string {
  const R = RADAR_R;
  const out: string[] = [`<svg class="fig" viewBox="${-R - 90} ${-R - 22} ${2 * R + 180} ${2 * R + 44}" role="img" aria-label="${esc(t('present.forces'))}">`];
  for (const k of [1, 0.64, 0.28]) out.push(`<circle r="${r1(R * k)}" fill="none" stroke="#CFC6B8" stroke-width="0.6"/>`);
  STEEP.forEach((c, i) => {
    const a = sectorAngle(i);
    out.push(`<line x2="${r1(Math.cos(a) * R)}" y2="${r1(Math.sin(a) * R)}" stroke="#CFC6B8" stroke-width="0.6"/>`);
    const mid = (sectorAngle(i) + sectorAngle(i + 1)) / 2;
    const cos = Math.cos(mid);
    const sin = Math.sin(mid);
    const anchor = cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle';
    out.push(
      `<text x="${r1(cos * (R + 6))}" y="${r1(sin * (R + 6) + (sin > 0.9 ? 8 : 3))}" text-anchor="${anchor}" font-size="8" font-weight="700" fill="#524C42">${esc(t(`forces.category.${c}` as MessageKey))}</text>`,
    );
  });
  for (const { force, x, y } of radarMarks(model.forces ?? [])) {
    out.push(
      force.kind === 'predetermined'
        ? `<circle cx="${x}" cy="${y}" r="3" fill="#524C42"/>`
        : `<rect x="${x - 2.6}" y="${y - 2.6}" width="5.2" height="5.2" fill="#524C42" transform="rotate(45 ${x} ${y})"/>`,
      `<text x="${r1(x + 5)}" y="${r1(y + 2.4)}" font-size="6.5" fill="#1B1A17">${esc(force.name.trim() || t('forces.unnamed'))}</text>`,
    );
  }
  out.push('</svg>');
  const legend = [
    ...FORCE_KINDS.map((k) => `<span><i class="mark ${k}"></i>${esc(t(`forces.kind.${k}`))}</span>`),
    `<span>${esc(t('forces.legend.centre'))}</span>`,
  ];
  return `${out.join('')}<p class="legend">${legend.join('')}</p>`;
}

/** A run's chart, and what the player needs to grow it: per frame each line's points and the time reading. */
function chart(model: ScenarioModel, slide: Slide, ctx: HtmlContext): { html: string; play?: { lines: string[][]; readings: string[] } } {
  const run = ctx.data.runs[slide.run ?? 0];
  if (!run) return { html: '' };
  const { times } = run.result;
  const every = Math.max(1, Math.ceil(times.length / MAX_POINTS));
  const keep = times.map((_, j) => j).filter((j) => j % every === 0 || j === times.length - 1);
  const horizon = model.meta.horizon || times.at(-1) || 1;
  const W = 1000;
  const H = 520;
  const L = 20;
  const PW = 760;
  const PH = H - 60;
  const out: string[] = [`<svg class="fig" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(slide.title)}">`];
  out.push(`<path d="M ${L} 10 V ${PH + 10} H ${L + PW}" fill="none" stroke="#CFC6B8" stroke-width="1.5"/>`);
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    const x = L + u * PW;
    out.push(
      `<line x1="${x}" x2="${x}" y1="${PH + 10}" y2="${PH + 16}" stroke="#CFC6B8" stroke-width="1.5"/>`,
      `<text x="${x}" y="${PH + 34}" text-anchor="middle" font-size="18" fill="#8A8378">${esc(ctx.fmt.number(Math.round(u * horizon)))}</text>`,
    );
  }
  out.push(`<text x="${L + PW}" y="${PH + 56}" text-anchor="end" font-size="16" fill="#8A8378">${esc(timeAxisLabel(ctx.t, model.meta))}</text>`);
  const lines: string[][] = [];
  const tips: { y: number; label: string; color: string }[] = [];
  chartFactors(model).forEach((f, i) => {
    const values = run.result.values[f.id];
    if (!values?.length) return;
    const shares = chartShares(values, f);
    const color = SERIES[i % SERIES.length];
    const pts = keep.map((j) => `${r1(L + (times[j] / horizon) * PW)},${r1(10 + (1 - shares[j]) * PH)}`);
    lines.push(pts);
    out.push(`<polyline data-series="${lines.length - 1}" points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`);
    const end = values.at(-1)!;
    tips.push({
      y: 10 + (1 - shares.at(-1)!) * PH,
      label: `${f.label} ${ctx.fmt.number(end, { maximumFractionDigits: Math.abs(end) < 10 ? 1 : 0 })}${f.unit ? ` ${f.unit}` : ''}`,
      color,
    });
  });
  tips.sort((a, b) => a.y - b.y);
  for (let i = 1; i < tips.length; i++) tips[i].y = Math.max(tips[i].y, tips[i - 1].y + 24);
  out.push('<g class="tips">');
  for (const tip of tips)
    out.push(`<text x="${L + PW + 14}" y="${r1(Math.min(tip.y + 6, PH + 14))}" font-size="18" font-weight="700" fill="${tip.color}">${esc(tip.label)}</text>`);
  out.push('</g></svg>');
  const readings = keep.map((j) => timeReading(ctx.t, model.meta, times[j]));
  return { html: `<p class="reading" data-time-reading>${esc(readings.at(-1)!)}</p>${out.join('')}`, play: { lines, readings } };
}

function body(model: ScenarioModel, slide: Slide, ctx: HtmlContext): { html: string; play?: unknown } {
  const { t } = ctx;
  const m = model.scenarioMatrix;
  const name = (id: string) => model.factors.find((f) => f.id === id)?.label ?? id;
  const qName = (q: (typeof QUADRANTS)[number]) => m?.scenarios[q].name || `Q${QUADRANTS.indexOf(q) + 1}`;

  if (DIAGRAM.includes(slide.kind)) {
    const visible = new Set(slide.factorIds ?? model.factors.map((f) => f.id));
    const hidden = new Set(model.factors.filter((f) => !visible.has(f.id)).map((f) => f.id));
    const style = { ...DEFAULT_EXPORT_STYLE, theme: 'light' as const, shadows: false, copyright: false };
    const { svg } = modelToSvg(model, ctx.notation ?? 'sd', style, undefined, { hidden, title: false, loop: slide.loopKey });
    const loop = slide.loopKey ? ctx.data.loops.find((l) => l.key === slide.loopKey) : undefined;
    return { html: fluid(svg), play: loop && loop.linkIds.length > 0 ? { links: loop.linkIds } : undefined };
  }
  if (slide.kind === 'forces') return { html: radar(model, t) };
  if (slide.kind === 'run') return chart(model, slide, ctx);
  if (slide.kind === 'futures' && m) {
    const cards = QUADRANTS.map(
      (q, i) => `<section class="card"><h3><span class="q">Q${i + 1}</span>${esc(qName(q))}</h3><p>${esc(m.scenarios[q].narrative)}</p></section>`,
    );
    return {
      html: `<div class="grid">${cards.join('')}</div><p class="axes">${esc(`${name(m.x.factorId)}: ${m.x.lowLabel} → ${m.x.highLabel} · ${name(m.y.factorId)}: ${m.y.lowLabel} → ${m.y.highLabel}`)}</p>`,
    };
  }
  if (slide.kind === 'signposts' && m) {
    const cards = (slide.quadrants ?? []).map((q) => {
      const items = shownSignposts(m.scenarios[q].signposts).map((s) => {
        const watch = signpostWatch(s, model.factors, t, ctx.fmt);
        return `<li>${esc(s.text.trim())}${watch ? `<small>${esc(watch)}</small>` : ''}</li>`;
      });
      return `<section class="card"><h3>${esc(qName(q))}</h3><ul>${items.join('')}</ul></section>`;
    });
    return { html: `<div class="grid">${cards.join('')}</div>` };
  }
  if (slide.kind === 'tunnel' && m && ctx.data.tunnel) {
    const tunnel = ctx.data.tunnel;
    const head = model.scenarios.map((s) => `<th>${esc(s.name)}</th>`).join('');
    const rows = QUADRANTS.map((q) => {
      const cells = model.scenarios.map((s) => {
        const cell = tunnel.cells.find((c) => c.quadrant === q && c.strategyId === s.id);
        if (!cell) return '<td></td>';
        const tone = cell.rating > 0 ? 'good' : cell.rating < 0 ? 'bad' : 'flat';
        return `<td><b class="${tone}">${esc(ratingSymbol(cell.rating))}</b> ${esc(t(`rating.${cell.rating}` as MessageKey))}</td>`;
      });
      return `<tr><th scope="row">${esc(qName(q))}</th>${cells.join('')}</tr>`;
    });
    const robust = model.scenarios.map((s) => `<td><b>${esc(t(`robust.${tunnel.robustness[s.id]}` as MessageKey))}</b></td>`).join('');
    return {
      html: `<div class="table"><table><thead><tr><th>${esc(t('tunnel.table.scenario'))}</th>${head}</tr></thead><tbody>${rows.join('')}<tr class="sum"><th scope="row">${esc(t('tunnel.table.robustness'))}</th>${robust}</tr></tbody></table></div>`,
    };
  }
  if (slide.kind === 'conclusion') return { html: `<ul class="points">${(slide.points ?? []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` };
  return { html: '' };
}

const CSS = `
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#FBF9F6;color:#1B1A17;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%}
body{overflow:hidden;touch-action:pan-y pinch-zoom}
.deck{position:fixed;inset:0;display:flex;flex-direction:column}
.top{display:flex;justify-content:space-between;gap:1rem;padding:.6rem 1.25rem 0;font-size:clamp(.75rem,1.1vw,1rem);color:#8A8378}
.top span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.slides{position:relative;flex:1;min-height:0}
.slide{position:absolute;inset:0;display:flex;flex-direction:column;padding:.5rem clamp(1rem,3vw,3rem) 0}
.slide[hidden]{display:none}
.body{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;overflow:auto}
.fig{display:block;width:100%;height:100%;min-height:0;flex:1}
.text{flex:none;border-top:1px solid #CFC6B8;padding:.75rem 0 .5rem;max-height:40%;overflow:auto}
h2{margin:0;font-family:Georgia,"Times New Roman",serif;font-weight:600;letter-spacing:-.01em;font-size:clamp(1.35rem,3.2vw,3rem);line-height:1.15}
.note{margin:.35rem 0 0;color:#524C42;font-size:clamp(1rem,1.7vw,1.6rem);line-height:1.4}
[data-link].lit path{stroke-width:8;filter:drop-shadow(0 0 6px rgba(243,122,33,.6))}
.reading{margin:0;align-self:flex-end;color:#524C42;font-size:clamp(.9rem,1.5vw,1.4rem);font-variant-numeric:tabular-nums}
.playing .tips{opacity:0}
.legend{display:flex;flex-wrap:wrap;justify-content:center;gap:.4rem 1.4rem;margin:.4rem 0 0;color:#8A8378;font-size:clamp(.8rem,1.2vw,1.1rem)}
.mark{display:inline-block;width:.6em;height:.6em;margin-right:.4em;background:#524C42;vertical-align:middle}
.mark.predetermined{border-radius:50%}.mark.uncertainty{transform:rotate(45deg) scale(.85)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr));gap:clamp(.6rem,1.4vw,1.2rem);align-content:center}
.card{background:#fff;border:1px solid #CFC6B8;border-radius:14px;padding:clamp(.75rem,1.4vw,1.25rem)}
.card h3{margin:0 0 .35rem;font-family:Georgia,"Times New Roman",serif;font-size:clamp(1.1rem,2vw,1.8rem)}
.card p,.card li{margin:0;color:#524C42;font-size:clamp(.95rem,1.4vw,1.35rem);line-height:1.4}
.card ul{margin:0;padding-left:1.2em}.card li small{display:block;color:#8A8378;font-size:.85em}
.q{display:inline-block;margin-right:.5em;padding:.1em .45em;border-radius:999px;background:#FDE7D6;color:#B4530B;font:700 .6em/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;vertical-align:middle}
.axes{margin:.6rem 0 0;text-align:center;color:#8A8378;font-size:clamp(.8rem,1.2vw,1.1rem)}
.table{overflow:auto}
table{width:100%;border-collapse:collapse;font-size:clamp(.9rem,1.6vw,1.5rem)}
th,td{padding:.5em;text-align:left;border-bottom:1px solid #CFC6B8;vertical-align:top}
thead th{border-bottom-width:2px}.sum th,.sum td{border-bottom:0}
.good{color:#2E7D4F}.bad{color:#B3261E}.flat{color:#8A8378}
.points{margin:0 auto;padding:0;list-style:none;max-width:60rem;font-size:clamp(1.1rem,2.3vw,2.1rem);line-height:1.35}
.points li{position:relative;padding-left:1.1em;margin:.5em 0}
.points li::before{content:"";position:absolute;left:0;top:.5em;width:.4em;height:.4em;border-radius:50%;background:#F37A21}
.bar{display:flex;align-items:center;gap:.5rem;padding:.5rem clamp(1rem,3vw,3rem) .35rem;flex-wrap:wrap}
.count{font-size:clamp(.8rem,1.2vw,1.1rem);font-weight:600;color:#8A8378;font-variant-numeric:tabular-nums;letter-spacing:.04em;text-transform:uppercase;margin-right:auto}
button{display:inline-flex;align-items:center;justify-content:center;min-width:44px;height:44px;padding:0 .9rem;border:1px solid #CFC6B8;border-radius:999px;background:#fff;color:#1B1A17;font:inherit;font-size:1rem;cursor:pointer}
button:disabled{opacity:.35;cursor:default}
button:focus-visible{outline:3px solid #F37A21;outline-offset:2px}
button.next{background:#F37A21;border-color:#F37A21;color:#fff}
button[hidden]{display:none}
[data-play] .i{display:none}[data-play=idle] .i-play,[data-play=paused] .i-play,[data-play=playing] .i-pause,[data-play=done] .i-replay{display:block}
.progress{display:flex;gap:3px;padding:0 clamp(1rem,3vw,3rem)}
.progress i{flex:1;height:4px;border-radius:2px;background:#EFE9E0}.progress i.on{background:#F37A21}
.foot{display:flex;justify-content:space-between;gap:1rem;padding:.35rem clamp(1rem,3vw,3rem) .5rem;font-size:clamp(.7rem,1vw,.9rem);color:#8A8378}
.foot a{color:inherit}
@media (max-width:640px),(max-height:500px){.top{display:none}.text{max-height:45%}.foot{flex-direction:column;align-items:center;gap:0}}
@media (prefers-reduced-motion:reduce){[data-link].lit path{filter:none}}
@media print{body{overflow:visible}.deck{position:static}.bar,.progress{display:none}.slides{flex:none}.slide,.slide[hidden]{position:relative;display:flex;height:100vh;break-after:page}}
`;

const svgIcon = (cls: string, d: string) =>
  `<svg class="i ${cls}" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  play: svgIcon('i-play', '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
  pause: svgIcon('i-pause', '<path d="M8 5v14M16 5v14"/>'),
  replay: svgIcon('i-replay', '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  prev: svgIcon('', '<path d="M15 18l-6-6 6-6"/>'),
  next: svgIcon('', '<path d="M9 18l6-6-6-6"/>'),
  full: svgIcon('', '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>'),
};

/** The player: paging (keys, buttons, swipe), Play as in the studio (presentPlay.ts), and full screen. */
const PLAYER = `(function(){
var d=document,slides=[].slice.call(d.querySelectorAll('.slide')),n=slides.length,at=0;
var cfg=JSON.parse(d.getElementById('fts-config').textContent),play=JSON.parse(d.getElementById('fts-play').textContent);
var prev=d.querySelector('[data-prev]'),next=d.querySelector('[data-next]'),pb=d.querySelector('[data-play]'),fs=d.querySelector('[data-fullscreen]');
var count=d.querySelector('[data-count]'),bars=[].slice.call(d.querySelectorAll('.progress i'));
var p={mode:'idle',frame:0},timer=0;
function reduced(){return window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches}
function frames(){var s=play[at];return !s?0:s.links?s.links.length:s.readings.length}
function kind(){return slides[at].getAttribute('data-kind')}
function draw(){
  var s=play[at],el=slides[at];if(!s)return;
  if(s.links){var lit=(p.mode==='playing'||p.mode==='paused')?s.links[p.frame%s.links.length]:null;
    [].forEach.call(el.querySelectorAll('[data-link]'),function(g){g.classList.toggle('lit',g.getAttribute('data-link')===lit)});}
  else{var f=p.mode==='idle'?s.readings.length-1:Math.min(p.frame,s.readings.length-1);
    [].forEach.call(el.querySelectorAll('polyline[data-series]'),function(l){l.setAttribute('points',s.lines[+l.getAttribute('data-series')].slice(0,f+1).join(' '))});
    el.querySelector('[data-time-reading]').textContent=s.readings[f];
    el.classList.toggle('playing',p.mode==='playing'||p.mode==='paused');}
  var label=p.mode==='playing'?cfg.pause:p.mode==='done'?cfg.replay:cfg.play;
  pb.setAttribute('aria-label',label);pb.title=label;pb.setAttribute('data-play',p.mode);
}
function stop(){if(timer){clearInterval(timer);timer=0}}
function run(){stop();if(p.mode!=='playing')return;var k=kind(),fr=frames();
  timer=setInterval(function(){
    if(k==='loop')p={mode:'playing',frame:(p.frame+1)%fr};
    else{var step=Math.max(1,Math.round((fr-1)*cfg.tick/cfg.runMs)),f=Math.min(fr-1,p.frame+step);p={mode:f>=fr-1?'done':'playing',frame:f};}
    if(p.mode!=='playing')stop();draw();
  },k==='loop'?cfg.loopMs:cfg.tick);}
function toggle(){var fr=frames();if(!fr)return;
  if(p.mode==='playing')p={mode:'paused',frame:p.frame};
  else if(reduced())p={mode:'done',frame:kind()==='run'?fr-1:0};
  else if(p.mode==='paused')p={mode:'playing',frame:p.frame};
  else p={mode:'playing',frame:0};
  draw();run();}
function show(i){i=Math.max(0,Math.min(n-1,i));stop();
  if(play[at]){p={mode:'idle',frame:0};draw();}
  slides[at].hidden=true;at=i;slides[at].hidden=false;p={mode:'idle',frame:0};
  pb.hidden=!frames();if(frames())draw();
  prev.disabled=at===0;next.disabled=at===n-1;count.textContent=cfg.progress[at];
  bars.forEach(function(b,j){b.className=j<=at?'on':''});
  d.title=cfg.title+' \\u00B7 '+cfg.progress[at];
  try{history.replaceState(null,'','#'+(at+1))}catch(e){}
}
prev.onclick=function(){show(at-1)};next.onclick=function(){show(at+1)};pb.onclick=toggle;
if(fs){if(!d.fullscreenEnabled&&!d.webkitFullscreenEnabled)fs.hidden=true;
  fs.onclick=function(){var e=d.documentElement;if(d.fullscreenElement||d.webkitFullscreenElement)(d.exitFullscreen||d.webkitExitFullscreen).call(d);else(e.requestFullscreen||e.webkitRequestFullscreen).call(e)};}
d.addEventListener('keydown',function(e){if(e.altKey||e.ctrlKey||e.metaKey)return;var k=e.key;
  if(k===' '&&frames()){e.preventDefault();toggle();}
  else if(k==='ArrowRight'||k==='ArrowDown'||k==='PageDown'||k===' '||k==='Enter'&&e.target===d.body){e.preventDefault();show(at+1);}
  else if(k==='ArrowLeft'||k==='ArrowUp'||k==='PageUp'){e.preventDefault();show(at-1);}
  else if(k==='Home'){e.preventDefault();show(0);}else if(k==='End'){e.preventDefault();show(n-1);}
  else if((k==='f'||k==='F')&&fs&&!fs.hidden)fs.onclick();});
d.addEventListener('keyup',function(e){if(e.key===' ')e.preventDefault();});
var x0=null,y0=0;
d.addEventListener('touchstart',function(e){if(e.touches.length!==1){x0=null;return}x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
d.addEventListener('touchend',function(e){if(x0===null)return;var t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;x0=null;
  if(Math.abs(dx)>50&&Math.abs(dx)>1.5*Math.abs(dy))show(at+(dx<0?1:-1));},{passive:true});
var h=parseInt(location.hash.slice(1),10);slides.forEach(function(s){s.hidden=true});slides[0].hidden=false;show(h>0?h-1:0);
})();`;

/** The whole file, as a string. */
export function presentationHtml(model: ScenarioModel, slides: Slide[], ctx: HtmlContext): string {
  const { t } = ctx;
  const title = model.meta.title.trim() || SOFTWARE;
  const total = slides.length;
  const play: unknown[] = [];
  const sections = slides.map((slide, i) => {
    const b = body(model, slide, ctx);
    play.push(b.play ?? null);
    return `<section class="slide" data-kind="${slide.kind}" data-slide="${i + 1}" aria-roledescription="slide" aria-label="${esc(t('present.progress', { n: i + 1, total }))}"${i > 0 ? ' hidden' : ''}>
<div class="body" data-body="${slide.kind}">${b.html}</div>
<div class="text"><h2>${esc(slide.title)}</h2>${slide.note ? `<p class="note">${esc(slide.note)}</p>` : ''}</div>
</section>`;
  });
  const config = {
    title,
    progress: slides.map((_, i) => t('present.progress', { n: i + 1, total })),
    play: t('present.play'),
    pause: t('present.pause'),
    replay: t('present.replay'),
    loopMs: LOOP_STEP_MS,
    tick: RUN_TICK_MS,
    runMs: RUN_MS,
  };
  return `<!doctype html>
<html lang="${ctx.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="generator" content="${esc(SOFTWARE)}">
<meta name="copyright" content="${esc(COPYRIGHT)}">
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main class="deck">
<div class="top"><span>${esc(title)}</span></div>
<div class="slides">
${sections.join('\n')}
</div>
<div class="bar">
<span class="count" data-count aria-live="polite">${esc(config.progress[0] ?? '')}</span>
<button type="button" data-play="idle" hidden aria-label="${esc(config.play)}" title="${esc(config.play)}">${ICON.play}${ICON.pause}${ICON.replay}</button>
<button type="button" data-prev aria-label="${esc(t('present.prev'))}" title="${esc(t('present.prev'))}">${ICON.prev}</button>
<button type="button" class="next" data-next aria-label="${esc(t('present.next'))}" title="${esc(t('present.next'))}">${ICON.next}</button>
<button type="button" data-fullscreen aria-label="${esc(t('present.start'))}" title="${esc(t('present.start'))}">${ICON.full}</button>
</div>
<div class="progress" aria-hidden="true">${slides.map((_, i) => `<i${i === 0 ? ' class="on"' : ''}></i>`).join('')}</div>
<div class="foot" data-credit><a href="${STUDIO_URL}">${esc(t('present.credit'))}</a><span>${esc(COPYRIGHT)}</span></div>
</main>
<script type="application/json" id="fts-config">${json(config)}</script>
<script type="application/json" id="fts-play">${json(play)}</script>
<script>${PLAYER}</script>
</body>
</html>
`;
}

export function downloadPresentationHtml(model: ScenarioModel, slides: Slide[], ctx: HtmlContext) {
  save(new Blob([presentationHtml(model, slides, ctx)], { type: 'text/html;charset=utf-8' }), fileName(model, 'html'));
}
