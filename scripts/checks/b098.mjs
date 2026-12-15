// B-098: in phone landscape (a short viewport) the help no longer fills the screen on Wind tunnel and Presentation.
// At 750x338 (touch, DPR 3) a whole strategy card and at least 200x100 px of the presentation's diagram show
// without scrolling, the help is folded but opens to its full text in one tap, and at 1440x900 and 820x1180 the
// help panel sits exactly where it did on main.
// node scripts/checks/b098.mjs [--dev 4110] [--chrome 0]      MEASURE=1 prints the help rects instead of checking
// Real Mobile Safari as well: boot an iPhone sim, turn it to landscape (Device Hub, Controls > Rotate Left), start
// `safaridriver --port 4451` and add `--safari 4451 --sim <udid>`; its screenshots land beside the others.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { arg, launch, mod } from './cdp.mjs';

const run = await launch('b098');
const { ok } = run;
const STARTER = `${run.origin}/?starter=consultancy-2x2-windtunnel`;
const S = `${mod('/src/store/useStudio.ts')}.useStudio`;
const I = mod('/src/i18n/index.ts');
const LANGS = ['en', 'nl', 'fr'];
const MEASURE = !!process.env.MEASURE;
// The help panel's rect [x, y, width, height] on main bc05316 (v0.23.5), per size, step and language.
const MAIN = {
  '1440x900': {
    stress: { en: [1121, 97, 319, 803], nl: [1121, 97, 319, 803], fr: [1121, 97, 319, 803] },
    present: { en: [240, 789, 1200, 112], nl: [240, 789, 1200, 112], fr: [240, 769, 1200, 131] },
  },
  '820x1180': {
    stress: { en: [240, 1078, 580, 103], nl: [240, 1078, 580, 103], fr: [240, 1058, 580, 122] },
    present: { en: [240, 1010, 580, 170], nl: [240, 991, 580, 190], fr: [240, 991, 580, 190] },
  },
};
// The help box's height at 750x338 on main: Wind tunnel 103 px under the content, Presentation 151 px.
const MAIN_PHONE = { stress: 103, present: 151 };

async function open(lang, step, w, h, touch, dpr) {
  const p = await run.open();
  await p.device(w, h, touch);
  await p.send('Emulation.setDeviceMetricsOverride', {
    width: w, height: h, deviceScaleFactor: dpr, mobile: touch,
    screenOrientation: { type: w > h ? 'landscapePrimary' : 'portraitPrimary', angle: w > h ? 90 : 0 },
  });
  await p.go(`${run.origin}/`);
  await p.eval(`localStorage.setItem('fts-locale', JSON.stringify({state:{locale:'${lang}'},version:0}))`);
  await p.go(STARTER);
  await p.eval(`(async()=>{${S}.setState({step:'${step}'});return 1})()`);
  await p.sleep(1000);
  return p;
}
const rect = (p, sel) =>
  p.eval(`(()=>{const e=document.querySelector('${sel}');if(!e)return null;const q=e.getBoundingClientRect();return [q.x,q.y,q.width,q.height].map(Math.round)})()`);
// Nothing on the page or in any panel has been scrolled.
const unscrolled = (p) =>
  p.eval(`scrollX===0&&scrollY===0&&[...document.querySelectorAll('*')].every(e=>e.scrollTop===0&&e.scrollLeft===0)`);

const measured = {};
for (const [size, w, h, touch, dpr] of [['1440x900', 1440, 900, false, 1], ['820x1180', 820, 1180, true, 2]]) {
  for (const step of ['stress', 'present']) {
    for (const lang of LANGS) {
      const p = await open(lang, step, w, h, touch, dpr);
      const r = await rect(p, '[data-help-box]');
      ((measured[size] ??= {})[step] ??= {})[lang] = r;
      if (!MEASURE) ok(`${size} ${step} ${lang}: help panel rect equals main's`, JSON.stringify(r) === JSON.stringify(MAIN[size][step][lang]), { now: r, main: MAIN[size][step][lang] });
      await p.shot(`${size}-${step}-${lang}`);
    }
  }
}
if (MEASURE) {
  console.log(JSON.stringify(measured));
  await run.finish();
}

