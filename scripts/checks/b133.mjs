// B-133: the Presentation's Export menu offers a LinkedIn carousel, operable from the keyboard, that downloads
// <model>-carousel.pdf in Steff's house style: portrait pages of 810 x 1012.5 pt (1080 x 1350), at most 20, a cover
// first and the credit on the closing page. Checked with `pdf-tool info` and `pdf-tool extract`. Pages are rendered
// to PNG in notes/b133/ (every page in English, the first and a middle one otherwise), the cover and an inner page
// once more with Steff's grid drawn over them (grid-*.png), and the English agency-growth-burnout carousel is kept
// there for a real LinkedIn upload.
// node scripts/checks/b133.mjs [--lang en,nl,fr] [--dev 4110] [--chrome 0]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { arg, launch, mod } from './cdp.mjs';

const run = await launch('b133');
const { ok } = run;
const LANGS = arg('lang', 'CHECK_LANG', 'en,nl,fr').split(',');
const STARTER = 'agency-growth-burnout';
const LABEL = { en: 'LinkedIn carousel', nl: 'LinkedIn-carrousel', fr: 'Carrousel LinkedIn' };
const CREDIT = {
  en: 'Created with Future Thinking Studio by CoachSteff',
  nl: 'Gemaakt met Future Thinking Studio door CoachSteff',
  fr: 'Créé avec Future Thinking Studio par CoachSteff',
};
const NOTES = join(import.meta.dirname, '..', '..', 'notes', 'b133');
mkdirSync(NOTES, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tool = (...a) => execFileSync('pdf-tool', a, { encoding: 'utf8' });

for (const LANG of LANGS) {
  const dir = mkdtempSync(join(tmpdir(), `fts-b133-${LANG}-`));
  const b = await run.open();
  await b.device(1440, 900, false);
  await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }).catch(() => b.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }));
  await b.go(`${run.origin}/?starter=${STARTER}`);
  await b.sleep(1200);
  await b.eval(`(async()=>{window.S=${mod('/src/store/useStudio.ts')}.useStudio;window.L=${mod('/src/i18n/locale.ts')};(L.useLocale??L.useLocaleStore).getState().setLocale('${LANG}');return 1})()`);
  await b.eval(`(location.hash='#/present', 1)`);
  await b.sleep(1200);
  const title = await b.eval(`S.getState().model.meta.title`);
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const menu = () =>
    b.eval(`(()=>{const items=[...document.querySelectorAll('[role=menu] [data-present-export-item]')];return {items:items.map(e=>[e.dataset.presentExportItem,e.textContent.trim(),e.getAttribute('role')]),focus:document.activeElement?.dataset.presentExportItem??null,open:document.querySelector('[data-present-export]').getAttribute('aria-expanded')}})()`);
  const press = async (key, vk, text) => {
    await b.key(key, key, vk, text);
    await sleep(200);
  };

  // Keyboard only: focus Export, Enter opens, End reaches the carousel, Enter downloads it.
  await b.eval(`(document.querySelector('[data-present-export]').focus(), 1)`);
  await press('Enter', 13, '\r');
  let m = await menu();
  const item = m.items.find(([k]) => k === 'carousel');
  ok(`${LANG}: the Export menu offers "${LABEL[LANG]}" as a menu item`, item?.[1] === LABEL[LANG] && item?.[2] === 'menuitem', m.items);
  await press('End', 35);
  m = await menu();
  ok(`${LANG}: End moves the focus to the carousel item`, m.focus === 'carousel', m.focus);
  await press('ArrowDown', 40);
  ok(`${LANG}: ArrowDown wraps from the carousel to PDF`, (await menu()).focus === 'pdf');
  await press('ArrowUp', 38);
  ok(`${LANG}: ArrowUp wraps back to the carousel`, (await menu()).focus === 'carousel');
  await b.shot(`${LANG}-menu`);
  await press('Enter', 13, '\r');
  const file = `${slug}-carousel.pdf`;
  for (let i = 0; i < 150 && !existsSync(join(dir, file)); i++) await sleep(200);
  await sleep(300);
  const names = readdirSync(dir).filter((n) => !n.endsWith('.crdownload'));
  ok(`${LANG}: Enter downloads ${file}`, names.includes(file), names);
  ok(`${LANG}: choosing the item closes the menu`, (await menu()).open === 'false');
  b.close();
  if (!names.includes(file)) continue;

  // The file itself: pdf-tool reads the page count and size, and the text of the first and last page.
  const path = join(dir, file);
  const info = JSON.parse(tool('info', path));
  const pages = Number(info.pages ?? 0);
  const { width: w = 0, height: h = 0 } = info.page_size ?? {};
  ok(`${LANG}: pdf-tool info: ${pages} pages, at most 20`, pages >= 3 && pages <= 20, info);
  ok(`${LANG}: pdf-tool info: pages are 810 x 1012.5 pt, the 4:5 of 1080 x 1350`, Math.abs(w - 810) < 1 && Math.abs(h - 1012.5) < 1 && Math.abs(w / h - 0.8) < 1e-3, { w, h });
  const text = (p) => tool('extract', path, '--pages', String(p)).replace(/\s+/g, ' ');
  const first = text(1);
  const last = text(pages);
  ok(`${LANG}: the cover carries the model's title`, first.includes(title.toLocaleUpperCase(LANG)), first.slice(0, 200));
  ok(`${LANG}: the closing page carries the credit`, last.includes(CREDIT[LANG]), last.slice(-200));

  // Pages as PNG: every page in English, the first and a middle one otherwise.
  const middle = Math.ceil(pages / 2);
  const out = join(dir, 'png');
  const want = LANG === 'en' ? Array.from({ length: pages }, (_, i) => i + 1) : [1, middle];
  tool('to-image', path, '--pages', want.join(','), '--dpi', '72', '-o', out);
  const pngs = existsSync(out) ? readdirSync(out).filter((n) => n.endsWith('.png')) : [];
  for (const n of pngs) copyFileSync(join(out, n), join(NOTES, `${LANG}-p${n.match(/(\d+)/)[1].padStart(2, '0')}.png`));
  ok(`${LANG}: pages ${LANG === 'en' ? `1 to ${pages}` : `1 and ${middle}`} rendered to PNG in notes/b133/`, pngs.length === want.length, pngs.length);
  copyFileSync(path, join(NOTES, `${LANG}-${file}`));

  // Steff's grid over the cover and an inner page, for a look at the layout.
  if (LANG === 'en') {
    const b2 = await run.open();
    await b2.device(1440, 900, false);
    await b2.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }).catch(() => b2.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }));
    await b2.go(`${run.origin}/?starter=${STARTER}`);
    await b2.sleep(1200);
    await b2.eval(`(async()=>{const S=${mod('/src/store/useStudio.ts')}.useStudio;const I=${mod('/src/i18n/index.ts')};const F=${mod('/src/i18n/format.ts')};const P=${mod('/src/lib/presentationSlides.ts')};const C=await import('/src/lib/exportCarousel.ts');
      const m=S.getState().model;const t=(k,p)=>I.translate('en',k,p);const fmt=F.formatterFor('en');const data=P.presentationData(m);
      await C.downloadCarouselPdf(m,P.presentationSlides(m,data,t,fmt),{data,t,fmt},{grid:true});return 1})()`);
    const gridFile = `${slug}-carousel-grid.pdf`;
    for (let i = 0; i < 150 && !existsSync(join(dir, gridFile)); i++) await sleep(200);
    await sleep(300);
    const inner = Math.min(pages, 7);
    const gout = join(dir, 'grid');
    if (existsSync(join(dir, gridFile))) tool('to-image', join(dir, gridFile), '--pages', `1,${inner},${pages}`, '--dpi', '72', '-o', gout);
    const g = existsSync(gout) ? readdirSync(gout).filter((n) => n.endsWith('.png')).sort((a, c) => Number(a.match(/\d+/)) - Number(c.match(/\d+/))) : [];
    ['grid-cover.png', 'grid-inner.png', 'grid-closing.png'].forEach((name, i) => g[i] && copyFileSync(join(gout, g[i]), join(NOTES, name)));
    ok(`en: the cover, page ${inner} and the closing page rendered with the grid in notes/b133/grid-*.png`, g.length === 3, g);
    b2.close();
  }
}

await run.finish();
