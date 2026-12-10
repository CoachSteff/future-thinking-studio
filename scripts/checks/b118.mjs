// B-118: the Scenarios help teaches the rules of a good scenario set in at most six short lines (step help and
// scenario card help), each rule on its own line, in EN/NL/FR at 1440x900.
// node scripts/checks/b118.mjs [--dev 4110] [--chrome 0]
import { launch, mod } from './cdp.mjs';

const run = await launch('b118');
const { ok } = run;
const STARTER = `${run.origin}/?starter=consultancy-2x2-windtunnel`;
const S = `${mod('/src/store/useStudio.ts')}.useStudio`;
// One word per rule that must be in the help, per language.
const RULES = {
  en: ['equally plausible', 'no probabilities', 'most likely', 'good-versus-bad', 'name that carries its logic', 'history', 'time horizon', 'cannot steer'],
  nl: ['even plausibel', 'geen waarschijnlijkheden', 'meest waarschijnlijk', 'goed tegenover slecht', 'naam die de logica draagt', 'geschiedenis', 'tijdshorizon', 'niet kunt sturen'],
  fr: ['également plausibles', 'aucune probabilité', 'plus probable', 'bon contre mauvais', 'nom qui porte sa logique', 'histoire', 'horizon temporel', 'ne pouvez pas piloter'],
};
const BOX = `document.querySelector('[data-help-box] p:nth-of-type(2)')`;
const help = (p) =>
  p.eval(`(()=>{const e=${BOX};const lh=parseFloat(getComputedStyle(e).lineHeight);return {text:e.innerText,lines:e.innerText.split('\\n').length,rows:Math.round(e.getBoundingClientRect().height/lh),clipped:e.parentElement.scrollHeight>e.parentElement.clientHeight+1}})()`);

for (const lang of ['en', 'nl', 'fr']) {
  const p = await run.open(`${run.origin}/`);
  await p.device(1440, 900, false);
  await p.eval(`localStorage.setItem('fts-locale', JSON.stringify({state:{locale:'${lang}'},version:0}))`);
  await p.go(STARTER);
  await p.eval(`(async()=>{${S}.setState({step:'futures'});return 1})()`);
  await p.sleep(800);
  const step = await help(p);
  ok(`${lang} step help: three lines`, step.lines === 3, step);
  ok(`${lang} step help: fits the box without scrolling`, !step.clipped, step);
  await p.shot(`${lang}-step-help`);
  const card = await p.eval(`(()=>{const q=document.querySelector('[data-help="scenario.quadrant"]').getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+12}})()`);
  await p.click(card.x, card.y);
  await p.sleep(400);
  const quadrant = await help(p);
  ok(`${lang} card help: three lines`, quadrant.lines === 3, quadrant);
  ok(`${lang} card help: fits the box without scrolling`, !quadrant.clipped, quadrant);
  await p.shot(`${lang}-card-help`);
  const both = `${step.text}\n${quadrant.text}`;
  ok(`${lang}: at most six lines in total`, step.lines + quadrant.lines <= 6);
  for (const rule of RULES[lang]) ok(`${lang}: names "${rule}"`, both.includes(rule));
}
await run.finish();
