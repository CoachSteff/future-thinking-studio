// B-099: every sidebar rail button is reachable in phone landscape (750x338). The rail scrolls when it does not
// fit, keeps that scroll to itself, shows a shadow at an edge while buttons hide behind it, and brings a button
// into view on keyboard focus. Elsewhere every rail button keeps main's rect.
// node scripts/checks/b099.mjs [--dev 4110] [--chrome 0]      MEASURE=1 prints the rects of (3) instead
import { launch } from './cdp.mjs';

const run = await launch('b099');
const { ok } = run;
const MAP = `${run.origin}/#/map`;

// (3) Rects [x, y, w, h] of every button and link in the nav, measured on main bc05316 (v0.23.5), empty library.
const MAIN = {
  '402x874': [[0,0,0,0],[8,60,44,44],[8,121,44,44],[8,182,44,44],[8,228,44,44],[8,274,44,44],[8,320,44,44],[8,366,44,44],[8,776,44,44],[8,822,44,44]],
  '820x1180': [[185,4,44,44],[8,60,223,44],[8,121,223,44],[8,182,223,44],[8,228,223,44],[8,274,223,44],[8,320,223,44],[8,366,223,44],[8,1082,223,44],[8,1128,223,44]],
  '1440x900': [[197,10,32,32],[8,60,223,32],[8,109,223,32],[8,158,223,32],[8,192,223,32],[8,226,223,32],[8,260,223,32],[8,294,223,32],[8,826,223,32],[8,860,223,32]],
};

const rail = (b) =>
  b.eval(`(()=>{const ul=document.querySelector('nav > ul');const u=ul.getBoundingClientRect();const cs=getComputedStyle(ul);
    const btns=[...ul.querySelectorAll('button,a[href]')].filter(e=>e.getClientRects().length).map(e=>{const q=e.getBoundingClientRect();return {name:(e.title||e.textContent).split(':')[0].slice(0,24),top:q.top,bottom:q.bottom,left:q.left,right:q.right}});
    return {vw:innerWidth,vh:innerHeight,top:u.top,bottom:u.bottom,sh:ul.scrollHeight,ch:ul.clientHeight,st:ul.scrollTop,overflow:cs.overflowY,overscroll:cs.overscrollBehaviorY,btns}})()`);
const inView = (r, e) => e.top >= 0 && e.left >= 0 && e.bottom <= r.vh && e.right <= r.vw && e.top >= r.top - 0.5 && e.bottom <= r.bottom + 0.5;
const setScroll = (b, y) => b.eval(`(()=>{const ul=document.querySelector('nav > ul');ul.scrollTop=${y};return ul.scrollTop})()`);

/** One device pixel's RGB from a real screenshot, read back through a canvas in the page. */
const pixel = async (b, x, y) => {
  const { data } = await b.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: 1, height: 1, scale: 1 } });
  return b.eval(`new Promise(r=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=c.height=1;const g=c.getContext('2d');g.drawImage(i,0,0);r([...g.getImageData(0,0,1,1).data].slice(0,3))};i.src='data:image/png;base64,${data}'})`);
};
const diff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

async function setup(w, h, touch, lang) {
  const b = await run.open();
  await b.device(w, h, touch);
  await b.go(MAP);
  if (lang !== 'en') {
    await b.eval(`localStorage.setItem('fts-locale',JSON.stringify({state:{locale:'${lang}'},version:0}))`);
    await b.send('Page.reload');
    await b.sleep(1500);
  }
  await b.sleep(1000);
  ok(`${w}x${h} ${lang}: the studio runs in ${lang}`, (await b.eval('document.documentElement.lang')) === lang);
  return b;
}

