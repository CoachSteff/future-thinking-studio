// B-105: the simulation panel's Enlarge control is easy to find, opens the large chart, and Back or Escape
// return focus to it. Since B-131 it is an icon button (44 px on touch) named Enlarge in its aria-label and tooltip.
// node scripts/checks/b105.mjs [--dev 4110] [--chrome 0]
import { launch, mod } from './cdp.mjs';

const run = await launch('b105');
const { ok } = run;
const BASE = `${run.origin}/`;
const ENLARGE = { en: 'Enlarge', nl: 'Vergroten', fr: 'Agrandir' };
// [lang, width, height, touch, how the dialog is closed]
const CONFIGS = [
  ['en', 1440, 900, 0, 'back'], ['nl', 1440, 900, 0, 'esc'], ['fr', 1440, 900, 0, 'back'],
  ['en', 820, 1180, 1, 'back'], ['fr', 820, 1180, 1, 'esc'], ['nl', 1180, 820, 1, 'back'],
];
const FIND = `document.querySelector('[data-enlarge]')`;

for (const [LANG, w, h, touch, how] of CONFIGS) {
  const tag = `${LANG}-${w}x${h}`;
  const b = await run.open();
  await b.device(w, h, !!touch);
  await b.go(BASE + '#/map');
  await b.sleep(1500);
  await b.eval(`(async()=>{window.__errs=[];addEventListener('error',e=>__errs.push(e.message));window.S=${mod('/src/store/useStudio.ts')}.useStudio;window.R=${mod('/src/store/useRun.ts')}.useRun;window.L=${mod('/src/i18n/locale.ts')};return 1})()`);
  await b.eval(`(()=>{const s=L.useLocale??L.useLocaleStore; if(s?.getState?.().setLocale) s.getState().setLocale('${LANG}'); return 1})()`);
  await b.eval(`(()=>{const st=S.getState();st.newModel();const a=st.addFactor({x:300,y:250},'Users');const c=st.addFactor({x:650,y:250},'Word of mouth');st.addLink(a,c);st.addLink(c,a);st.select(null);return 1})()`);
  await b.sleep(400);
  await b.eval(`(()=>{const r=R.getState();r.setOpen(true);r.setPlaying(false);return 1})()`);
  await b.sleep(800);
  const m = await b.eval(`(()=>{const el=${FIND};if(!el)return null;const r=el.getBoundingClientRect();const cs=getComputedStyle(el);
    return {x:r.x+r.width/2,y:r.y+r.height/2,w:Math.round(r.width),h:Math.round(r.height),inViewport:r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&r.right<=innerWidth,
    visible:cs.visibility!=='hidden'&&cs.display!=='none'&&r.width>0,text:el.innerText.trim(),icon:!!el.querySelector('svg'),title:el.title,aria:el.getAttribute('aria-label')}})()`);
  ok(`${tag}: Enlarge is visible in the viewport`, m?.visible && m?.inViewport, m);
  ok(`${tag}: Enlarge is an icon button without visible text`, m?.icon && m?.text === '', m && { icon: m.icon, text: m.text });
  ok(`${tag}: its accessible name says "${ENLARGE[LANG]}"`, m?.aria?.toLowerCase().includes(ENLARGE[LANG].toLowerCase()), m?.aria);
  ok(`${tag}: its tooltip matches the name`, !!m?.title && m.title === m.aria, m?.title);
  if (touch) ok(`${tag}: Enlarge is a 44 px target`, m?.w >= 44 && m?.h >= 44, m && [m.w, m.h]);
  await b.shot(`${tag}-panel`);
  if (!m) { b.close(); continue; }

  if (touch) await b.tap(m.x, m.y);
  else await b.click(m.x, m.y);
  await b.sleep(700);
  const dialog = () =>
    b.eval(`(()=>{const d=document.querySelector('[role=dialog][aria-modal]');const back=d?.querySelector('[data-shrink]');return {open:!!d,back:back?{text:back.innerText.trim(),aria:back.getAttribute('aria-label')}:null}})()`);
  const opened = await dialog();
  ok(`${tag}: Enlarge opens the large chart`, opened.open, opened);
  ok(`${tag}: the large chart has a labelled Back button`, !!opened.back?.text, opened.back);
  await b.shot(`${tag}-open`);
  if (how === 'esc') {
    await b.key('Escape', 'Escape', 27);
  } else {
    const back = await b.eval(`(()=>{const q=document.querySelector('[role=dialog] [data-shrink]').getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2}})()`);
    if (touch) await b.tap(back.x, back.y);
    else await b.click(back.x, back.y);
  }
  await b.sleep(500);
  ok(`${tag}: ${how === 'esc' ? 'Escape' : 'Back'} closes the large chart`, !(await dialog()).open);
  ok(`${tag}: focus returns to Enlarge`, await b.eval(`document.activeElement===${FIND}`));
  const errs = await b.eval('__errs');
  ok(`${tag}: no page errors`, errs.length === 0, errs);
}

await run.finish();
