// Shared browser harness for the checks in scripts/checks: a headless Chrome of its own, driven over the
// Chrome DevTools Protocol, with iPad emulation and real touch events. See README.md beside this file.
//
//   import { launch } from './cdp.mjs';
//   const run = await launch('b104');          // reads --dev / --chrome from the command line
//   const p = await run.open(run.origin + '/'); // a fresh tab, storage of the dev origin cleared
//   run.ok('name', condition, detail);
//   await run.finish();                         // closes Chrome, exits 1 when any check failed
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = new URL('../..', import.meta.url).pathname;

/** `--dev 4115`, `--dev=4115` or DEV_PORT=4115; the same for --chrome / CHROME_PORT. */
export function arg(name, env, fallback) {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === `--${name}`) return argv[i + 1];
    if (argv[i].startsWith(`--${name}=`)) return argv[i].slice(name.length + 3);
  }
  return process.env[env] ?? fallback;
}

const CHROME_BIN = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));

const freePort = () =>
  new Promise((res, rej) => {
    const srv = createServer().once('error', rej).listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => res(port));
    });
  });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Starts a headless Chrome that belongs to this run alone, with its own profile in a temp folder, so parallel
 * checks never share tabs or storage. Without --chrome it takes a free port.
 */
export async function launch(id) {
  const dev = Number(arg('dev', 'DEV_PORT', 4110));
  const chromePort = Number(arg('chrome', 'CHROME_PORT', 0)) || (await freePort());
  const origin = `http://localhost:${dev}`;
  if (!CHROME_BIN) throw new Error('No Chrome found; set CHROME=/path/to/chrome');
  try {
    await fetch(origin + '/');
  } catch {
    console.error(`No dev server on ${origin}. Start one: npx vite --port ${dev} --strictPort`);
    process.exit(2);
  }
  // Never drive a Chrome this run did not start.
  try {
    await fetch(`http://127.0.0.1:${chromePort}/json/version`);
    console.error(`Port ${chromePort} is taken already; pass another --chrome port or leave it out.`);
    process.exit(2);
  } catch {}
  const profile = mkdtempSync(join(tmpdir(), `fts-check-${id}-`));
  const chrome = spawn(
    CHROME_BIN,
    [
      '--headless=new', `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
      '--mute-audio', 'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let exited = false;
  chrome.on('exit', () => (exited = true));
  // Ready when the DevTools endpoint answers on the port.
  let port = 0;
  for (let i = 0; i < 150 && !port; i++) {
    if (exited) throw new Error(`Chrome exited at start (is port ${chromePort} taken?)`);
    try {
      if ((await fetch(`http://127.0.0.1:${chromePort}/json/version`)).ok) port = chromePort;
    } catch {
      await sleep(100);
    }
  }
  if (!port) {
    chrome.kill();
    throw new Error(`Chrome did not open debugging port ${chromePort}`);
  }

  const shots = join(REPO, 'notes', 'checks', id);
  mkdirSync(shots, { recursive: true });
  const results = [];
  const breakName = process.env.CHECK_BREAK;
  const tabs = [];

  const run = {
    id, dev, origin, port, shots,
    /** Records one assertion. CHECK_BREAK=<part of a name> inverts the matching ones, to prove a check can fail. */
    ok(name, pass, detail = '') {
      let p = !!pass;
      if (breakName && name.includes(breakName)) p = !p;
      results.push({ name, pass: p });
      console.log(`${p ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`}`);
      return p;
    },
    /** A fresh tab per page: Chrome's emulated touch does not survive into a second DevTools session on one tab. */
    async open(url) {
      const p = await openTab(port, origin, shots);
      tabs.push(p);
      if (url) await p.go(url);
      return p;
    },
    /** Closes this run's Chrome and exits: 0 when every assertion passed, 1 otherwise. */
    async finish() {
      for (const t of tabs) t.close();
      chrome.kill();
      await sleep(200);
      rmSync(profile, { recursive: true, force: true });
      const failed = results.filter((r) => !r.pass);
      console.log(`\n${id}: ${results.length - failed.length}/${results.length} passed${failed.length ? `, FAILED: ${failed.map((r) => r.name).join('; ')}` : ''}`);
      console.log(`screenshots: ${shots}`);
      process.exit(failed.length || !results.length ? 1 : 0);
    },
  };
  // A crash in a check counts as a failure, and never leaves a Chrome behind.
  process.on('uncaughtException', (e) => { console.error(e); run.ok('check ran to the end', false, e.message); run.finish(); });
  process.on('unhandledRejection', (e) => { console.error(e); run.ok('check ran to the end', false, String(e?.message ?? e)); run.finish(); });
  return run;
}

/** The expression that imports a module by the exact URL the app loaded it from (after HMR '/src/…' can differ). */
export const mod = (path) =>
  `(await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('${path}')) ?? '${path}'))`;

async function openTab(port, origin, shots) {
  // Only ever creates tabs; it never closes one it did not open.
  const page = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.method) for (const [name, fn] of listeners) if (name === d.method) fn(d.params);
    if (d.id && pending.has(d.id)) {
      const { res, rej } = pending.get(d.id);
      pending.delete(d.id);
      d.error ? rej(new Error(JSON.stringify(d.error))) : res(d.result);
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  await send('Page.enable');
  await send('Runtime.enable');
  const api = {
    send, sleep,
    /** Calls `fn(params)` on every CDP event of that name, e.g. 'Network.requestWillBeSent'. */
    on(method, fn) { listeners.push([method, fn]); },
    async device(w, h, touch = true) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: w, height: h, deviceScaleFactor: touch ? 2 : 1, mobile: touch,
        screenOrientation: { type: w > h ? 'landscapePrimary' : 'portraitPrimary', angle: w > h ? 90 : 0 },
      });
      await send('Emulation.setTouchEmulationEnabled', touch ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
      await send('Emulation.setEmitTouchEventsForMouse', { enabled: false });
    },
    async go(u) { await send('Page.navigate', { url: u }); await sleep(1500); },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    /** A PNG in notes/checks/<id>/, which git ignores. */
    async shot(name) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(shots, name.endsWith('.png') ? name : `${name}.png`), Buffer.from(r.data, 'base64'));
    },
    async touch(type, pts) {
      await send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i, radiusX: 4, radiusY: 4, force: 1 })) });
    },
    async tap(x, y) { await api.touch('touchStart', [[x, y]]); await sleep(60); await api.touch('touchEnd', []); await sleep(250); },
    // One finger: optional hold before moving, then move in steps.
    async drag(x0, y0, x1, y1, { hold = 0, steps = 12 } = {}) {
      await api.touch('touchStart', [[x0, y0]]);
      if (hold) await sleep(hold);
      for (let i = 1; i <= steps; i++) { await api.touch('touchMove', [[x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]]); await sleep(16); }
      await api.touch('touchEnd', []); await sleep(250);
    },
    async pinch(cx, cy, d0, d1, steps = 12) {
      const pts = (d) => [[cx - d / 2, cy], [cx + d / 2, cy]];
      await api.touch('touchStart', pts(d0));
      for (let i = 1; i <= steps; i++) { await api.touch('touchMove', pts(d0 + ((d1 - d0) * i) / steps)); await sleep(16); }
      // Lift one finger, then the other: releasing both in one event leaves Chrome's emulated touch stuck.
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: cx - d1 / 2, y: cy, id: 0 }] });
      await sleep(30);
      await api.touch('touchEnd', []); await sleep(250);
    },
    // Mouse and keyboard (desktop checks)
    async mouse(type, x, y, extra = {}) { await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mouseReleased' ? 0 : 1, ...extra }); },
    async click(x, y) { await api.mouse('mouseMoved', x, y, { buttons: 0 }); await api.mouse('mousePressed', x, y); await api.mouse('mouseReleased', x, y); },
    /** keyDown + keyUp; pass text for keys that type a character. */
    async key(key, code, vk, text) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
    },
    async type(text) { await send('Input.insertText', { text }); },
    close() { ws.close(); },
  };
  // Every tab starts from an empty studio, so earlier runs leave nothing in the Recent list.
  await send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
  return api;
}
