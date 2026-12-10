// B-134: the Presentation's downloads sit in one Export menu (PDF and Video script), operable from the keyboard,
// and Video script downloads a Markdown file named after the model: a title, the running time, one scene per
// slide and the studio's credit at the end, in the studio's language.
// node scripts/checks/b134.mjs [--lang en,nl] [--dev 4110] [--chrome 0]
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { arg, launch, mod } from './cdp.mjs';

const run = await launch('b134');
const { ok } = run;
const LANGS = arg('lang', 'CHECK_LANG', 'en,nl').split(',');
const STARTER = 'agency-growth-burnout';
const WORDS = {
  en: { export: 'Export', script: 'Video script (Markdown)', scene: 'Scene', total: 'Total running time:', credit: 'Created with Future Thinking Studio by CoachSteff' },
  nl: { export: 'Exporteren', script: 'Videoscript (Markdown)', scene: 'Scène', total: 'Totale speelduur:', credit: 'Gemaakt met Future Thinking Studio door CoachSteff' },
  fr: { export: 'Exporter', script: 'Script vidéo (Markdown)', scene: 'Scène', total: 'Durée totale :', credit: 'Créé avec Future Thinking Studio par CoachSteff' },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const LANG of LANGS) {
  const w = WORDS[LANG];
  const dir = mkdtempSync(join(tmpdir(), `fts-b134-${LANG}-`));
  const b = await run.open();
  await b.device(1440, 900, false);
  await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }).catch(() => b.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }));
  await b.go(`${run.origin}/?starter=${STARTER}`);
  await b.sleep(1200);
  await b.eval(`(async()=>{window.S=${mod('/src/store/useStudio.ts')}.useStudio;window.L=${mod('/src/i18n/locale.ts')};(L.useLocale??L.useLocaleStore).getState().setLocale('${LANG}');return 1})()`);
  await b.eval(`(location.hash='#/present', 1)`);
  await b.sleep(1200);
  const title = await b.eval(`S.getState().model.meta.title`);
  // The progress line under the slide, "Step 3 of 14".
  const slide = () => b.eval(`document.querySelector('[data-present-slide]')?.parentElement?.parentElement?.querySelector('section .tabular')?.textContent ?? ''`);
  const total = Number((await slide()).match(/(\d+)\D*$/)?.[1] ?? 0);
  const state = () =>
    b.eval(`(()=>{const e=document.querySelector('[data-present-export]');const a=document.activeElement;return {open:e?.getAttribute('aria-expanded'),label:e?.getAttribute('aria-label'),
      items:[...document.querySelectorAll('[data-present-export-item]')].map(i=>({k:i.dataset.presentExportItem,pdf:i.hasAttribute('data-present-pdf'),role:i.getAttribute('role'),text:i.textContent.trim()})),
      focus:a?.dataset?.presentExportItem ?? (a?.hasAttribute?.('data-present-export') ? 'button' : a?.tagName)}})()`);
  const press = async (key, vk, text) => {
    await b.key(key, key === 'Enter' ? 'Enter' : key, vk, text);
    await b.sleep(250);
  };

  ok(`${LANG}: the Presentation has ${total} slides`, total > 5, total);
  let s = await state();
  ok(`${LANG}: one Export button named "${w.export}", closed, no PDF button beside it`,
    s.label === w.export && s.open === 'false' && s.items.length === 0 && (await b.eval(`document.querySelectorAll('[data-present-pdf]').length`)) === 0, s);

  // Keyboard: focus the button, Enter opens the menu on its first item, arrows move, Escape returns.
  await b.eval(`(document.querySelector('[data-present-export]').focus(), 1)`);
  await press('Enter', 13, '\r');
  s = await state();
  // B-135 added the HTML page as a third item, B-133 the LinkedIn carousel as a fourth.
  ok(`${LANG}: Enter opens the menu with PDF, Video script, HTML page and carousel, focus on PDF`,
    s.open === 'true' && s.items.map((i) => i.k).join() === 'pdf,script,html,carousel' && s.items.every((i) => i.role === 'menuitem') && s.focus === 'pdf', s);
  ok(`${LANG}: the PDF item keeps data-present-pdf; the script item says "${w.script}"`, s.items[0]?.pdf && s.items[1]?.text === w.script, s.items);
  await b.shot(`${LANG}-menu-open`);
  const before = await slide();
  await press('ArrowDown', 40);
  s = await state();
  ok(`${LANG}: ArrowDown moves to Video script and does not change slide`, s.focus === 'script' && (await slide()) === before, { focus: s.focus, before, now: await slide() });
  await press('ArrowDown', 40);
  await press('ArrowDown', 40);
  await press('ArrowDown', 40);
  ok(`${LANG}: ArrowDown wraps to PDF`, (await state()).focus === 'pdf');
  await press('End', 35);
  ok(`${LANG}: End goes to the last item`, (await state()).focus === 'carousel');
  await press('Escape', 27);
  s = await state();
  ok(`${LANG}: Escape closes the menu and puts focus back on Export`, s.open === 'false' && s.focus === 'button', s);

  // Download the script from the keyboard: Enter, ArrowDown, Enter.
  await press('Enter', 13, '\r');
  await press('ArrowDown', 40);
  await press('Enter', 13, '\r');
  const file = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.md`;
  for (let i = 0; i < 40 && !existsSync(join(dir, file)); i++) await sleep(150);
  const names = readdirSync(dir);
  ok(`${LANG}: Video script downloads ${file}, named after the model`, names.includes(file), names);
  ok(`${LANG}: choosing an item closes the menu`, (await state()).open === 'false');
  const md = names.includes(file) ? readFileSync(join(dir, file), 'utf8') : '';
  const scenes = md.match(new RegExp(`^## ${w.scene} \\d+`, 'gm')) ?? [];
  ok(`${LANG}: the script opens with the model title and the running time`, md.startsWith(`# ${title}`) && new RegExp(`^\\*\\*${w.total}\\*\\* \\d+:\\d\\d`, 'm').test(md), md.slice(0, 160));
  ok(`${LANG}: one scene per slide (${total})`, scenes.length === total, scenes.length);
  ok(`${LANG}: the script ends with the credit`, md.trimEnd().endsWith(w.credit), md.trimEnd().slice(-80));

  // The PDF item still downloads the PDF.
  await b.eval(`(document.querySelector('[data-present-export]').click(), 1)`);
  await b.sleep(200);
  await b.eval(`(document.querySelector('[data-present-pdf]').click(), 1)`);
  const pdf = file.replace(/\.md$/, '.pdf');
  for (let i = 0; i < 100 && !existsSync(join(dir, pdf)); i++) await sleep(200);
  ok(`${LANG}: the PDF item still downloads ${pdf}`, existsSync(join(dir, pdf)), readdirSync(dir));
}

await run.finish();