for (const lang of LANGS) {
  const expected = (key) => `(async()=>${I}.translate('${lang}','${key}'))()`;

  // Wind tunnel
  let p = await open(lang, 'stress', 750, 338, true, 3);
  await p.shot(`phone-stress-${lang}-1-folded`);
  const cards = await p.eval(`(()=>[...document.querySelectorAll('[data-strategy-card], [data-help="item.strategy"].flex-col')].map(e=>{const q=e.getBoundingClientRect();
    const hit=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return {r:[q.x,q.y,q.width,q.height].map(Math.round),inView:q.left>=0&&q.top>=0&&q.right<=innerWidth&&q.bottom<=innerHeight,onTop:!!hit&&e.contains(hit)}}))()`);
  const still = await unscrolled(p);
  ok(`phone ${lang} wind tunnel: a whole strategy card is in view without scrolling`, still && cards.some((c) => c.inView && c.onTop), { unscrolled: still, cards });
  let box = await rect(p, '[data-help-box]');
  ok(`phone ${lang} wind tunnel: the help is folded or shorter than main's ${MAIN_PHONE.stress} px`, !box || box[3] < MAIN_PHONE.stress, box);
  let toggle = await p.eval(`(()=>{const b=document.querySelector('[data-collapsed-panel] button[aria-expanded=false]');if(!b)return null;const q=b.getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2,w:q.width,h:q.height}})()`);
  ok(`phone ${lang} wind tunnel: a help toggle of at least 44 px`, toggle && toggle.w >= 44 && toggle.h >= 44, toggle);
  if (toggle) await p.tap(toggle.x, toggle.y);
  await p.sleep(400);
  let full = await p.eval(`(async()=>{const e=document.querySelector('[data-help-box]');if(!e)return null;const want=await ${expected('help.step.stress')};const q=e.getBoundingClientRect();
    return {full:e.querySelector('p:nth-of-type(2)').innerText.trim()===want.trim(),unclipped:e.scrollHeight<=e.clientHeight+1,inView:q.top>=0&&q.bottom<=innerHeight+1,h:Math.round(q.height)}})()`);
  ok(`phone ${lang} wind tunnel: one tap opens the full help`, !!toggle && full?.full && full.unclipped && full.inView, full);
  await p.shot(`phone-stress-${lang}-2-open`);

  // Presentation
  p = await open(lang, 'present', 750, 338, true, 3);
  await p.shot(`phone-present-${lang}-1-folded`);
  const slide = await p.eval(`(()=>{const e=document.querySelector('[data-present-slide]');const q=e.getBoundingClientRect();const w=Math.min(q.right,innerWidth)-Math.max(q.left,0),h=Math.min(q.bottom,innerHeight)-Math.max(q.top,0);
    const cards=[...e.querySelectorAll('[data-factor-id]')].filter(c=>{const r=c.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>0&&r.left>=Math.max(q.left,0)&&r.top>=Math.max(q.top,0)&&r.right<=Math.min(q.right,innerWidth)&&r.bottom<=Math.min(q.bottom,innerHeight)&&!!hit&&c.contains(hit)}).length;
    return {r:[q.x,q.y,q.width,q.height].map(Math.round),visible:[Math.round(w),Math.round(h)],cardsInView:cards}})()`);
  const still2 = await unscrolled(p);
  ok(`phone ${lang} presentation: at least 200x100 px of the diagram in view without scrolling`, still2 && slide.visible[0] >= 200 && slide.visible[1] >= 100 && slide.cardsInView > 0, { unscrolled: still2, ...slide });
  const nav = await p.eval(`(async()=>{const inView=e=>{if(!e)return false;const q=e.getBoundingClientRect();return q.top>=0&&q.left>=0&&q.bottom<=innerHeight&&q.right<=innerWidth};
    const by=async k=>document.querySelector('[aria-label="'+(await ${I}.translate('${lang}',k))+'"]');
    return {prev:inView(await by('present.prev')),next:inView(await by('present.next')),export:inView(document.querySelector('[data-present-export]'))}})()`);
  ok(`phone ${lang} presentation: previous, next and export are in view`, nav.prev && nav.next && nav.export, nav);
  const ex = await p.eval(`(()=>{const q=document.querySelector('[data-present-export]').getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2}})()`);
  await p.tap(ex.x, ex.y);
  await p.sleep(400);
  const items = await p.eval(`[...document.querySelectorAll('[data-present-export-item]')].map(e=>{const q=e.getBoundingClientRect();const hit=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return q.top>=0&&q.bottom<=innerHeight&&!!hit&&e.contains(hit)})`);
  ok(`phone ${lang} presentation: every export menu item shows and can be tapped`, items.length === 4 && items.every(Boolean), items);
  await p.shot(`phone-present-${lang}-export`);
  await p.key('Escape', 'Escape', 27);
  await p.sleep(300);
  box = await rect(p, '[data-help-box]');
  ok(`phone ${lang} presentation: the help is folded or shorter than main's ${MAIN_PHONE.present} px`, !box || box[3] < MAIN_PHONE.present, box);
  toggle = await p.eval(`(()=>{const b=document.querySelector('[data-help-box] button[aria-expanded=false]');if(!b)return null;const q=b.getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2,w:q.width,h:q.height,inView:q.top>=0&&q.bottom<=innerHeight}})()`);
  ok(`phone ${lang} presentation: a help toggle of at least 44 px in view`, toggle && toggle.w >= 44 && toggle.h >= 44 && toggle.inView, toggle);
  if (toggle) await p.tap(toggle.x, toggle.y);
  await p.sleep(400);
  full = await p.eval(`(async()=>{const e=document.querySelector('[data-help-box]');if(!e)return null;const want=await ${expected('help.step.present')};const hint=await ${expected('present.keys')};
    const ps=[...e.querySelectorAll('p')].map(x=>x.innerText.trim());return {full:ps.includes(want.trim())&&ps.includes(hint.trim()),unclipped:e.scrollHeight<=e.clientHeight+1,h:Math.round(e.getBoundingClientRect().height)}})()`);
  ok(`phone ${lang} presentation: one tap opens the full help`, !!toggle && full?.full && full.unclipped, full);
  await p.shot(`phone-present-${lang}-2-open`);
}

