// B-104: Push sits in the run controls, nothing covers the chart (panel and enlarged view), and a flat run
// shows one dismissible line that stays closed per model.
// node scripts/checks/b104.mjs [--dev 4110] [--chrome 0]
// One configuration only: MODE=mouse|touch|keyboard LANG_UI=en|nl|fr DEVICE=w,h,touch
import { launch, mod } from './cdp.mjs';

const run = await launch('b104');
const { ok } = run;
const BASE = `${run.origin}/`;
const CONFIGS = process.env.MODE || process.env.DEVICE || process.env.LANG_UI
  ? [[process.env.MODE, process.env.LANG_UI ?? 'en', ...(process.env.DEVICE ?? '1440,900,0').split(',').map(Number)]]
  : [['mouse', 'en', 1440, 900, 0], ['keyboard', 'en', 1440, 900, 0], ['mouse', 'fr', 1440, 900, 0], ['touch', 'nl', 820, 1180, 1], ['touch', 'fr', 1180, 820, 1]];
const PUSH = { en: 'Push', nl: 'Duw', fr: 'Pousser' };

for (const [mode0, LANG, w, h, touch] of CONFIGS) {
  const MODE = mode0 ?? (touch ? 'touch' : 'mouse');
  const tag = `${MODE}-${LANG}-${w}`;
  const b = await run.open();
  await b.device(w, h, !!touch);
  await b.go(BASE + '#/map');
  await b.sleep(1200);
  const boot = () =>
    b.eval(`(async()=>{window.__errs=window.__errs??[];addEventListener('error',e=>__errs.push(e.message));window.S=${mod('/src/store/useStudio.ts')}.useStudio;window.R=${mod('/src/store/useRun.ts')}.useRun;window.L=${mod('/src/i18n/locale.ts')};const s=L.useLocale??L.useLocaleStore;s?.getState?.().setLocale?.('${LANG}');return 1})()`);
  await boot();
  const draw = () =>
    b.eval(`(()=>{const st=S.getState();st.newModel();const a=st.addFactor({x:300,y:250},'Users');const c=st.addFactor({x:650,y:250},'Word of mouth');st.addLink(a,c);st.addLink(c,a);st.select(null);return S.getState().docId})()`);
  const toEnd = async () => {
    await b.eval(`(()=>{const r=R.getState();r.setOpen(true);r.setTime(S.getState().model.meta.horizon);return 1})()`);
    await b.sleep(600);
  };
  // Every sampled point of the chart must hit the chart itself, and no other element of the panel may intersect it.
  const overlap = (scope = 'section[data-ui]') =>
    b.eval(`(()=>{const box=document.querySelector('${scope} .relative');const svg=box.querySelector('svg');const r=svg.getBoundingClientRect();
      let covered=0,n=0;const by=new Set();
      for(let i=1;i<40;i++)for(let j=1;j<12;j++){const x=r.x+r.width*i/40,y=r.y+r.height*j/12;if(y>innerHeight)continue;n++;const e=document.elementFromPoint(x,y);if(!e||!box.contains(e)){covered++;by.add(e?(e.tagName+(e.className&&typeof e.className==='string'?'.'+e.className.split(' ')[0]:'')):'none')}}
      const hits=[...document.querySelectorAll('${scope} *')].filter(e=>!box.contains(e)&&!e.contains(box)).filter(e=>{const q=e.getBoundingClientRect();return q.width&&q.height&&q.right>r.left&&q.left<r.right&&q.bottom>r.top&&q.top<r.bottom}).map(e=>e.tagName);
      return {samples:n,covered,by:[...by],intersecting:hits.length}})()`);
  const clear = (name, o) => ok(`${tag} ${name}: nothing covers or intersects the chart`, o.samples > 100 && o.covered === 0 && o.intersecting === 0, o);
  const state = () =>
    b.eval(`(()=>{const p=document.querySelector('[data-push]');const pr=p?.getBoundingClientRect();const hint=document.querySelector('[data-flat-hint]');const row=p?.parentElement.getBoundingClientRect();
      return {push:p?{text:p.innerText.replace(/\\n/g,' | '),flat:p.hasAttribute('data-flat'),inControls:pr.top>=row.top&&pr.bottom<=row.bottom,buttons:[...p.querySelectorAll('button,select')].map(e=>Math.round(e.getBoundingClientRect().height))}:null,
      hint:hint?{text:hint.innerText,lines:Math.round(hint.querySelector('span').getBoundingClientRect().height/parseFloat(getComputedStyle(hint.querySelector('span')).lineHeight))}:null,
      nudges:R.getState().nudges.map(n=>Math.sign(n.delta)),playing:R.getState().playing}})()`);
  const enlarged = async (name) => {
    await b.eval(`(()=>{document.querySelector('[data-enlarge]').click();return 1})()`);
    await b.sleep(500);
    clear(`${name} enlarged`, await overlap('[role=dialog]'));
    await b.shot(`${tag}-${name}-enlarged`);
    await b.eval(`(()=>{document.querySelector('[data-shrink]').click();return 1})()`);
    await b.sleep(300);
  };
  const center = (sel) => b.eval(`(()=>{const q=document.querySelector('${sel}').getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2}})()`);
  const press = async (sel) => {
    const p = await center(sel);
    if (MODE === 'touch') await b.tap(p.x, p.y);
    else await b.click(p.x, p.y);
  };
  const tabTo = async (attr) => {
    await b.eval(`(()=>{document.activeElement?.blur();return 1})()`);
    for (let n = 1; n <= 120; n++) {
      await b.key('Tab', 'Tab', 9);
      if (await b.eval(`document.activeElement?.hasAttribute('${attr}')`)) return n;
    }
    return -1;
  };

  const id1 = await draw();
  await toEnd();
  const flat = await state();
  ok(`${tag} flat: Push is in the run controls`, flat.push?.inControls, flat.push);
  ok(`${tag} flat: Push says "${PUSH[LANG]}"`, flat.push?.text.includes(PUSH[LANG]), flat.push?.text);
  ok(`${tag} flat: Push is highlighted`, flat.push?.flat);
  if (touch) ok(`${tag} flat: Push controls are 44 px targets`, flat.push?.buttons.every((x) => x >= 44), flat.push?.buttons);
  ok(`${tag} flat: one line of hint`, flat.hint?.lines === 1, flat.hint);
  clear('flat', await overlap());
  await b.shot(`${tag}-1-flat`);
  await enlarged('1-flat');

  if (MODE === 'keyboard') {
    const ns = await tabTo('data-push-variable');
    ok(`${tag}: Tab reaches the variable picker`, ns > 0, ns);
    const before = await b.eval(`document.activeElement.value`);
    await b.key('w', 'KeyW', 87, 'w');
    await b.sleep(200);
    ok(`${tag}: typing w picks another variable`, before !== (await b.eval(`document.querySelector('[data-push-variable]').value`)));
    const nd = await tabTo('data-push-down');
    ok(`${tag}: Tab reaches Down with a visible focus`, nd > 0 && (await b.eval(`document.activeElement.matches(':focus-visible')`)), nd);
    await b.shot(`${tag}-1b-focus`);
    await b.key(' ', 'Space', 32, ' ');
    await b.sleep(300);
    const down = (await state()).nudges;
    ok(`${tag}: Space on Down pushes down`, down.length === 1 && down[0] === -1, down);
    await b.eval(`(()=>{R.getState().reset();R.getState().setTime(S.getState().model.meta.horizon);return 1})()`);
    await b.sleep(300);
    const nu = await tabTo('data-push-up');
    await b.key('Enter', 'Enter', 13, '\r');
    const up = (await state()).nudges;
    ok(`${tag}: Enter on Up pushes up`, nu > 0 && up.length === 1 && up[0] === 1, up);
  } else {
    await press('[data-push-up]');
  }
  await b.sleep(3000);
  const moving = await state();
  ok(`${tag} moving: the push started the run`, moving.nudges.length >= 1 && moving.playing, moving);
  ok(`${tag} moving: Push no longer highlighted, hint gone`, !moving.push?.flat && !moving.hint, moving);
  clear('moving', await overlap());
  await b.shot(`${tag}-2-moving`);
  await b.eval(`(()=>{R.getState().setPlaying(false);return 1})()`);
  await enlarged('2-moving');

  // Close the hint on a flat model, reload: it stays closed for that model, a new model shows it again.
  await b.eval(`(()=>{R.getState().reset();R.getState().setTime(S.getState().model.meta.horizon);return 1})()`);
  await b.sleep(400);
  ok(`${tag}: the hint is back after reset`, await b.eval(`!!document.querySelector('[data-flat-hint]')`));
  await press('[data-flat-hint-close]');
  await b.sleep(300);
  ok(`${tag}: the close button hides the hint`, !(await b.eval(`!!document.querySelector('[data-flat-hint]')`)));
  await b.go(BASE + '#/map');
  await b.sleep(1200);
  await boot();
  ok(`${tag}: reload opens the same model`, (await b.eval(`S.getState().docId`)) === id1);
  await toEnd();
  ok(`${tag}: after reload the hint stays closed`, !(await b.eval(`!!document.querySelector('[data-flat-hint]')`)));
  ok(`${tag}: after reload Push is still highlighted`, await b.eval(`document.querySelector('[data-push]')?.hasAttribute('data-flat')`));
  await draw();
  await toEnd();
  ok(`${tag}: a new model shows the hint again`, await b.eval(`!!document.querySelector('[data-flat-hint]')`));
  const errs = await b.eval(`__errs`);
  ok(`${tag}: no page errors`, errs.length === 0, errs);
}

await run.finish();
