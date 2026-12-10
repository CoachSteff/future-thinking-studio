// B-136: in the open simulation panel, Space presses whichever control has the keyboard focus (WCAG 2.1.1) and
// plays or pauses the run only when focus is on no control: the panel body, the chart or the page body.
// Real key presses (Input.dispatchKeyEvent). node scripts/checks/b136.mjs [--dev 4110] [--chrome 0]
import { launch, mod } from './cdp.mjs';

const run = await launch('b136');
const { ok } = run;
const b = await run.open();
await b.device(1440, 900, false);
await b.go(`${run.origin}/#/map`);
await b.sleep(1500);
await b.eval(`(async()=>{window.__errs=[];addEventListener('error',e=>__errs.push(e.message));
  window.S=${mod('/src/store/useStudio.ts')}.useStudio;window.R=${mod('/src/store/useRun.ts')}.useRun;window.P=${mod('/src/lib/preferences.ts')}.usePreferences;
  // Registered after the app's listener, so it sees whether Space-to-play took the key.
  window.__space=[];addEventListener('keydown',e=>{if(e.key===' ')__space.push(e.defaultPrevented)});
  window.__clicks=0;addEventListener('click',()=>__clicks++,true);return 1})()`);
await b.eval(`(()=>{const st=S.getState();st.newModel();const a=st.addFactor({x:300,y:250},'Users');const c=st.addFactor({x:650,y:250},'Word of mouth');st.addLink(a,c);st.addLink(c,a);st.select(null);return 1})()`);
await b.sleep(400);

/** Paused, at a given time, panel open, nothing large; then focus `sel` (or the body) and press real Space. */
async function press(sel, { time = 0 } = {}) {
  await b.eval(`(()=>{const r=R.getState();r.setOpen(true);r.reset();r.setTime(${time});P.getState().setChartRange('auto');__space.length=0;__clicks=0;return 1})()`);
  await b.sleep(300);
  const focused = await b.eval(`(()=>{document.activeElement?.blur?.();${sel ? `const el=${sel};if(!el)return false;el.focus();return document.activeElement===el` : 'return document.activeElement===document.body'}})()`);
  await b.key(' ', 'Space', 32, ' ');
  await b.sleep(300);
  const st = await b.eval(`(()=>{const r=R.getState();return {playing:r.playing,time:r.time,nudges:r.nudges.length,range:P.getState().chartRange,
    dialog:!!document.querySelector('[role=dialog][aria-modal]'),prevented:__space[0],clicks:__clicks,active:document.activeElement?.tagName}})()`);
  await b.eval(`(()=>{R.getState().setPlaying(false);return 1})()`);
  return { focused, ...st };
}
const q = (s) => `document.querySelector('${s}')`;
const START = `[...document.querySelectorAll('button')].find(x=>x.closest('[data-enlarge]')==null&&x.nextElementSibling?.querySelector?.('[data-enlarge]'))`;

let s = await press(q('[data-enlarge]'));
ok('Enlarge: focused', s.focused, s);
ok('Enlarge: Space opens the large chart', s.dialog, s);
ok('Enlarge: Space does not play', !s.playing && s.prevented === false, s);
await b.key('Escape', 'Escape', 27);
await b.sleep(400);

s = await press(q('[data-reset]'), { time: 5 });
ok('Reset: focused', s.focused, s);
ok('Reset: Space resets the run to time 0', s.time === 0, s);
ok('Reset: Space does not play', !s.playing && s.prevented === false, s);

s = await press(START);
ok('Start: focused', s.focused, s);
ok('Start: Space clicks Start once', s.clicks === 1 && s.prevented === false, s);
ok('Start: the run plays, toggled once', s.playing, s);

s = await press(`[...document.querySelectorAll('[aria-pressed]')].find(x=>/full/i.test(x.title+x.textContent)&&x.closest('section, [data-run-panel], div'))`);
ok('Range option: focused', s.focused, s);
ok('Range option: Space picks it', s.range === 'full', s);
ok('Range option: Space does not play', !s.playing && s.prevented === false, s);

s = await press(q('[data-push-up]'));
ok('Push: focused', s.focused, s);
ok('Push: Space pushes once, and the push plays the run', s.nudges === 1 && s.clicks === 1 && s.playing && s.prevented === false, s);

s = await press(q('[data-push-variable]'));
ok('Push variable select: Space does not play', s.focused && !s.playing && s.prevented === false, s);

s = await press(q('[data-run-panel] input[type=checkbox]') + ` ?? document.querySelector('input[type=checkbox]')`);
ok('Checkbox: Space does not play', s.focused && !s.playing && s.prevented === false, s);

s = await press(null);
ok('Body: Space plays', s.focused && s.playing && s.prevented === true, s);

const chart = `(()=>{const svg=[...document.querySelectorAll('svg')].filter(x=>x.getBoundingClientRect().width>300).at(-1);svg.setAttribute('tabindex','-1');return svg})()`;
s = await press(chart);
ok('Chart: Space plays', s.focused && s.playing && s.prevented === true, s);

const body = `(()=>{const p=${q('[data-enlarge]')}.closest('section') ?? ${q('[data-enlarge]')}.parentElement.parentElement.parentElement.parentElement;p.setAttribute('tabindex','-1');return p})()`;
s = await press(body);
ok('Panel body: Space plays', s.focused && s.playing && s.prevented === true, s);

// A typing field keeps its space: the variable's name in the inspector.
await b.eval(`(()=>{const st=S.getState();st.select({kind:'factor',id:st.model.factors[0].id});return 1})()`);
await b.sleep(500);
const field = `[...document.querySelectorAll('aside input[type=text], aside input:not([type]), aside textarea')].find(x=>x.offsetParent)`;
const before = await b.eval(`(()=>{const el=${field};if(!el)return null;el.focus();el.setSelectionRange(el.value.length,el.value.length);R.getState().setOpen(true);R.getState().setPlaying(false);return el.value})()`);
await b.key(' ', 'Space', 32, ' ');
await b.sleep(300);
const after = await b.eval(`({value:(${field})?.value,playing:R.getState().playing})`);
ok('Typing field: Space types a space and does not play', before != null && after.value === before + ' ' && !after.playing, { before, after });

await b.shot('panel');
const errs = await b.eval('__errs');
ok('no page errors', errs.length === 0, errs);
await run.finish();
