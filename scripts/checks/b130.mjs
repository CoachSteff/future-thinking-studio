// B-130: the Presentation plays. On a loop slide Play lights the loop's arrows one at a time in loop order, on a
// simulation slide it draws the run from time 0 to the horizon. Space plays and pauses there, and still advances
// elsewhere; arrow keys change slide; leaving a slide stops it; reduced motion shows the final state at once.
// node scripts/checks/b130.mjs [--lang en,nl] [--dev 4110] [--chrome 0]
import { arg, launch, mod } from './cdp.mjs';

const run = await launch('b130');
const { ok } = run;
const LANGS = arg('lang', 'CHECK_LANG', 'en,nl').split(',');
const PLAY = { en: ['Play', 'Pause', 'Play again'], nl: ['Afspelen', 'Pauzeren', 'Opnieuw afspelen'], fr: ['Lire', 'Mettre en pause', 'Relire'] };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const LANG of LANGS) {
  for (const reduced of [false, true]) {
    const tag = `${LANG}${reduced ? '-reduced' : ''}`;
    const b = await run.open();
    await b.device(1440, 900, false);
    if (reduced) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await b.go(`${run.origin}/#/map`);
    await b.sleep(1200);
    await b.eval(`(async()=>{window.__errs=[];addEventListener('error',e=>__errs.push(e.message));window.S=${mod('/src/store/useStudio.ts')}.useStudio;window.L=${mod('/src/i18n/locale.ts')};return 1})()`);
    await b.eval(`(()=>{const s=L.useLocale??L.useLocaleStore; s.getState().setLocale('${LANG}'); return 1})()`);
    // One three-variable loop: A -> B -> C -> A.
    await b.eval(`(()=>{const st=S.getState();st.newModel();const a=st.addFactor({x:300,y:200},'Users');const c=st.addFactor({x:650,y:200},'Word of mouth');const d=st.addFactor({x:475,y:450},'Sign-ups');st.addLink(a,c);st.addLink(c,d);st.addLink(d,a);st.select(null);return 1})()`);
    await b.sleep(300);
    await b.go(`${run.origin}/#/present`);
    await b.sleep(1200);
    const kind = () => b.eval(`document.querySelector('[data-present-slide]')?.dataset.presentSlide ?? null`);
    const btn = () => b.eval(`(()=>{const e=document.querySelector('[data-present-play]');return e?{mode:e.dataset.presentPlay,label:e.getAttribute('aria-label')}:null})()`);
    const lit = () => b.eval(`[...document.querySelectorAll('[data-link-visual][data-lit]')].map(e=>e.dataset.linkVisual)`);
    const reading = () => b.eval(`document.querySelector('[data-present-run] [data-time-reading]')?.textContent ?? null`);
    const linkIds = await b.eval(`(()=>{const m=S.getState().model;return m.links.map(l=>l.id)})()`);
    const press = async (key) => {
      if (key === ' ') await b.key(' ', 'Space', 32, ' ');
      else await b.key(key, key, key === 'ArrowRight' ? 39 : 37);
      await b.sleep(250);
    };
    const clickPlay = async () => {
      const r = await b.eval(`(()=>{const q=document.querySelector('[data-present-play]').getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2}})()`);
      await b.click(r.x, r.y);
      await b.sleep(80);
    };

    // The map slide cannot play, and Space advances from it as before.
    ok(`${tag}: the Presentation opens on the map`, (await kind()) === 'map', await kind());
    ok(`${tag}: the map slide has no Play button`, (await btn()) === null);
    await press(' ');
    ok(`${tag}: Space advances from a slide that cannot play`, (await kind()) === 'loop', await kind());

    // 1. The loop slide.
    const b1 = await btn();
    ok(`${tag}: the loop slide has a Play button named "${PLAY[LANG][0]}"`, b1?.mode === 'idle' && b1.label === PLAY[LANG][0], b1);
    ok(`${tag}: at rest no arrow is lit`, (await lit()).length === 0, await lit());
    await clickPlay();
    if (!reduced) {
      const seq = [];
      for (let i = 0; i < 40 && seq.length < 2 * linkIds.length + 1; i++) {
        const now = await lit();
        if (now.length === 1 && now[0] !== seq.at(-1)) seq.push(now[0]);
        await sleep(150);
      }
      const order = seq.slice(0, linkIds.length);
      const isRotation = linkIds.some((_, s) => order.every((id, i) => id === linkIds[(s + i) % linkIds.length]));
      ok(`${tag}: one arrow at a time is lit, in loop order, through every link twice`,
        seq.length >= 2 * linkIds.length && isRotation && seq.every((id, i) => i < linkIds.length || id === seq[i - linkIds.length]), { seq, linkIds });
      ok(`${tag}: while playing the button says "${PLAY[LANG][1]}"`, (await btn())?.label === PLAY[LANG][1], await btn());
      await b.shot(`${tag}-loop-lit`);
      await press(' ');
      const frozen = await lit();
      await sleep(1100);
      ok(`${tag}: Space pauses the loop and stays on the slide`, (await kind()) === 'loop' && (await btn())?.mode === 'paused' && JSON.stringify(await lit()) === JSON.stringify(frozen), { frozen, now: await lit() });
      await press(' ');
      ok(`${tag}: Space plays the loop again`, (await btn())?.mode === 'playing' && (await kind()) === 'loop', await btn());
    } else {
      ok(`${tag}: reduced motion: Play shows the whole loop at once, no arrow lit`, (await lit()).length === 0 && (await btn())?.mode === 'done', { lit: await lit(), btn: await btn() });
    }

    // 3. The arrow key leaves the slide and stops its animation.
    await press('ArrowRight');
    ok(`${tag}: ArrowRight changes slide while playing`, (await kind()) === 'run', await kind());
    await press('ArrowLeft');
    ok(`${tag}: ArrowLeft changes slide back`, (await kind()) === 'loop', await kind());
    ok(`${tag}: leaving a slide stopped its animation`, (await btn())?.mode === 'idle' && (await lit()).length === 0, { btn: await btn(), lit: await lit() });
    await press('ArrowRight');

    // 2. The run slide.
    const horizon = await b.eval(`S.getState().model.meta.horizon`);
    const end = await reading();
    ok(`${tag}: at rest the run slide reads the horizon`, !!end && end.includes(String(horizon)) && /\b(\d+)\D+\1\b/.test(end), end);
    if (!reduced) {
      await press(' ');
      ok(`${tag}: Space starts the run and stays on the slide`, (await kind()) === 'run' && (await btn())?.mode === 'playing', await btn());
      const nums = [];
      for (let i = 0; i < 12; i++) {
        nums.push(Number((await reading()).match(/\d+/)[0]));
        await sleep(150);
      }
      ok(`${tag}: the time reading starts near 0 and rises`, nums[0] <= 2 && nums.at(-1) > nums[0] && nums.every((n, i) => i === 0 || n >= nums[i - 1]), nums);
      await clickPlay();
      const paused = await reading();
      await sleep(1000);
      ok(`${tag}: Pause freezes the run (reading unchanged over 1 s)`, (await btn())?.mode === 'paused' && (await reading()) === paused, { paused, now: await reading() });
      await clickPlay();
      for (let i = 0; i < 60 && (await btn())?.mode !== 'done'; i++) await sleep(200);
      const b2 = await btn();
      ok(`${tag}: the run ends at the horizon and offers "${PLAY[LANG][2]}"`, b2?.mode === 'done' && b2.label === PLAY[LANG][2] && (await reading()) === end, { b2, reading: await reading(), end });
      await clickPlay();
      const again = Number((await reading()).match(/\d+/)[0]);
      ok(`${tag}: Replay restarts at 0`, (await btn())?.mode === 'playing' && again <= 2, again);
      await press('ArrowRight');
      await press('ArrowLeft');
      ok(`${tag}: leaving the run slide stopped it`, (await btn())?.mode === 'idle' && (await reading()) === end, { btn: await btn(), reading: await reading() });
    } else {
      await clickPlay();
      ok(`${tag}: reduced motion: Play shows the whole run at once`, (await btn())?.mode === 'done' && (await reading()) === end, { btn: await btn(), reading: await reading() });
    }
    await b.shot(`${tag}-run`);
    const errs = await b.eval('__errs');
    ok(`${tag}: no page errors`, errs.length === 0, errs);
    b.close();
  }
}

await run.finish();
