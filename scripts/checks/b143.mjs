// B-143: a driving force on the map has its variable's colour. Changing it in Driving forces recolours the map
// card, changing the card's colour in the inspector recolours the radar mark and the list, and an unplaced force's
// own colour goes to its variable when placed. Marks stay visible in light and dark theme; labels in EN, NL, FR.
// node scripts/checks/b143.mjs [--dev 4113] [--chrome 0]
import { launch, mod } from './cdp.mjs';

const run = await launch('b143');
const { ok } = run;
const TINTS = ['none', 'blue', 'teal', 'green', 'yellow', 'amber', 'coral', 'pink', 'purple'];
const LABEL = { en: 'Colour', nl: 'Kleur', fr: 'Couleur' };
const SHARED = { en: 'shared with its variable', nl: 'deelt ze met haar variabele', fr: 'partagée avec sa variable' };

// In-page helpers: resolve a tint to the colour the browser paints, read a mark's fill, a card's background.
const HELPERS = `(async()=>{
  window.S=${mod('/src/store/useStudio.ts')}.useStudio;
  window.T=${mod('/src/lib/tints.ts')};
  window.L=${mod('/src/i18n/locale.ts')};
  window.paint=(css,prop='backgroundColor')=>{const d=document.createElement('div');d.style.background=css;document.body.append(d);const v=getComputedStyle(d)[prop];d.remove();return v};
  window.shape=(id)=>document.querySelector('[data-force-mark="'+id+'"]')?.lastElementChild;
  window.markFill=(id)=>{const el=shape(id);return el?getComputedStyle(el).fill:null};
  window.cardFill=(id)=>{const el=document.querySelector('[data-factor-id="'+id+'"]');return el?getComputedStyle(el).backgroundColor:null};
  window.lum=(rgb)=>{const [r,g,b]=rgb.match(/[\\d.]+/g).slice(0,3).map(Number).map(c=>{c/=255;return c<=0.03928?c/12.92:((c+0.055)/1.055)**2.4});return 0.2126*r+0.7152*g+0.0722*b};
  window.contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)};
  window.pageBg=(el)=>{for(;el;el=el.parentElement){const c=getComputedStyle(el).backgroundColor;if(c&&!c.startsWith('rgba(0, 0, 0, 0)')&&c!=='transparent')return c}return 'rgb(255, 255, 255)'};
  return 1})()`;

