// B-100: in phone landscape, fitting a starter on the map keeps every card clear of the map toolbar (top left);
// on desktop and iPad the fit stays exactly what it was.
// node scripts/checks/b100.mjs [--dev 4110] [--chrome 0]
// Real Mobile Safari in landscape: scripts/checks/b100-safari.mjs.
// MEASURE=1 prints the desktop/iPad transforms instead of comparing them (used once on main).
import { launch, mod } from './cdp.mjs';

const run = await launch('b100');
const { ok } = run;
const MEASURE = !!process.env.MEASURE;

// Canvas transform after fit, measured on main bc05316 (v0.23.5), EN.
const MAIN = {
  '1440x900': {
    'agency-growth-burnout': 'translate(-24.4753px, 191.373px) scale(1.03161)',
    'feast-famine-freelancer': 'translate(-39.1825px, 275.796px) scale(0.788321)',
    'discount-death-spiral': 'translate(-92.5427px, 133.106px) scale(1.08543)',
    'ai-adoption-resistance': 'translate(16px, 86.9904px) scale(0.826004)',
    'shop-cash-inventory': 'translate(-41.8806px, 123.547px) scale(1.05238)',
    'consultancy-2x2-windtunnel': 'translate(16px, 214.192px) scale(0.728499)',
    'first-model': 'translate(76.2px, 140.2px) scale(1.1)',
  },
  '820x1180': {
    'agency-growth-burnout': 'translate(-10.2201px, 416.184px) scale(0.655502)',
    'feast-famine-freelancer': 'translate(-19px, 470px) scale(0.5)',
    'discount-death-spiral': 'translate(-52.8442px, 379.497px) scale(0.688442)',
    'ai-adoption-resistance': 'translate(16px, 350.249px) scale(0.523901)',
    'shop-cash-inventory': 'translate(-20.7113px, 373.435px) scale(0.667479)',
    'consultancy-2x2-windtunnel': 'translate(16px, 430.927px) scale(0.462057)',
    'first-model': 'translate(-20.7785px, 326.779px) scale(0.919463)',
  },
};

const PHONES = [[750, 338], [844, 390]];
const OTHERS = [[1440, 900, 0], [820, 1180, 1]];

const open = async (w, h, touch) => {
  const b = await run.open();
  await b.device(w, h, !!touch);
  await b.go(`${run.origin}/#/map`);
  await b.sleep(1200);
  const ids = await b.eval(`(async()=>{window.__errs=[];addEventListener('error',e=>__errs.push(e.message));
    window.S=${mod('/src/store/useStudio.ts')}.useStudio;window.T=${mod('/src/templates/starters.ts')}.BUILTIN_TEMPLATES;
    window.LZ=${mod('/src/templates/translations.ts')}.localizeStarter;return T.map(t=>t.meta.id)})()`);
  return { b, ids };
};
// Loads a starter on the map (a new meta.id refits the view) and reads the transform, the toolbar and every card.
const fitted = async (b, id) => {
  await b.eval(`(()=>{S.getState().loadModel(LZ(T.find(t=>t.meta.id==='${id}'),'en'));S.getState().select(null);return 1})()`);
  await b.sleep(500);
  return b.eval(`(()=>{const area=document.querySelector('[data-canvas-area]');const tr=area.querySelector('.origin-top-left').style.transform;
    const r=e=>{const q=e.getBoundingClientRect();return {x:Math.round(q.x),y:Math.round(q.y),r:Math.round(q.right),b:Math.round(q.bottom)}};
    const tools=r(document.querySelector('[data-map-tools]'));
    const cards=[...area.querySelectorAll('[data-factor-id],[data-note-id]')].map(e=>({id:e.dataset.factorId??e.dataset.noteId,...r(e)}));
    const hits=cards.filter(c=>c.r>tools.x&&c.x<tools.r&&c.b>tools.y&&c.y<tools.b).map(c=>c.id);
    const a=r(area);const out=cards.filter(c=>c.x<a.x-1||c.y<a.y-1||c.r>a.r+1||c.b>a.b+1).map(c=>c.id);
    return {tr,tools,cards:cards.length,hits,out}})()`);
};

for (const [w, h] of PHONES) {
  const { b, ids } = await open(w, h, true);
  for (const id of ids) {
    const f = await fitted(b, id);
    ok(`${w}x${h} ${id}: no card intersects the map toolbar`, f.cards > 0 && f.hits.length === 0, { hits: f.hits, tools: f.tools, tr: f.tr });
    ok(`${w}x${h} ${id}: every card stays inside the canvas`, f.out.length === 0, f.out);
    if (id === ids[0]) await b.shot(`${w}x${h}-${id}`);
  }
  // The zoom bar's Fit button runs the same fit: zoom in twice, then tap it.
  const fid = 'ai-adoption-resistance';
  const before = await fitted(b, fid);
  const tap = async (sel) => {
    const p = await b.eval(`(()=>{const q=document.querySelector('${sel}').getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2}})()`);
    await b.tap(p.x, p.y);
  };
  await tap('[data-zoom-bar] button:nth-of-type(2)');
  await tap('[data-zoom-bar] button:nth-of-type(2)');
  const zoomed = await b.eval(`document.querySelector('[data-canvas-area] .origin-top-left').style.transform`);
  ok(`${w}x${h}: the zoom-in taps moved the view`, zoomed !== before.tr, zoomed);
  await tap('[data-zoom-bar] button:nth-of-type(3)');
  await b.sleep(300);
  const again = await b.eval(`(()=>{const area=document.querySelector('[data-canvas-area]');const t=document.querySelector('[data-map-tools]').getBoundingClientRect();
    return {tr:area.querySelector('.origin-top-left').style.transform,hits:[...area.querySelectorAll('[data-factor-id],[data-note-id]')].filter(e=>{const c=e.getBoundingClientRect();return c.right>t.left&&c.left<t.right&&c.bottom>t.top&&c.top<t.bottom}).map(e=>e.dataset.factorId??e.dataset.noteId)}})()`);
  ok(`${w}x${h} ${fid}: no card intersects the map toolbar after the Fit button`, again.tr === before.tr && again.hits.length === 0, again);
  if (w === 750) {
    await fitted(b, 'agency-growth-burnout');
    await b.shot(`${w}x${h}-agency-growth-burnout`);
  }
  const errs = await b.eval(`__errs`);
  ok(`${w}x${h}: no page errors`, errs.length === 0, errs);
}

const measured = {};
for (const [w, h, touch] of OTHERS) {
  const key = `${w}x${h}`;
  const { b, ids } = await open(w, h, touch);
  measured[key] = {};
  for (const id of ids) {
    const f = await fitted(b, id);
    measured[key][id] = f.tr;
    if (!MEASURE) ok(`${key} ${id}: fit transform equals main's`, MAIN[key][id] !== undefined && f.tr === MAIN[key][id], { now: f.tr, main: MAIN[key][id] });
  }
}
if (MEASURE) console.log(JSON.stringify(measured, null, 2));

await run.finish();
