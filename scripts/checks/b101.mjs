// B-101: a scenario's whole narrative shows on a phone. The narrative field grows with its text and shrinks
// again, a shortened variable name beside a scenario sparkline keeps its full name, and the desktop layout of
// the Futures step is unchanged.
// node scripts/checks/b101.mjs [--dev 4110] [--chrome 0]
import { launch, mod } from './cdp.mjs';

const run = await launch('b101');
const { ok } = run;
const STARTER = 'consultancy-2x2-windtunnel';
// Measured on main bc05316 (v0.23.5) at 1440x900: the first scenario's narrative field.
const MAIN_RECT = { x: 338.11, y: 193.5, w: 349.44, h: 60 };

// Exactly 400 characters of narrative per language.
const pad = (s) => (s.repeat(Math.ceil(400 / s.length))).slice(0, 399) + '.';
const TEXT = {
  en: pad('Clients ask for fixed outcomes instead of hours, and small teams with sharp tools win the bigger deals. '),
  nl: pad('Klanten vragen vaste resultaten in plaats van uren, en kleine teams met scherpe tools winnen grote opdrachten. '),
  fr: pad('Les clients demandent des résultats fixes plutôt que des heures, et les petites équipes gagnent les gros contrats. '),
};
const MORE = ' And then the market turns again, faster than anyone planned for.'.repeat(3);

async function futures(b, lang, w, h, touch) {
  await b.device(w, h, touch);
  await b.go(run.origin + '/');
  await b.eval(`(()=>{localStorage.setItem('fts-locale',JSON.stringify({state:{locale:'${lang}'},version:0}));return 1})()`);
  await b.go(`${run.origin}/?starter=${STARTER}`);
  await b.sleep(800);
  await b.eval(`(async()=>{window.__errs=[];addEventListener('error',e=>__errs.push(e.message));window.S=${mod('/src/store/useStudio.ts')}.useStudio;S.getState().setStep('futures');return 1})()`);
  await b.sleep(1200);
}

const FIELD = `document.querySelector('[data-help="scenario.quadrant"] textarea')`;
const measure = () => `(()=>{const e=${FIELD};const c=e.closest('[data-help]').getBoundingClientRect();const r=e.getBoundingClientRect();
  return {len:e.value.length,sh:e.scrollHeight,ch:e.clientHeight,h:Math.round(r.height*100)/100,inCard:r.bottom<=c.bottom+0.5}})()`;
const fits = (m) => m.sh <= m.ch + 1 && m.inCard;

for (const lang of ['en', 'nl', 'fr']) {
  const tag = `402 ${lang}`;
  const b = await run.open();
  await futures(b, lang, 402, 874, true);
  ok(`${tag}: the studio speaks ${lang}`, (await b.eval(`document.documentElement.lang`)) === lang);

  // Tap into the first narrative, replace its text with 400 characters.
  const p = await b.eval(`(()=>{const e=${FIELD};e.scrollIntoView({block:'start'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+5}})()`);
  await b.tap(p.x, p.y);
  await b.eval(`(()=>{const e=${FIELD};e.focus();e.select();return 1})()`);
  await b.type(TEXT[lang]);
  await b.sleep(200);
  const full = await b.eval(measure());
  ok(`${tag}: a 400-character narrative shows in full`, full.len === 400 && fits(full), full);
  await b.shot(`${lang}-402-400chars`);

  await b.eval(`(()=>{const e=${FIELD};e.setSelectionRange(e.value.length,e.value.length);return 1})()`);
  await b.type(MORE);
  await b.sleep(200);
  const grown = await b.eval(measure());
  ok(`${tag}: the field grows as text is added`, grown.h > full.h && fits(grown), { before: full.h, after: grown });

  await b.eval(`(()=>{const e=${FIELD};e.select();return 1})()`);
  await b.type('A short future.');
  await b.sleep(200);
  const shrunk = await b.eval(measure());
  ok(`${tag}: the field shrinks when text is removed`, shrunk.h < full.h && fits(shrunk), { before: full.h, after: shrunk });

  // Saved on blur, the field is drawn anew from the model: it fits its 400 characters from the start.
  await b.eval(`(()=>{const e=${FIELD};e.select();return 1})()`);
  await b.type(TEXT[lang]);
  await b.eval(`(()=>{${FIELD}.blur();return 1})()`);
  await b.sleep(400);
  const saved = await b.eval(measure());
  const stored = await b.eval(`S.getState().model.scenarioMatrix.scenarios.q1.narrative.length`);
  ok(`${tag}: a saved 400-character narrative shows in full`, stored === 400 && saved.len === 400 && fits(saved), { stored, saved });

  // A shortened variable name beside a sparkline: full name as accessible name, and shown in full on tap.
  const row = await b.eval(`(()=>{const s=[...document.querySelectorAll('[data-help="scenario.quadrant"] button > span:first-child')].find(e=>e.scrollWidth>e.clientWidth+1);
    if(!s)return null;const btn=s.closest('button');btn.scrollIntoView({block:'center'});const r=btn.getBoundingClientRect();
    const label=S.getState().model.factors.find(f=>f.label.startsWith(s.textContent))?.label??s.textContent;
    return {label,shown:s.textContent,name:btn.getAttribute('aria-label')??btn.textContent,x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  ok(`${tag}: a sparkline row has a shortened variable name`, !!row, row);
  if (row) {
    ok(`${tag}: its accessible name holds the full name "${row.label}"`, row.name.includes(row.label), row.name);
    await b.tap(row.x, row.y);
    await b.sleep(500);
    const shown = await b.eval(`(()=>{const d=document.querySelector('[role=dialog]');if(!d)return null;
      const all=[...d.querySelectorAll('*')].filter(x=>x.children.length===0&&x.textContent.trim()===${JSON.stringify(row.label)}).map(e=>{const r=e.getBoundingClientRect();
        return {tag:e.tagName,whole:e.scrollWidth<=e.clientWidth+1,inView:r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}});
      return {dialog:true,found:all.length>0,whole:all.some(x=>x.whole&&x.inView),inView:all.some(x=>x.inView),all}})()`);
    ok(`${tag}: a tap shows the full name`, shown?.found && shown.whole && shown.inView, shown);
    await b.shot(`${lang}-402-tap-name`);
  }
  const errs = await b.eval(`__errs`);
  ok(`${tag}: no page errors`, errs.length === 0, errs);
}

// Desktop: the first starter scenario's narrative field keeps main's rect.
{
  const b = await run.open();
  await futures(b, 'en', 1440, 900, false);
  const r = await b.eval(`(()=>{const q=${FIELD}.getBoundingClientRect();return {x:q.x,y:q.y,w:q.width,h:q.height}})()`);
  const same = ['x', 'y', 'w', 'h'].every((k) => Math.abs(r[k] - MAIN_RECT[k]) <= 0.5);
  ok(`1440 en: the starter narrative field keeps main's rect`, same, { now: r, main: MAIN_RECT });
  await b.shot('en-1440');
}

await run.finish();