const centre = (b, sel) => b.eval(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const sc=el.closest('.overflow-y-auto');if(sc){const r=el.getBoundingClientRect(),s=sc.getBoundingClientRect();sc.scrollTop+=r.top-s.top-s.height/2}const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
const click = async (b, sel) => {
  const at = await centre(b, sel);
  if (!at) return false;
  await b.click(...at);
  await b.sleep(300);
  return true;
};
const swatch = (scope, tint) => `${scope} [data-help$=".tint"] button:nth-child(${TINTS.indexOf(tint) + 1})`;

for (const lang of ['en', 'nl', 'fr']) {
  const b = await run.open();
  await b.device(1440, 900, false);
  await b.go(`${run.origin}/#/forces`);
  await b.sleep(1500);
  await b.eval(HELPERS);
  await b.eval(`(()=>{(L.useLocale??L.useLocaleStore).getState().setLocale('${lang}');document.documentElement.dataset.theme='light';return 1})()`);
  // One force placed on the map, one not yet.
  const ids = await b.eval(`(()=>{const st=S.getState();st.newModel();const p=st.addForce({name:'AI adoption',category:'technological',impact:5});const u=st.addForce({name:'Carbon tax',category:'political',impact:3});const v=st.placeForce(p).factorId;st.setStep('forces');return {p,u,v}})()`);
  await b.sleep(600);
  const { p, u, v } = ids;
  const row = (id) => `[data-force-row="${id}"]`;

  // 1. Driving forces -> map: pick teal for the placed force.
  await click(b, `${row(p)} [data-force-select]`);
  ok(`${lang}: the force row offers the variable inspector's nine swatches`, (await b.eval(`document.querySelectorAll('${row(p)} [data-help="force.tint"] button').length`)) === 9);
  ok(`${lang}: the picker is labelled "${LABEL[lang]}"`, (await b.eval(`document.querySelector('${row(p)} [data-help="force.tint"] legend')?.textContent`)) === LABEL[lang]);
  ok(`${lang}: a placed force says its colour is shared`, ((await b.eval(`document.querySelector('${row(p)} [data-force-placed]')?.textContent ?? ''`)) || '').includes(SHARED[lang]));
  await click(b, swatch(row(p), 'teal'));
  const afterForces = await b.eval(`(()=>{const m=S.getState().model;return {variable:m.factors.find(f=>f.id==='${v}').tint,own:'tint' in m.forces.find(f=>f.id==='${p}'),row:document.querySelector('${row(p)}').dataset.forceTint,mark:markFill('${p}'),want:paint(T.tintLine('teal'))}})()`);
  ok(`${lang}: the swatch recolours the variable, not the force`, afterForces.variable === 'teal' && !afterForces.own, JSON.stringify(afterForces));
  ok(`${lang}: radar mark and list row show teal`, afterForces.mark === afterForces.want && afterForces.row === 'teal', `${afterForces.mark} vs ${afterForces.want}`);
  if (lang === 'en') await b.shot('en-light-forces-teal');
  await b.eval(`S.getState().setStep('map')`);
  await b.sleep(800);
  const card = await b.eval(`({card:cardFill('${v}'),want:paint(T.tintFill('teal'))})`);
  ok(`${lang}: map card fill matches the force's colour`, card.card === card.want, `${card.card} vs ${card.want}`);

  // 2. Inspector -> Driving forces: pick coral on the variable.
  await b.eval(`S.getState().select({kind:'factor',id:'${v}'})`);
  await b.sleep(500);
  await click(b, swatch('aside', 'coral'));
  const card2 = await b.eval(`({card:cardFill('${v}'),want:paint(T.tintFill('coral'))})`);
  ok(`${lang}: the inspector's swatch recolours the card`, card2.card === card2.want, `${card2.card} vs ${card2.want}`);
  await b.eval(`S.getState().setStep('forces')`);
  await b.sleep(800);
  const back = await b.eval(`({mark:markFill('${p}'),want:paint(T.tintLine('coral')),row:document.querySelector('${row(p)}').dataset.forceTint})`);
  ok(`${lang}: radar mark and list row follow the inspector (coral)`, back.mark === back.want && back.row === 'coral', JSON.stringify(back));

  // 3. An unplaced force keeps its own colour and hands it to its variable.
  await click(b, `${row(u)} [data-force-select]`);
  await click(b, swatch(row(u), 'purple'));
  const own = await b.eval(`({own:S.getState().model.forces.find(f=>f.id==='${u}').tint,mark:markFill('${u}'),want:paint(T.tintLine('purple'))})`);
  ok(`${lang}: an unplaced force keeps its own colour`, own.own === 'purple' && own.mark === own.want, JSON.stringify(own));
  await click(b, `${row(u)} [data-force-place]`);
  await b.sleep(800);
  const placed = await b.eval(`(()=>{const m=S.getState().model;const f=m.forces.find(x=>x.id==='${u}');return {own:'tint' in f,variable:m.factors.find(x=>x.id===f.factorId)?.tint,card:cardFill(f.factorId),want:paint(T.tintFill('purple'))}})()`);
  ok(`${lang}: placing hands the colour to the variable and drops it from the force`, placed.variable === 'purple' && !placed.own && placed.card === placed.want, JSON.stringify(placed));

  // 4. Light and dark theme: the mark paints its tint's line colour, and its outline stands out from the page.
  if (lang === 'en') {
    for (const theme of ['light', 'dark']) {
      await b.eval(`(()=>{document.documentElement.dataset.theme='${theme}';S.getState().setStep('forces');return 1})()`);
      await b.sleep(700);
      const m = await b.eval(`(()=>{const el=shape('${p}');const cs=getComputedStyle(el);const bg=pageBg(el.closest('svg'));return {fill:cs.fill,want:paint(T.tintLine('coral')),stroke:cs.stroke,bg,cFill:contrast(cs.fill,bg),cStroke:contrast(cs.stroke,bg)}})()`);
      ok(`${theme}: mark fill is coral's ${theme} line colour`, m.fill === m.want, `${m.fill} vs ${m.want}`);
      ok(`${theme}: mark outline contrast >= 3:1 against the page`, m.cStroke >= 3, `outline ${m.cStroke.toFixed(2)}:1, fill ${m.cFill.toFixed(2)}:1 on ${m.bg}`);
      await b.shot(`en-${theme}-radar`);
    }
  }
}
await run.finish();
