# Agent notes

Things that went wrong once and are not code invariants, so no test can hold them. One line each, with the
backlog item where it was learned. Code invariants belong in tests instead; the last section lists the ones that
already have one.

## Tests and type checks

- B-039: Vitest empties CSS even with `?raw`, and the project has no Node types, so a test that reads a CSS file uses `node:fs` behind `// @ts-expect-error`.
- B-084: rendering without jsdom: `renderToStaticMarkup` reads a store's initial state, so mock the store to read live state (SidePanel.test.tsx); to fire a handler, unfold the element tree in a probe component (SettingsStep.test.tsx `unfold`).
- B-087: rendering the whole Sidebar in Node needs `window.location.hash` stubbed, because useStudio reads it at load.
- B-132: the presentation PDF can be built in Node: mock svg2pdf.js and stub `document`/`DOMParser` (src/lib/exportPdf.test.ts); no jsdom needed.
- B-044: security.test.ts's "10 000 hostile strings" test takes about 4 s; it has its own 30 s timeout because it failed 5 s under a load average of 13.
- B-128: in a worktree whose node_modules is a symlink, hosted tests fail with "Denied ID ...?raw" while the summary can still say "Tests N passed"; read the "Test Files" line and run them from a /tmp copy with a real studio package.
- B-092: never run `npx prettier --write`; the repo has no prettier config, so it rewrites a whole file to double quotes.

## Engine probes and fixtures

- B-024: to run engine code outside Vitest, bundle a probe with the repo's own esbuild (`node_modules/.bin/esbuild probe.ts --bundle --platform=node --format=esm`) and run it with node; vite-node refuses files outside the repo.
- B-063: zsh does not word-split a `$CMD` variable, so put probe commands in a script file.
- B-045: after any starter edit, regenerate src/lib/fixtures/starter-codes.json from that commit's own source (`git archive <ref> src | tar -x -C /tmp/x`, symlink node_modules in, bundle the probe, run it).
- B-026: to make an old-version fixture, `git archive <tag> src` into /tmp and bundle a probe there.
- B-027: in starters.ts a factor's `position` can come before its `id`; edit positions inside the factor's own braces, never the first `position` after the id.
- B-072: conformance `measure(cr, r, from)` takes `from` as a step index (time / dt), not a time.
- B-068: SimulationResult.values are in each variable's own units (an index runs 0..100); shape code works on the 0..1 share, so divide by `scaleOf(factor)` first.
- B-104: `meta.id` is 'blank' for every new model, so per-model UI state is keyed by `useStudio.docId`, not by meta.id.

## Browser checks (CDP)

