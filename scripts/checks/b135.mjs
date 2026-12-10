// B-135: the Presentation's Export menu downloads one self-contained HTML file that plays the presentation
// offline. The check downloads it, opens it over file:// with network logging, and asserts it loads nothing,
// shows the same slides with the credit on each, pages by keyboard, buttons and swipe, and plays loops and runs
// (reduced motion: the final state at once).
// node scripts/checks/b135.mjs [--lang en,nl,fr] [--dev 4110] [--chrome 0]
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { arg, launch, mod } from './cdp.mjs';

const run = await launch('b135');
const { ok } = run;
const LANGS = arg('lang', 'CHECK_LANG', 'en,nl,fr').split(',');
const LABEL = { en: 'HTML page', nl: 'HTML-pagina', fr: 'Page HTML' };
const CREDIT = { en: 'Created with Future Thinking Studio by CoachSteff', nl: 'Gemaakt met Future Thinking Studio door CoachSteff', fr: 'Créé avec Future Thinking Studio par CoachSteff' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 8000) => {
  for (let t = 0; t < ms; t += 100) {
    const v = await fn();
    if (v) return v;
    await sleep(100);
  }
  return null;
};

for (const LANG of LANGS) {
  // 1. The studio: the agency starter, with driving forces and a signpost so every kind of slide is there.
  const b = await run.open();
  await b.device(1440, 900, false);
  await b.go(`${run.origin}/#/map`);
  await b.sleep(800);
  await b.eval(`(async()=>{window.S=${mod('/src/store/useStudio.ts')}.useStudio;const L=${mod('/src/i18n/locale.ts')};L.useLocale.getState().setLocale('${LANG}');
    const T=${mod('/src/templates/byId.ts')};const N=${mod('/src/engine/model.ts')};const X=${mod('/src/templates/translations.ts')};
    const base=N.normalizeModel(X.localizeStarter(T.starterById(T.AGENCY),'${LANG}'));const m=base.scenarioMatrix;
    S.getState().loadModel({...base,forces:[{id:'f1',name:'AI in the market',category:'technological',kind:'uncertainty',impact:5,factorId:m.x.factorId},{id:'f2',name:'Ageing workforce',category:'social',kind:'predetermined',impact:3}],
      scenarioMatrix:{...m,scenarios:{...m.scenarios,q2:{...m.scenarios.q2,signposts:[{text:'Rates fall'}]}}}});return 1})()`);
  await b.go(`${run.origin}/#/present`);
  await b.sleep(1200);
  const studio = await b.eval(`(()=>{const P=document.querySelector('[data-present-slide]');const steps=[...document.querySelectorAll('.tabular')].map(e=>e.textContent).find(t=>/\\d+\\D+\\d+/.test(t));return {kind:P?.dataset.presentSlide,steps,title:S.getState().model.meta.title}})()`);
  const total = Number(studio.steps.match(/(\d+)\D*$/)[1]);

  // 2. The Export menu, by keyboard.
  const dir = mkdtempSync(join(tmpdir(), 'fts-b135-'));
  await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  await b.eval(`document.querySelector('[data-present-export]').focus()`);
  await b.key('Enter', 'Enter', 13, '\r');
  await sleep(200);
  const menu = await b.eval(`(()=>{const items=[...document.querySelectorAll('[role=menu] [data-present-export-item]')];return {items:items.map(e=>[e.dataset.presentExportItem,e.textContent.trim(),e.hasAttribute('data-present-pdf')]),focus:document.activeElement?.dataset.presentExportItem??null,expanded:document.querySelector('[data-present-export]').getAttribute('aria-expanded')}})()`);
  ok(`${LANG}: Enter on Export opens the menu with the first item focused`, menu.expanded === 'true' && menu.focus === 'pdf', menu);
  ok(`${LANG}: the menu offers the PDF (still data-present-pdf) and "${LABEL[LANG]}"`,
    menu.items.some(([id, , pdf]) => id === 'pdf' && pdf) && menu.items.some(([id, label]) => id === 'html' && label === LABEL[LANG]), menu.items);
  await b.key('ArrowRight', 'ArrowRight', 39);
  await sleep(150);
  ok(`${LANG}: arrow keys inside the menu do not change slide`, (await b.eval(`document.querySelector('[data-present-slide]').dataset.presentSlide`)) === studio.kind);
  await b.key('ArrowDown', 'ArrowDown', 40);
  await b.key('ArrowDown', 'ArrowDown', 40);
  await sleep(100);
  ok(`${LANG}: ArrowDown moves through the items to the HTML item`, (await b.eval(`document.activeElement?.dataset.presentExportItem`)) === 'html');
  await b.key('Escape', 'Escape', 27);
  await sleep(100);
  ok(`${LANG}: Escape closes the menu and returns focus to Export`,
    (await b.eval(`!document.querySelector('[role=menu]') && document.activeElement?.hasAttribute('data-present-export')`)) === true);
  await b.key('Enter', 'Enter', 13, '\r');
  await sleep(150);
  // The HTML page is the third item; B-133's carousel comes after it.
  await b.key('End', 'End', 35);
  await b.key('ArrowUp', 'ArrowUp', 38);
  await b.key('Enter', 'Enter', 13, '\r');
  const file = await until(() => readdirSync(dir).find((f) => f.endsWith('.html')));
  const slug = studio.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  ok(`${LANG}: Enter on "${LABEL[LANG]}" downloads one .html named after the model`, file === `${slug}.html` && readdirSync(dir).length === 1, { file, slug });
  b.close();
  if (!file) continue;
  const path = join(dir, file);
  const html = readFileSync(path, 'utf8');
  ok(`${LANG}: the file has no <link>, no src= and no url(`, !/<link\b|\ssrc\s*=|url\s*\(/i.test(html));

  // 3. The file over file://, with every request logged.
  const url = `file://${path}`;
  const open = async ({ reduced = false, phone = false } = {}) => {
    const p = await run.open();
    await p.device(phone ? 390 : 1440, phone ? 844 : 900, phone);
    if (reduced) await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    p.requests = [];
    p.on('Network.requestWillBeSent', (e) => p.requests.push(e.request.url));
    p.exceptions = [];
    p.on('Runtime.exceptionThrown', (e) => p.exceptions.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text));
    await p.send('Network.enable');
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__errs=[];addEventListener('error',e=>__errs.push(e.message||'resource: '+(e.target&&e.target.outerHTML||'').slice(0,80)),true);` });
    return p;
  };
  const p = await open();
  await p.go(url);
  await sleep(500);
  const others = p.requests.filter((u) => u !== url);
  ok(`${LANG}: opened over file:// with network logging, the page makes 0 requests besides the file`, p.requests.includes(url) && others.length === 0, { requests: p.requests });
  const state = () => p.eval(`(()=>{const s=document.querySelector('.slide:not([hidden])');const f=document.querySelector('[data-credit]');const r=f.getBoundingClientRect();
    return {n:+s.dataset.slide,kind:s.dataset.kind,count:document.querySelector('[data-count]').textContent,credit:r.top>=0&&r.bottom<=innerHeight+1&&r.height>0?f.querySelector('a').textContent:null,
      play:document.querySelector('[data-play]').hidden?null:document.querySelector('[data-play]').dataset.play,lit:[...s.querySelectorAll('[data-link].lit')].map(e=>e.dataset.link),
      reading:s.querySelector('[data-time-reading]')?.textContent??null,slides:document.querySelectorAll('.slide').length}})()`);
  const press = async (key, code, vk, text) => { await p.key(key, code, vk, text); await sleep(120); };
  let s = await state();
  ok(`${LANG}: the file has the same ${total} slides as the Presentation`, s.slides === total, { file: s.slides, studio: total });

  // Page to the end by keyboard, checking the counter and credit on every page.
  const seen = [s];
  const keys = [['ArrowRight', 'ArrowRight', 39], ['PageDown', 'PageDown', 34]];
  for (let i = 1; i < total; i++) {
    const [k, c, v] = keys[i % 2];
    // Space advances from a slide that cannot play; on a playable one it plays, so use the arrow there.
    if (!s.play && i % 3 === 0) await press(' ', 'Space', 32, ' ');
    else await press(k, c, v);
    s = await state();
    seen.push(s);
  }
  ok(`${LANG}: arrow, Page Down and Space page one slide at a time to the last`, seen.every((x, i) => x.n === i + 1) && s.n === total, seen.map((x) => x.n));
  ok(`${LANG}: every page shows its counter and the credit "${CREDIT[LANG]}"`, seen.every((x, i) => x.credit === CREDIT[LANG] && x.count.includes(String(i + 1)) && x.count.includes(String(total))), seen.map((x) => [x.count, x.credit]));
  await press('ArrowRight', 'ArrowRight', 39);
  ok(`${LANG}: ArrowRight on the last slide stays there`, (await state()).n === total);
  await p.shot(`${LANG}-last`);
  await press('PageUp', 'PageUp', 33);
  await press('ArrowLeft', 'ArrowLeft', 37);
  ok(`${LANG}: Page Up and ArrowLeft go back`, (await state()).n === total - 2);
  await press('Home', 'Home', 36);
  ok(`${LANG}: Home goes to the first slide`, (await state()).n === 1);

  // On-screen buttons.
  const click = async (sel) => {
    const r = await p.eval(`(()=>{const q=document.querySelector('${sel}').getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2}})()`);
    await p.click(r.x, r.y);
    await sleep(150);
  };
  await click('[data-next]');
  await click('[data-next]');
  await click('[data-prev]');
  ok(`${LANG}: the Next and Previous buttons page`, (await state()).n === 2);

  // Play a loop: its arrows lit one at a time.
  const go = async (kind) => {
    await press('Home', 'Home', 36);
    for (let i = 0; i < total && (await state()).kind !== kind; i++) await press('ArrowRight', 'ArrowRight', 39);
    return state();
  };
  s = await go('loop');
  ok(`${LANG}: a loop slide offers Play, nothing lit at rest`, s.kind === 'loop' && s.play === 'idle' && s.lit.length === 0, s);
  await press(' ', 'Space', 32, ' ');
  const lit = [];
  for (let i = 0; i < 30 && lit.length < 4; i++) {
    const now = (await state()).lit;
    if (now.length === 1 && now[0] !== lit.at(-1)) lit.push(now[0]);
    await sleep(150);
  }
  s = await state();
  ok(`${LANG}: Space plays the loop: one arrow lit at a time, moving on`, s.kind === 'loop' && s.play === 'playing' && lit.length >= 3 && new Set(lit).size >= 2, lit);
  await p.shot(`${LANG}-loop-lit`);
  await press(' ', 'Space', 32, ' ');
  const frozen = (await state()).lit;
  await sleep(1100);
  s = await state();
  ok(`${LANG}: Space pauses the loop`, s.play === 'paused' && JSON.stringify(s.lit) === JSON.stringify(frozen), { frozen, s });
  await press('ArrowRight', 'ArrowRight', 39);
  await press('ArrowLeft', 'ArrowLeft', 37);
  s = await state();
  ok(`${LANG}: leaving the slide stops its animation`, s.play === 'idle' && s.lit.length === 0, s);

  // Play a run: the reading climbs from 0 to the horizon.
  s = await go('run');
  const end = s.reading;
  await click('[data-play]');
  const nums = [];
  for (let i = 0; i < 10; i++) {
    nums.push(Number((await state()).reading.match(/\d+/)[0]));
    await sleep(150);
  }
  ok(`${LANG}: Play grows the run from near 0`, nums[0] <= 2 && nums.at(-1) > nums[0] && nums.every((n, i) => i === 0 || n >= nums[i - 1]), nums);
  await p.shot(`${LANG}-run-growing`);
  s = (await until(async () => ((await state()).play === 'done' ? state() : null), 9000)) ?? (await state());
  ok(`${LANG}: the run ends at the horizon and offers Replay`, s.play === 'done' && s.reading === end, { s, end });
  const errs = [...(await p.eval('__errs')), ...p.exceptions];
  ok(`${LANG}: no page errors in the file, and still no request besides it`, errs.length === 0 && p.requests.every((u) => u === url), { errs, requests: p.requests });
  p.close();

  // Reduced motion: Play shows the final state at once.
  {
    const q = await open({ reduced: true });
    await q.go(url);
    const st = () => q.eval(`(()=>{const s=document.querySelector('.slide:not([hidden])');return {kind:s.dataset.kind,play:document.querySelector('[data-play]').dataset.play,lit:s.querySelectorAll('[data-link].lit').length,reading:s.querySelector('[data-time-reading]')?.textContent}})()`);
    for (let i = 0; i < total && (await st()).kind !== 'loop'; i++) await q.key('ArrowRight', 'ArrowRight', 39);
    await q.key(' ', 'Space', 32, ' ');
    await sleep(300);
    const a = await st();
    for (let i = 0; i < total && (await st()).kind !== 'run'; i++) await q.key('ArrowRight', 'ArrowRight', 39);
    const runEnd = (await st()).reading;
    await q.key(' ', 'Space', 32, ' ');
    await sleep(120);
    const r = await st();
    ok(`${LANG}: reduced motion: Play shows the loop and the run at once`, a.kind === 'loop' && a.play === 'done' && a.lit === 0 && r.kind === 'run' && r.play === 'done' && r.reading === runEnd, { a, r, runEnd });
    q.close();
  }

  // A phone: touch swipe pages.
  {
    const q = await open({ phone: true });
    await q.go(url);
    const n = () => q.eval(`+document.querySelector('.slide:not([hidden])').dataset.slide`);
    await q.drag(320, 400, 60, 410, { steps: 8 });
    await q.drag(320, 400, 60, 410, { steps: 8 });
    const after2 = await n();
    await q.shot(`${LANG}-phone`);
    await q.drag(60, 400, 320, 395, { steps: 8 });
    const back = await n();
    await q.drag(200, 600, 210, 300, { steps: 8 });
    ok(`${LANG}: on a phone a swipe left pages forward, right back, a vertical swipe not at all`, after2 === 3 && back === 2 && (await n()) === 2, { after2, back, now: await n() });
    const fit = await q.eval(`(()=>{const d=document.documentElement;return {w:d.scrollWidth,h:d.scrollHeight,iw:innerWidth,ih:innerHeight}})()`);
    ok(`${LANG}: on a phone the deck fits the screen`, fit.w <= fit.iw && fit.h <= fit.ih, fit);
    q.close();
  }
  rmSync(dir, { recursive: true, force: true });
}

await run.finish();
