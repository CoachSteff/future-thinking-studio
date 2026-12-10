// B-119: a selected variable's help box offers the name test (a variable can go up or down; events go in a
// scenario's story or signposts), and so does the help for the variable-name field, in every language.
// node scripts/checks/b119.mjs [--dev 4110] [--chrome 0]
import { launch, mod } from './cdp.mjs';

const run = await launch('b119');
const { ok } = run;
// One phrase from the selection hint and one from the name field's help, per language.
const WORDS = {
  en: { hint: 'an increase in the merger', name: 'Test the name', signposts: 'signposts' },
  nl: { hint: 'de fusie stijgt', name: 'Test de naam', signposts: 'vroege signalen' },
  fr: { hint: 'une hausse de la fusion', name: 'Testez le nom', signposts: 'signaux précurseurs' },
};
const HELP = `document.querySelector('[data-help-box]')?.innerText ?? ''`;

for (const lang of Object.keys(WORDS)) {
  const w = WORDS[lang];
  const b = await run.open();
  await b.device(1440, 900, false);
  await b.go(`${run.origin}/#/map`);
  await b.sleep(1500);
  await b.eval(`(async()=>{window.S=${mod('/src/store/useStudio.ts')}.useStudio;window.L=${mod('/src/i18n/locale.ts')};return 1})()`);
  await b.eval(`(()=>{const s=L.useLocale??L.useLocaleStore; s.getState().setLocale('${lang}'); return 1})()`);
  await b.eval(`(()=>{const st=S.getState();st.newModel();const a=st.addFactor({x:420,y:300},'Client budgets');const c=st.addFactor({x:760,y:300},'Revenue');st.addLink(a,c);st.select({kind:'factor',id:a});return 1})()`);
  await b.sleep(600);
  const selected = await b.eval(HELP);
  ok(`${lang}: the selected variable's help shows the name test`, selected.toLowerCase().includes(w.hint), selected);
  ok(`${lang}: it sends events to the scenario's signposts`, selected.toLowerCase().includes(w.signposts));
  ok(`${lang}: no em dash`, !selected.includes('—'));
  if (lang === 'en') await b.shot('en-1440x900-selected-variable');
  // A real click: a scripted focus() in a headless tab fires no focus event, so the panel would not notice.
  const at = await b.eval(`(()=>{const r=document.querySelector('[data-help="factor.name"] input').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await b.mouse('mousePressed', ...at);
  await b.mouse('mouseReleased', ...at);
  await b.sleep(400);
  const named = await b.eval(HELP);
  ok(`${lang}: the name field's help explains the test`, named.includes(w.name) && named.toLowerCase().includes(w.signposts), named);
  if (lang === 'en') await b.shot('en-1440x900-name-field');
}
await run.finish();
