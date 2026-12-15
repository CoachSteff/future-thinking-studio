// B-100, real Mobile Safari: one starter's map after fit on an iPhone sim in landscape, via safaridriver.
// Boot the sim, rotate it in Device Hub (Controls > Rotate Left, Device Hub frontmost), start
// `safaridriver -p 4453 &` in the same shell, then: node scripts/checks/b100-safari.mjs <udid> [starter] [devPort]
// Prints the toolbar rect and the cards under it (expect hits: []); the screenshot goes to notes/checks/b100/.
import { mkdirSync, writeFileSync } from 'node:fs';
const B = 'http://127.0.0.1:4453';
const OUT = new URL('../../notes/checks/b100/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const req = async (m, path, body) => { const r = await (await fetch(B + path, { method: m, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json(); if (r.value?.error) throw new Error(JSON.stringify(r.value)); return r.value; };
const s = await req('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': process.argv[2] } } });
const id = s.sessionId;
const js = (script) => req('POST', `/session/${id}/execute/async`, { script: `const done=arguments[arguments.length-1]; (async()=>{${script}})().then(done, e=>done('ERR '+e))`, args: [] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const starter = process.argv[3] ?? 'feast-famine-freelancer';
try {
  await req('POST', `/session/${id}/url`, { url: `http://localhost:${process.argv[4] ?? 4110}/?starter=${starter}#/map` });
  await sleep(3000);
  const S = `(await import(performance.getEntriesByType('resource').map(e=>e.name).find(n=>n.includes('/src/store/useStudio.ts')))).useStudio`;
  await js(`const u=${S}; u.setState({step:'map'}); return 1;`);
  await sleep(1500);
  // Fit as the Fit button does, after the step settled at this viewport.
  await js(`document.querySelector('[data-zoom-bar] button:nth-of-type(3)').click(); return 1;`);
  await sleep(800);
  const m = await js(`const area=document.querySelector('[data-canvas-area]');const t=document.querySelector('[data-map-tools]').getBoundingClientRect();
    const cards=[...area.querySelectorAll('[data-factor-id],[data-note-id]')];
    return {ua:navigator.userAgent.slice(0,80),vw:document.documentElement.clientWidth,vh:document.documentElement.clientHeight,
      tools:[t.left,t.top,t.right,t.bottom].map(Math.round),cards:cards.length,tr:area.querySelector('.origin-top-left').style.transform,
      hits:cards.filter(e=>{const c=e.getBoundingClientRect();return c.right>t.left&&c.left<t.right&&c.bottom>t.top&&c.top<t.bottom}).map(e=>e.dataset.factorId??e.dataset.noteId)};`);
  console.log(JSON.stringify(m));
  writeFileSync(OUT + `safari-iphone-air-landscape-${starter}.png`, Buffer.from(await req('GET', `/session/${id}/screenshot`), 'base64'));
} finally {
  await req('DELETE', `/session/${id}`).catch(() => {});
}
