// B-109: chart end labels get room before they are shortened (iPad, enlarged desktop chart), and a label that is
// still shortened shows its full name and reading on tap, keyboard focus and hover.
// node scripts/checks/b109.mjs [--dev 4110] [--chrome 0] [--safari 4455 --udid <iPad sim UDID>]
// Without --safari, line 5 only checks that the real iPad Safari screenshot from an earlier run is there.
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arg, launch, mod } from './cdp.mjs';

const run = await launch('b109');
const { ok } = run;
const READING = { en: 'As today', nl: 'Zoals vandaag', fr: 'Comme aujourd’hui' };
const LONG = 'Adoptiegraad van generatieve artificiële intelligentie in Vlaamse kleine en middelgrote ondernemingen';

// One tab per configuration: locale set before the page loads, so a starter opens in that language.
async function page(lang, w, h, touch, starter) {
  const b = await run.open();
  await b.device(w, h, touch);
  await b.go(`${run.origin}/#/map`);
  await b.eval(`localStorage.setItem('fts-locale',JSON.stringify({state:{locale:'${lang}'},version:0}))`);
  // A query string makes this a real navigation; a hash-only change would not reload into the new locale.
  await b.go(`${run.origin}/?${starter ? `starter=${starter}` : 'b109'}#/map`);
  await b.sleep(800);
  await b.eval(`(async()=>{window.__errs=[];addEventListener('error',e=>__errs.push(e.message));window.S=${mod('/src/store/useStudio.ts')}.useStudio;window.R=${mod('/src/store/useRun.ts')}.useRun;window.P=${mod('/src/lib/preferences.ts')}.usePreferences;return 1})()`);
  return b;
}
const draw = (b, name = 'Word of mouth') =>
  b.eval(`(()=>{const st=S.getState();st.newModel();const a=st.addFactor({x:300,y:250},'Users');const c=st.addFactor({x:650,y:250},${JSON.stringify(name)});st.addLink(a,c);st.addLink(c,a);st.select(null);return 1})()`);
const toEnd = async (b) => {
  await b.eval(`(()=>{const r=R.getState();r.setOpen(true);r.setTime(S.getState().model.meta.horizon);return 1})()`);
  await b.sleep(800);
};
// Every end label in the chart: its lines, its rect, and the chart's SVG rect.
const labels = (b, scope = 'section[data-ui]') =>
  b.eval(`(()=>{const svg=document.querySelector('${scope} svg[role=img]');const s=svg.getBoundingClientRect();const R=q=>({x:Math.round(q.x),y:Math.round(q.y),r:Math.round(q.right),b:Math.round(q.bottom)});
    return {svg:R(s),w:Math.round(s.width),h:Math.round(s.height),labels:[...svg.querySelectorAll('[data-line] text')].map(t=>{const lines=[...t.children].map(c=>c.textContent);
      const q=t.getBoundingClientRect();return {name:S.getState().model.factors.find(f=>f.id===t.closest('[data-line]').dataset.line).label,lines,text:lines.join(' ').replace(/\\s+/g,' ').trim(),short:t.hasAttribute('data-short'),rect:R(q),inside:q.left>=s.left&&q.right<=s.right&&q.top>=s.top&&q.bottom<=s.bottom}})}})()`);
const byName = (m, name) => m.labels.find((l) => l.name === name);

// (1) iPad portrait, Automatic range: Word of mouth and its reading are whole and inside the chart. On main (v0.23.5)
// the one-line label ran past the SVG's right edge at 804: NL ended at 811 ("Zoals vandaa"), FR at 835.
for (const lang of ['en', 'nl', 'fr']) {
  const b = await page(lang, 820, 1180, true);
  await draw(b);
  await toEnd(b);
  const m = await labels(b);
  const wom = byName(m, 'Word of mouth');
  ok(`1 820 touch ${lang}: Word of mouth end label and reading lie inside the chart`, wom?.inside && !wom.short && wom.text === `Word of mouth ${READING[lang]}`, { svg: m.svg, wom });
  ok(`1 820 touch ${lang}: every end label lies inside the chart`, m.labels.length === 2 && m.labels.every((l) => l.inside && !l.short), m.labels.map((l) => [l.text, l.rect.r]));
  await b.shot(`1-820-${lang}`);
}