// Real Mobile Safari on the iPhone simulator, in landscape. WebDriver taps give no click there (agent-notes B-007),
// so the toggle is clicked in the page.
const SAFARI = arg('safari', 'SAFARI_PORT', '');
const SIM = arg('sim', 'SIM_UDID', '');
if (SAFARI && SIM) {
  const B = `http://127.0.0.1:${SAFARI}`;
  const req = async (m, path, body) => {
    const r = await (await fetch(B + path, { method: m, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json();
    if (r.value?.error) throw new Error(JSON.stringify(r.value));
    return r.value;
  };
  const { sessionId: id } = await req('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': SIM } } });
  const js = (script) => req('POST', `/session/${id}/execute/async`, { script: `const done=arguments[arguments.length-1];(async()=>{${script}})().then(done,e=>done({error:String(e)}))`, args: [] });
  const shot = async (name) => {
    writeFileSync(`${run.shots}/safari-${name}.png`, Buffer.from(await req('GET', `/session/${id}/screenshot`), 'base64'));
    execFileSync('xcrun', ['simctl', 'io', SIM, 'screenshot', `${run.shots}/safari-${name}-device.png`], { stdio: 'ignore' });
  };
  const origin = `http://localhost:${run.dev}`;
  try {
    for (const lang of LANGS) {
      await req('POST', `/session/${id}/url`, { url: `${origin}/` });
      await new Promise((r) => setTimeout(r, 1500));
      await js(`localStorage.setItem('fts-locale', JSON.stringify({state:{locale:'${lang}'},version:0}));return 1`);
      await req('POST', `/session/${id}/url`, { url: STARTER.replace(run.origin, origin) });
      await new Promise((r) => setTimeout(r, 2500));
      for (const step of ['stress', 'present']) {
        await js(`${S}.setState({step:'${step}'});await new Promise(r=>setTimeout(r,1500));return 1`);
        const m = await js(`const vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
          const inView=e=>{const q=e.getBoundingClientRect();return q.left>=0&&q.top>=0&&q.right<=vw&&q.bottom<=vh};
          const sl=document.querySelector('[data-present-slide]')?.getBoundingClientRect();
          return {viewport:[vw,vh],landscape:vw>vh,card:[...document.querySelectorAll('[data-help="item.strategy"].flex-col')].some(inView),
            slide:sl?[Math.round(Math.min(sl.right,vw)-Math.max(sl.left,0)),Math.round(Math.min(sl.bottom,vh)-Math.max(sl.top,0))]:null,
            factors:[...document.querySelectorAll('[data-present-slide] [data-factor-id]')].filter(inView).length,
            help:document.querySelector('[data-help-box]')?Math.round(document.querySelector('[data-help-box]').getBoundingClientRect().height):0}`);
        await shot(`${step}-${lang}-folded`);
        await js(`(document.querySelector('[data-help-box] button[aria-expanded=false]')??document.querySelector('[data-collapsed-panel] button')).click();await new Promise(r=>setTimeout(r,600));return 1`);
        const key = step === 'stress' ? 'help.step.stress' : 'help.step.present';
        const open = await js(`const e=document.querySelector('[data-help-box]');const want=(await ${I}.translate('${lang}','${key}')).trim();
          return {full:!!e&&[...e.querySelectorAll('p')].some(p=>p.innerText.trim()===want),unclipped:!!e&&e.scrollHeight<=e.clientHeight+1}`);
        await shot(`${step}-${lang}-open`);
        if (step === 'stress') ok(`safari ${lang} wind tunnel: a whole strategy card is in view in landscape`, m.landscape && m.card, m);
        else ok(`safari ${lang} presentation: at least 200x100 px of the diagram in view in landscape`, m.landscape && m.slide?.[0] >= 200 && m.slide?.[1] >= 100 && m.factors > 0, m);
        ok(`safari ${lang} ${step}: the help is folded or shorter, and one click opens its full text`, m.help < MAIN_PHONE[step] && open.full && open.unclipped, { folded: m.help, ...open });
      }
    }
  } finally {
    await req('DELETE', `/session/${id}`).catch(() => {});
  }
} else console.log('SKIP real Mobile Safari: pass --safari <safaridriver port> --sim <iPhone sim udid>');

await run.finish();