- B-113: committed checks live in scripts/checks/ and start their own Chrome on a free port; write new checks there, not in notes/.
- B-040: never share one headless Chrome between parallel workers; a harness that opens a fresh tab can close the others.
- B-020: import a store over CDP via the exact module URL from performance entries; after an HMR edit `import('/src/store/useStudio.ts')` can be a different instance than the app's.
- B-020: emulated touch dies in a second DevTools session on the same tab; open a fresh tab per run.
- B-042: setting `.value` on a React-controlled input fires no onChange; focus, select and send Backspace or insertText.
- B-042: `scrollIntoView({block:'center'})` before a real mouse click near the bottom of a side panel, or the growing HelpBox covers the control before mouseup.
- B-117: `scrollIntoView` can shift the whole app; scroll only the nearest scrolling ancestor.
- B-119: a scripted `el.focus()` in a headless tab fires no focus event, so `onFocusCapture` (the side panel's help picker) never runs; click the field with `b.mouse`.
- B-065: a CDP Enter key needs `text: '\r'` in Input.dispatchKeyEvent or the button never activates.
- B-047: Runtime.evaluate bypasses CSP unsafe-eval, so it cannot prove eval is blocked; record `securitypolicyviolation` from Page.addScriptToEvaluateOnNewDocument.
- B-055: a production build cannot import /src modules over CDP; open a starter with `?starter=<id>#/present`.
- B-086: a CDP locale change needs a real navigation; a hash-only change does not reload.
- B-090: the noLimits preference is not in localStorage; switch it with `usePreferences.getState().setNoLimits(false)`.
- B-088: Simulate starts playing, so the Predict button appears only after Pause and Start over.
- B-095: Range.getClientRects reports the full text run whether or not it is truncated with an ellipsis.
- B-084: a `minmax(0,1fr)` text column can collapse under its control with no overflow; measure the glyph extent with a Range too.
- B-028: a card panned under the map tools cannot be tapped, so a "not revealed" result can be a missed tap.
- B-113: Chrome 158 headless does not write DevToolsActivePort; poll /json/version on a port you chose.
- B-099: `fts-locale` in localStorage is Zustand persist JSON, `{"state":{"locale":"nl"},"version":0}`; a bare `'nl'` is silently ignored, so assert `document.documentElement.lang` after the reload.
- B-086: in zsh, `for a in "en touch"; node x.mjs $a` passes one argument; use `${=a}`.
- B-047: the CSP exists only in a build, so check new UI under `vite preview` as well as dev.
- B-133: `pdf-tool info` prints JSON (`pages`, `page_size` in pt) and reports the first page's size only; per-page sizes are asserted in exportCarousel.test.ts.

## iPad, iPhone and Safari

- B-020: Xcode 27 has no Simulator.app; Device Hub's mouse gives one finger. Real multi-touch needs the XCUITest runner in notes/b020/xcui/.
- B-039: iPad Safari can be measured without the XCUITest runner: `safaridriver` with `platformName: iOS, safari:useSimulator, safari:deviceUDID`.
- B-007: in the iOS sim via safaridriver, touch pointerUp arrives late at (0,0), taps give no click and there is no keyboard input; dispatch pointerup/click in the page and type with `execCommand('insertText')`.
- B-007: each new WebDriver session starts with empty storage; set `fts-locale` in localStorage after loading the origin.
- B-034: Device Hub's "Rotate Left/Right" shows only while Device Hub is frontmost (`tell application "DeviceHub" to activate`).
- B-098: Device Hub's windows belong to whoever opened them; for your own sim use File > New Window, select your device in its sidebar, then AXRaise that window by title before Controls > Rotate. The short-landscape layout (`short-land:` variant, `.short-row`) shows at 750x338, which is what an iPhone 17 Pro's Safari gives in landscape.
- B-034: old tabs pile up in the sim's Safari and only the visible tab answers a probe.
- B-020: real iPad Safari: a quick second tap arrives only as click+dblclick, a pinch ends with a click at its midpoint, innerHeight shrinks while the keyboard opens (use documentElement.clientHeight), and edge swipes cannot be blocked.
- B-101: index.css's `(pointer: coarse)` rules are unlayered, so on touch they beat Tailwind utilities (a textarea's `min-h-*` loses to `min-height: 44px`).
- B-101: Mobile Safari 26.5 (iOS sim) supports `field-sizing: content`; the narrative field still keeps a scrollHeight fallback for older Safari.
- B-032: the iPhone sim has a hardware keyboard attached; `defaults write com.apple.Preferences AutomaticMinimizationEnabled -bool NO` brings up the real one.
- B-007: Mac Safari automation needs "Allow remote automation" and "Allow JavaScript from Apple Events" in Safari's Developer settings.
- B-109: in the iOS sim, setting the run's time right after a new model is lost (the run resets later); wait about a second first.
- B-135: Mac safaridriver: the setting is now "Allow remote automation and external agents" (Develop > Developer Settings); a session that times out connecting needs Safari quit and relaunched by the driver; start it as `safaridriver --port N &` in the same shell call, a `( … &)` subshell dies at once.

## Worktrees, sprints and the hosted edition

- Sprint 261202-lean-silver: worktrees symlink node_modules from the main checkout; add `/node_modules` to `.git/info/exclude`, because the `node_modules/` ignore pattern does not match a symlink.
- B-032: with a node_modules symlink, a probe Vite config needs `server.fs.allow` for the worktree and the main checkout's node_modules.
- B-113: notes/ is git-ignored here (not in the hosted repo), so measurements there stay local.
- B-131: in a parallel sprint, re-run every worker's checks on merged main; one item can break another's assertion.
- Sprint 261210-snug-summit: many old notes/ check scripts only print readings and always exit 0; read the output, not the exit code.
- B-087: hosted pins a studio tag, so a hosted change that needs a new studio export waits for a studio release.
- B-057: in the hosted dev server, studio modules sit under `future-thinking-studio/src/...` in performance entries; the mock API state is sessionStorage `fts-mock-api`.
- B-080: the hosted assistant prompt lives server-side on coachsteff.live, not in either repo.

## Already guarded by a test

- B-114: tests find a starter with `starterById(id)` (src/templates/byId.ts), never by position: src/templates/starterOrder.test.ts.
- B-114: every link field that changes a run or a loop is in `behaviourKey` / `loopsKey`: src/lib/modelKeys.test.ts.
- B-114, B-136: Space-to-play leaves every focused control (`isOnControl` in src/lib/keys.ts) alone: src/steps/spaceToPlay.test.ts; real keys in scripts/checks/b136.mjs.
- B-114: a variable stuck because it starts at exactly 0 is named in the message: src/templates/starters.behaviour.test.ts.
- B-035: every store method is mapped in src/lib/actions.test.ts.
- B-102: every assistant action is in a GROUPS entry of src/lib/assistantReference.ts.
- B-042: every formula function has a palette button and a gloss in every language: FormulaPalette.test.tsx.
- B-047: no inline `<script>` or `on*=` in index.html, no innerHTML: src/security.test.ts.
- B-045: starter share codes match src/lib/fixtures/starter-codes.json: share.test.ts.
- B-143: a placed driving force has no colour of its own, it reads and writes its variable's tint (`forceTint`, `updateForce`): src/lib/forces.test.ts; browser: scripts/checks/b143.mjs.
- B-062: docs/conformance.md matches the harness, KNOWN_FAILING strict both ways: conformance.test.ts.