// (2) 1280x800, the enlarged Dutch agency chart: "Werkdruk van het team" in full. Main showed "Werkdruk van he…".
{
  const b = await page('nl', 1280, 800, false, 'agency-growth-burnout');
  await toEnd(b);
  await b.eval(`(()=>{document.querySelector('[data-enlarge]').click();return 1})()`);
  await b.sleep(700);
  const m = await labels(b, '[role=dialog]');
  const work = byName(m, 'Werkdruk van het team');
  ok('2 1280 nl enlarged: "Werkdruk van het team" is readable in full', work?.inside && !work.short && work.lines.join(' ').includes('Werkdruk van het team'), work);
  ok('2 1280 nl enlarged: no end label is shortened or cut off', m.labels.length > 0 && m.labels.every((l) => l.inside && !l.short && !l.text.includes('…')), m.labels.map((l) => l.text));
  ok('2 1280 nl enlarged: the chart is still open', await b.eval(`!!document.querySelector('[role=dialog] svg[role=img]')`));
  await b.shot('2-1280-nl-enlarged');
}

// (3) A name too long for any room is shortened; its full name and reading come up on tap, focus and hover.
const tipOf = (b) =>
  b.eval(`(()=>{const t=document.querySelector('[data-end-label-tip]');if(!t)return null;const q=t.getBoundingClientRect();return {text:t.textContent,visible:q.width>0&&q.height>0&&q.left>=0&&q.right<=innerWidth&&q.top>=0&&q.bottom<=innerHeight}})()`);
const buttonOf = (b) =>
  b.eval(`(()=>{const e=document.querySelector('[data-end-label-button]');if(!e)return null;const q=e.getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2,name:e.getAttribute('aria-label'),w:Math.round(q.width),h:Math.round(q.height)}})()`);
const full = `${LONG} ${READING.nl}`;
const expectTip = (name, tip) => ok(name, tip?.visible && tip.text === full, tip);
{
  const b = await page('nl', 820, 1180, true);
  await draw(b, LONG);
  await toEnd(b);
  const m = await labels(b);
  const long = byName(m, LONG);
  ok('3 820 touch: a name too long for the room is shortened and stays inside the chart', long?.short && long.inside && long.text.includes('…') && long.text.endsWith(READING.nl), long);
  const btn = await buttonOf(b);
  ok('3 820 touch: the shortened label is one button named with its full name and reading', btn?.name === full, btn);
  ok('3 nothing is open before the tap', !(await tipOf(b)));
  await b.tap(btn.x, btn.y);
  expectTip('3 820 touch: tap shows the full name and reading', await tipOf(b));
  await b.shot('3-820-tap');
  await b.tap(btn.x - 300, btn.y - 300);
  ok('3 820 touch: a tap elsewhere closes it', !(await tipOf(b)));
}
for (const range of ['auto', 'fit']) {
  const b = await page('nl', 1440, 900, false);
  await draw(b, LONG);
  await b.eval(`(()=>{P.getState().setChartRange('${range}');return 1})()`);
  await toEnd(b);
  const m = await labels(b);
  const long = byName(m, LONG);
  const btn = await buttonOf(b);
  const want = range === 'auto' ? full : LONG;
  ok(`3 1440 ${range}: the long name is shortened, inside the chart, with one button named in full`, long?.short && long.inside && btn?.name === want, { long, btn });
  await b.mouse('mouseMoved', btn.x, btn.y, { buttons: 0 });
  await b.sleep(300);
  const hover = await tipOf(b);
  ok(`3 1440 ${range}: hover shows the full name${range === 'auto' ? ' and reading' : ''}`, hover?.visible && hover.text === want, hover);
  await b.mouse('mouseMoved', 5, 5, { buttons: 0 });
  await b.sleep(300);
  ok(`3 1440 ${range}: moving away closes it`, !(await tipOf(b)));
  await b.eval(`(()=>{document.activeElement?.blur();return 1})()`);
  let n = 0;
  for (let i = 1; i <= 150 && !n; i++) {
    await b.key('Tab', 'Tab', 9);
    if (await b.eval(`document.activeElement?.hasAttribute('data-end-label-button')`)) n = i;
  }
  const focus = await tipOf(b);
  ok(`3 1440 ${range}: Tab reaches the label and focus shows the full name${range === 'auto' ? ' and reading' : ''}`, n > 0 && focus?.visible && focus.text === want && (await b.eval(`document.activeElement.matches(':focus-visible')`)), { tabs: n, focus });
  await b.shot(`3-1440-${range}-focus`);
  await b.key('Escape', 'Escape', 27);
  ok(`3 1440 ${range}: Escape closes it`, !(await tipOf(b)));
}