// (1), (2) and the scroll cue, at iPhone landscape in every language.
// FR runs in the dark theme, so the shadow is proven in both.
for (const [lang, theme] of [['en', 'light'], ['nl', 'light'], ['fr', 'dark']]) {
  const tag = `750x338 ${lang} ${theme}`;
  const b = await setup(750, 338, true, lang);
  await b.eval(`(()=>{document.documentElement.dataset.theme='${theme}';return 1})()`);
  await b.sleep(200);
  const r = await rail(b);
  ok(`${tag}: the rail holds 9 buttons (new, projects, 5 steps, guide, settings)`, r.btns.length === 9, r.btns.map((x) => x.name));
  const fits = r.sh <= r.ch;
  ok(`${tag}: rail contains its scroll (overflow auto, overscroll contain)`, r.overflow === 'auto' && r.overscroll === 'contain', [r.overflow, r.overscroll]);
  // (1) Inside the viewport now, or wholly inside it once the rail has scrolled to it.
  const out = [];
  for (const [i, e] of r.btns.entries()) {
    if (inView(r, e)) continue;
    if (fits) { out.push(e.name); continue; }
    await setScroll(b, e.bottom - r.bottom + r.st + 4);
    const after = (await rail(b)).btns[i];
    if (!inView(r, after)) out.push(e.name);
    await setScroll(b, 0);
  }
  ok(`${tag}: every rail button is in view, or comes into view when the rail scrolls`, out.length === 0, { scrollHeight: r.sh, clientHeight: r.ch, outOfReach: out });
  // A real finger drag on the rail reaches its end.
  await b.drag(28, r.bottom - 20, 28, r.top + 20, { steps: 20 });
  await b.sleep(500);
  const dragged = await rail(b);
  const last = dragged.btns.at(-1);
  ok(`${tag}: a finger drag on the rail brings Settings into view`, inView(dragged, last), { scrollTop: dragged.st, settings: [last.top, last.bottom] });
  // Scroll cue: a shadow at the edge where buttons hide, none where nothing hides (left padding strip, x = 3).
  await setScroll(b, 0);
  await b.sleep(150);
  const bg = await pixel(b, 3, Math.round(r.top + r.ch / 2));
  const atTop = { top: await pixel(b, 3, Math.round(r.top) + 1), bottom: await pixel(b, 3, Math.round(r.bottom) - 2) };
  await setScroll(b, r.sh);
  await b.sleep(150);
  await b.shot(`${lang}-750-end`);
  const atEnd = { top: await pixel(b, 3, Math.round(r.top) + 1), bottom: await pixel(b, 3, Math.round(r.bottom) - 2) };
  ok(`${tag}: a shadow at the bottom edge while buttons hide below`, diff(atTop.bottom, bg) >= 6 && diff(atTop.top, bg) <= 2, { bg, atTop });
  ok(`${tag}: at the end the shadow moves to the top edge`, diff(atEnd.top, bg) >= 6 && diff(atEnd.bottom, bg) <= 2, { bg, atEnd });
  await setScroll(b, 0);
  await b.shot(`${lang}-750-top`);
  // (2) Tab through the page: each rail button that takes focus is wholly in view at that moment.
  await b.eval(`(()=>{document.activeElement?.blur();return 1})()`);
  const seen = new Map();
  for (let n = 0; n < 40 && seen.size < r.btns.length; n++) {
    await b.key('Tab', 'Tab', 9);
    await b.sleep(120);
    const f = await b.eval(`(()=>{const e=document.activeElement;const ul=document.querySelector('nav > ul');if(!e||!ul.contains(e))return null;const q=e.getBoundingClientRect();return {name:(e.title||e.textContent).split(':')[0].slice(0,24),top:q.top,bottom:q.bottom,left:q.left,right:q.right}})()`);
    if (f) seen.set(f.name, inView(r, f));
  }
  const notShown = [...seen].filter(([, v]) => !v).map(([k]) => k);
  ok(`${tag}: every rail button comes into view when Tab focuses it`, seen.size === r.btns.length && notShown.length === 0, { focused: seen.size, notShown });
}

// (3) Elsewhere every rect equals main's, and a rail that fits shows no shadow.
for (const [size, touch] of [['402x874', true], ['820x1180', true], ['1440x900', false]]) {
  const [w, h] = size.split('x').map(Number);
  const b = await setup(w, h, touch, 'en');
  const rects = await b.eval(`[...document.querySelectorAll('nav button, nav a[href]')].map(e=>{const q=e.getBoundingClientRect();return [q.x,q.y,q.width,q.height].map(v=>Math.round(v*10)/10)})`);
  if (process.env.MEASURE) console.log(`'${size}': ${JSON.stringify(rects)},`);
  ok(`${size}: every rail button's rect equals main's`, JSON.stringify(rects) === JSON.stringify(MAIN[size]), rects);
  const r = await rail(b);
  const bg = await pixel(b, 3, Math.round(r.top + r.ch / 2));
  const edges = [await pixel(b, 3, Math.round(r.top) + 1), await pixel(b, 3, Math.round(r.bottom) - 2)];
  ok(`${size}: the rail fits and shows no shadow`, r.sh <= r.ch && edges.every((p) => diff(p, bg) <= 2), { sh: r.sh, ch: r.ch, bg, edges });
  await b.shot(`${size}`);
}

await run.finish();
