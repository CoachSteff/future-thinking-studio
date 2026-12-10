// B-103: the exact number next to the level word on the Inspector's start slider, by mouse, keyboard and
// iPad touch, in EN/NL/FR, and for a variable with a unit and a decimal start.
// node scripts/checks/b103.mjs [--dev 4110] [--chrome 0]
import { launch, mod } from './cdp.mjs';

const run = await launch('b103');
const { ok } = run;
const STARTER = `${run.origin}/?starter=consultancy-2x2-windtunnel`;
const S = `${mod('/src/store/useStudio.ts')}.useStudio`;
const LEVELS = {
  en: ['Very low', 'Low', 'As today', 'High', 'Very high'],
  nl: ['Zeer laag', 'Laag', 'Zoals vandaag', 'Hoog', 'Zeer hoog'],
  fr: ['Très bas', 'Bas', 'Comme aujourd’hui', 'Élevé', 'Très élevé'],
};
const level = (lang, value) => LEVELS[lang][Math.min(4, Math.floor(value / 20))];
const SLIDER = `document.querySelector('[data-help="factor.start"] input[type=range]')`;
const state = (p) =>
  p.eval(`(()=>{const s=${SLIDER}; return {label:document.querySelector('[data-start-reading]')?.textContent, valuetext:s?.getAttribute('aria-valuetext'), value:s?Number(s.value):null};})()`);
const sliderBox = (p) =>
  p.eval(`(()=>{const s=${SLIDER}; s.scrollIntoView({block:'center'}); const r=s.getBoundingClientRect(); return [r.left, r.top+r.height/2, r.width];})()`);
/** The label is "<value> · <level>" for an index variable, and aria-valuetext says the same. */
const reads = (tag, st, lang) => {
  ok(`${tag}: label is "${st.value} · ${level(lang, st.value)}"`, st.label === `${st.value} · ${level(lang, st.value)}`, st);
  ok(`${tag}: aria-valuetext equals the label`, st.valuetext === st.label, st.valuetext);
};

async function setup(w, h, touch, locale = 'en') {
  const p = await run.open(`${run.origin}/`);
  await p.device(w, h, touch);
  await p.eval(`localStorage.setItem('fts-locale', JSON.stringify({state:{locale:'${locale}'},version:0}))`);
  await p.go(STARTER);
  await p.eval(`(async()=>{${S}.setState({step:'map'})})()`);
  await p.sleep(700);
  await p.eval(`(async()=>{const s=${S}.getState(); const f=s.model.factors.find(f=>!f.unit); s.updateFactor(f.id,{initial:50}); s.select({kind:'factor',id:f.id}); return f.id;})()`);
  await p.sleep(600);
  return p;
}

// Desktop: mouse drag, then arrow keys (steps of 5)
let p = await setup(1440, 900, false);
const start = await state(p);
ok('mouse: slider starts at 50', start.value === 50, start);
let [x, y, wd] = await sliderBox(p);
await p.sleep(200);
const thumb = x + wd * 0.5;
await p.mouse('mouseMoved', thumb, y, { buttons: 0 });
await p.mouse('mousePressed', thumb, y);
for (let i = 1; i <= 10; i++) { await p.mouse('mouseMoved', thumb + (wd * 0.22 * i) / 10, y); await p.sleep(20); }
await p.sleep(200);
const dragging = await state(p);
ok('mouse: dragging moves the value up', dragging.value > 60, dragging.value);
reads('mouse dragging', dragging, 'en');
await p.shot('desktop-mouse-dragging');
await p.mouse('mouseReleased', thumb + wd * 0.22, y);
await p.sleep(300);
const rest = await state(p);
ok('mouse: value stays where it was released', rest.value === dragging.value, rest.value);
reads('mouse at rest', rest, 'en');
await p.shot('desktop-mouse-rest');
await p.eval(`${SLIDER}.focus()`);
for (let i = 0; i < 3; i++) {
  await p.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  await p.sleep(120);
}
const keyboard = await state(p);
ok('keyboard: three ArrowLeft take 15 off', keyboard.value === rest.value - 15, `${rest.value} -> ${keyboard.value}`);
reads('keyboard', keyboard, 'en');
await p.shot('desktop-keyboard');

// NL and FR: a click on the slider, then a variable with a unit and a decimal start (no slider, the label only)
for (const lang of ['nl', 'fr']) {
  p = await setup(1440, 900, false, lang);
  const [x2, y2, w2] = await sliderBox(p);
  await p.click(x2 + w2 * 0.72, y2);
  await p.sleep(300);
  const st = await state(p);
  ok(`${lang}: a click moves the value up`, st.value > 60, st.value);
  reads(lang, st, lang);
  await p.shot(`desktop-${lang}`);
  await p.eval(`(async()=>{const s=${S}.getState(); const f=s.model.factors.find(f=>f.kind==='stock')??s.model.factors[1]; s.updateFactor(f.id,{unit:'kg', initial:2.5}); s.select({kind:'factor',id:f.id}); return f.id;})()`);
  await p.sleep(500);
  const unit = await p.eval(`document.querySelector('[data-start-reading]')?.textContent`);
  ok(`${lang}: unit and decimal read "2,5 kg · ${LEVELS[lang][2]}"`, unit === `2,5 kg · ${LEVELS[lang][2]}`, unit);
  await p.eval(`document.querySelector('[data-start-reading]').scrollIntoView({block:'center'})`);
  await p.shot(`desktop-${lang}-unit-decimal`);
}

// iPad portrait, touch drag
p = await setup(820, 1180, true);
[x, y, wd] = await sliderBox(p);
await p.sleep(300);
[x, y, wd] = await p.eval(`(()=>{const r=${SLIDER}.getBoundingClientRect(); return [r.left, r.top+r.height/2, r.width];})()`);
const t0 = x + wd * 0.5;
await p.touch('touchStart', [[t0, y]]);
for (let i = 1; i <= 12; i++) { await p.touch('touchMove', [[t0 + (wd * 0.32 * i) / 12, y]]); await p.sleep(20); }
await p.sleep(200);
const touchDragging = await state(p);
ok('touch: dragging moves the value up', touchDragging.value > 60, touchDragging.value);
reads('touch dragging', touchDragging, 'en');
await p.shot('ipad-touch-dragging');
await p.touch('touchEnd', []);
await p.sleep(300);
const touchRest = await state(p);
reads('touch at rest', touchRest, 'en');
const stored = await p.eval(`(async()=>{const s=${S}.getState(); const id=(s.selection??s.selected)?.id; return s.model.factors.find(f=>f.id===id)?.initial;})()`);
ok('touch: the store keeps the slider value', stored === touchRest.value, `${stored} vs ${touchRest.value}`);
await p.shot('ipad-touch-rest');

await run.finish();