// (4) 1440x900, the agency starter in English, not enlarged: the SVG and every end label keep main's rects.
{
  // Measured on main bc05316 with the real web fonts (a worktree with a symlinked node_modules serves none).
  const MAIN = {
    svg: { x: 256, y: 670, r: 1120, b: 840 },
    'Team workload': { x: 976, y: 718, r: 1078 },
    'Service quality': { x: 976, y: 742, r: 1096 },
    'Active clients': { x: 976, y: 730, r: 1070 },
  };
  const b = await page('en', 1440, 900, false, 'agency-growth-burnout');
  await toEnd(b);
  const m = await labels(b);
  ok('4 1440 en agency: the chart keeps main\'s rect', JSON.stringify(m.svg) === JSON.stringify(MAIN.svg), m.svg);
  for (const name of ['Team workload', 'Service quality', 'Active clients']) {
    const l = byName(m, name);
    const want = MAIN[name];
    ok(`4 1440 en agency: "${name}" keeps main's rect, on one line`, l && l.lines.length === 1 && l.rect.x === want.x && l.rect.y === want.y && l.rect.r === want.r, l?.rect);
  }
  await b.shot('4-1440-en-agency');
  const errs = await b.eval('__errs');
  ok('no page errors', errs.length === 0, errs);
}

// (5) Real iPad Safari on the iPad Air 11-inch sim, portrait, over safaridriver.
const SAFARI = arg('safari', 'SAFARI_PORT', '');
const UDID = arg('udid', 'SIM_UDID', 'EAA1A812-BD7F-4695-8FA5-54E4B204ACAD');
const shot5 = join(run.shots, '5-ipad-safari-nl.png');
if (SAFARI) {
  const wd = `http://localhost:${SAFARI}`;
  const call = async (method, path, body) => (await (await fetch(wd + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json()).value;
  const session = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': UDID } } });
  const sid = session.sessionId;
  const host = run.origin.replace('localhost', '127.0.0.1');
  const js = (script) => call('POST', `/session/${sid}/execute/async`, { script: `const done=arguments[arguments.length-1];(async()=>{${script}})().then(done,e=>done('ERR '+e.message))`, args: [] });
  try {
    await call('POST', `/session/${sid}/url`, { url: `${host}/#/map` });
    await js(`localStorage.setItem('fts-locale',JSON.stringify({state:{locale:'nl'},version:0}));return 1`);
    await call('POST', `/session/${sid}/url`, { url: `${host}/?b109=${Date.now()}#/map` });
    await new Promise((r) => setTimeout(r, 2500));
    const m = await js(`const S=${mod('/src/store/useStudio.ts')}.useStudio;const R=${mod('/src/store/useRun.ts')}.useRun;
      const st=S.getState();st.newModel();const a=st.addFactor({x:300,y:250},'Users');const c=st.addFactor({x:650,y:250},'Word of mouth');st.addLink(a,c);st.addLink(c,a);st.select(null);
      R.getState().setOpen(true);await new Promise(r=>setTimeout(r,1200));R.getState().setTime(S.getState().model.meta.horizon);await new Promise(r=>setTimeout(r,1200));
      const svg=document.querySelector('section[data-ui] svg[role=img]');svg.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,500));const s=svg.getBoundingClientRect();
      return {portrait:innerHeight>innerWidth,w:innerWidth,labels:[...svg.querySelectorAll('[data-line] text')].map(t=>{const q=t.getBoundingClientRect();return {text:[...t.children].map(c=>c.textContent).join(' ').replace(/\\s+/g,' ').trim(),inside:q.left>=s.left&&q.right<=s.right&&q.top>=s.top&&q.bottom<=s.bottom}})}`);
    const png = await call('GET', `/session/${sid}/screenshot`);
    writeFileSync(shot5, Buffer.from(png, 'base64'));
    const wom = m?.labels?.find((l) => l.text.startsWith('Word of mouth'));
    ok('5 iPad Safari portrait nl: Word of mouth and its reading lie inside the chart', m?.portrait && wom?.inside && wom.text === `Word of mouth ${READING.nl}`, m);
  } finally {
    await call('DELETE', `/session/${sid}`);
  }
}
ok('5 iPad Safari portrait: screenshot of the chart in notes/checks/b109/', existsSync(shot5), shot5);

await run.finish();
