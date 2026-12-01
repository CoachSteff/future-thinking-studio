---
title: Backlog — future-thinking-studio
project: future-thinking-studio
next_id: 52
last_groomed: 2026-11-30
---

## Doing
## Ready
### B-032 Make the studio usable on an iPhone in portrait  `P2`
- Added: 2026-12-01 · source: B-007 worker 261201-young-wren (tested v0.8.0, before B-020)
- Done when: on main, in real iPhone Safari (Device Hub, portrait, 402 px wide): during a running simulation a selected variable's Increase and Decrease can be tapped and change its level; the element on top of "Fit to screen" is that button; focusing the formula, name and number fields does not zoom the page; card drag, arrow drawing and the formula pass by real touch with the on-screen keyboard; screenshots per check.
- Notes: B-020's coarse-pointer rules (16 px fields, 44 px targets, panel placement) may already fix some of this; recheck first.
### B-027 Give arrow bullets a 44 px touch target at a starter's opening zoom  `P2`
- Added: 2026-12-01 · source: B-020 worker 261130-awake-carbon
- Done when: on a touch screen, at the zoom a starter opens at, an arrow can be started from a target at least 44 screen px wide, and dragging a card is no harder than before (checked in iPad emulation with touch events).

### B-028 Keep the variable panel from hiding the map in iPad portrait  `P3`
- Added: 2026-12-01 · source: B-020 worker 261130-awake-carbon
- Done when: at 820x1180 with a variable selected, its panel and the variables it links to are visible at the same time (for example as a bottom sheet), checked in iPad emulation and in desktop at 1440x900 unchanged.
### B-029 Retake the user guide's screenshots on studio v0.8.0  `P3`
- Added: 2026-12-01 · source: B-024 worker 261201-proud-stone
- Done when: every screenshot in the user guide that shows a starter run, the simulate chart or the loop panel is retaken on v0.8.0 (or later) at the same size and theme; no image shows a value the text contradicts; the guide builds; deployed only on Steff's go.

### B-030 Keep Safari's edge swipe on the iPad from leaving the current step  `P3`
- Added: 2026-12-01 · source: B-020 attempt 2
- Done when: in iPad Safari, a swipe from the left or right screen edge, on the sidebar or the canvas, leaves the open step and model as they were, or a deliberate choice is written down that steps stay in browser history; checked in Device Hub.

### B-031 Make a tap on an arrow select it every time in iPad landscape  `P3`
- Added: 2026-12-01 · source: B-020 attempt 2 (1 of 30 gesture checks missed)
- Done when: the landscape gesture run in real iPad Safari selects an arrow by tap in 10 of 10 tries.

### B-033 Keep the formula's feedback visible above the iPad keyboard in landscape  `P3`
- Added: 2026-12-01 · source: Steff, split from B-020
- Done when: in real iPad Safari (Device Hub, iPad Air 11-inch, landscape) with the on-screen keyboard up, the ƒx field, its header and its whole feedback line(s) are visible at once (today 77 of 216 px of feedback show in the 266 pt left); portrait unchanged; screenshot of both.

### B-034 Size and centre the language and theme labels in the iPad top bar  `P2`
- Added: 2026-12-01 · source: Steff
- Done when: in real iPad Safari (Device Hub, iPad Air 11-inch, portrait and landscape) the labels of the language switch (`LanguageSwitch.tsx`) and theme switch (`ThemeSwitch.tsx`) use the same font size as the other top-bar buttons, and each label's centre lies within 1 px of its button's centre horizontally and vertically (measured with getBoundingClientRect); the 44 px touch targets stay; desktop Chrome and Safari unchanged; screenshot before and after.

### B-035 Add an actions menu next to each model name in the sidebar  `P2`
- Added: 2026-12-01 · source: Steff (screenshot of a "…" menu: Pin, Rename, Move to project, Delete)
- Done when: the "…" button beside each model in the sidebar's recent list (from B-021) opens a menu with Pin, Rename, Move to project (a submenu of the library's folders, `useLibrary` `folders` / `moveTo`) and Delete, separated by a divider, with icons as in the screenshot and no "Mark as unread"; Pin keeps a model at the top of the recent list across reloads and the item reads Unpin when pinned; Rename edits the name inline, Enter saves, Escape cancels, and Projects shows the new name; Move to project files the model in the chosen folder, visible under Projects; the same menu opens on right-click and works by keyboard (arrows, Enter, Escape) and on touch; hidden when `edition.projects` is set; labels in NL, EN and FR (i18n key test passes); unit tests for pin, rename and move through the functions the menu calls; `npm test`, `npx tsc -b` and `npm run build` pass; browser-checked in EN and NL.

### B-037 Edit the model's name directly in the title above the canvas  `P2`
- Added: 2026-12-01 · source: Steff
- Done when: on the map step, clicking (or tapping, or Enter on focus) the title in the top bar (`Topbar.tsx`, `meta.title`) turns it into a text field; Enter or blur saves to `meta.title`, Escape cancels, an empty name falls back to the previous one; the new name shows in the sidebar's recent list and in Projects; the field has an accessible name in NL, EN and FR (i18n key test passes); `npm test`, `npx tsc -b`, `npm run build` pass; browser-checked on desktop and iPad.

### B-038 Edit a variable's name directly on its card  `P2`
- Added: 2026-12-01 · source: Steff
- Done when: double-clicking (double-tap on touch, F2 or Enter on a selected card) a variable card's name on the canvas edits it in place; Enter or blur saves through the same `updateFactor` label patch as the side panel, so formulas using the old name are renamed; Escape cancels; an empty name keeps the old one; dragging and selecting the card still work; unit test that an in-card rename updates a formula; `npm test`, `npx tsc -b`, `npm run build` pass; browser-checked on desktop and iPad.

### B-039 Show variable names in formulas as pills in the card's colour  `P2`
- Added: 2026-12-01 · source: Steff
- Done when: inside the formula editor every variable name the formula uses is drawn as a pill whose background is that variable card's fill (`tintFill` from `src/lib/tints.ts`, the neutral fill for tint `none`), and the buttons in the list of available variables use the same pill colours; text stays readable (contrast at least 4.5:1) in light and dark theme; typing, the cursor, selection, undo and paste behave as in a plain text field; unknown names get no pill; screenshot light and dark.
- Notes: the editor is a plain `<textarea>` in `FormulaField` (`src/components/Inspector.tsx`), which cannot colour parts of its text; needs a highlight layer behind it or a small code-editor field.

### B-040 List the available variables in a vertical scrollable list  `P2`
- Added: 2026-12-01 · source: Steff
- Done when: below the formula field the available variables show one per line in a list with a fixed maximum height that scrolls when longer (a model with 20 causes scrolls, the panel does not grow past it); each row is a button reachable by keyboard; works with touch scrolling on the iPad; screenshot.

### B-041 Insert a clicked variable into the formula in square brackets  `P2`
- Added: 2026-12-01 · source: Steff
- Done when: clicking a variable in the list inserts `[Name]` at the cursor (replacing a selection) for every name, also one-word names, which `formulaName` writes bare today; the cursor lands after the closing bracket; the formula still evaluates the same (parser accepts bracketed one-word names); unit test for the inserted text and its evaluation; `npm test` passes.

### B-042 Open the formula editor in its own large window  `P2`
- Added: 2026-12-01 · source: Steff
- Done when: a button with an accessible name beside the formula field opens a large dialog (like the chart's full-screen view, B-023) with the formula editor on one side and all variables in a searchable column on the other; clicking a variable inserts it as in B-041, names show as pills as in B-039; the plain-language check and errors update as you type; buttons for the operators and functions the formula language supports insert them at the cursor; Escape or a close button returns to the panel with the formula saved; keyboard and touch work; labels in NL, EN and FR (i18n key test passes); `npm test`, `npx tsc -b`, `npm run build` pass; browser-checked on desktop and iPad.
- Notes: depends on B-039 and B-041 for pills and bracket insertion.

### B-043 Add constants, time and the classic system-dynamics functions to formulas  `P2`
- Added: 2026-12-01 · source: Steff (::chief, enriched)
- Done when: the formula language (`src/engine/formula.ts`, still its own parser, no `eval`) reads the constants `pi` and `e`, the run's `time` (current time unit), `dt` and `horizon`; the functions `root(x, n)` (nth root), `log(x)` (base 10), `floor`, `ceil`, `mod(a, b)`, `clamp(x, lo, hi)`, `and`, `or`, `not`, `choose(n, a, b, …)` (the nth value) and the test inputs `step(height, at)`, `ramp(slope, from, to)` and `pulse(height, at, width)`; a variable named like a constant still wins inside square brackets; each has a unit test with a hand-computed value; `docs/model-rules.md` and the user guide list them with one example each in NL, EN and FR; the plain-language check names them; `npm test`, `npx tsc -b`, `npm run build` pass.
- Notes: "nth function" is nth root plus `choose`, confirmed by Steff 2026-12-01. `step`, `ramp` and `pulse` are what modellers use to test a policy at a moment in time.

### B-044 Add a lookup (graph) function for non-linear effects  `P3`
- Added: 2026-12-01 · source: ::chief enrichment of Steff's "more complex functions"
- Done when: `lookup(x; 0,0; 50,40; 100,100)` returns the straight-line interpolation between the given points, flat beyond the first and last; points must rise in x or the check names the error; unit tests for inside, on a point and outside; the big formula editor (B-042) can draw the points as a small editable curve; `npm test`, `npx tsc -b`, `npm run build` pass.
- Notes: the table (graphical) function is how system dynamics expresses saturation and thresholds; it fits the studio's teaching aim better than nested `if`s.

### B-045 Add seeded random numbers that give the same run for the same link  `P2`
- Added: 2026-12-01 · source: Steff (::chief, enriched)
- Done when: formulas read `random(min, max)` (uniform) and `normal(mean, sd)`; each draw is made once per time unit and held through the RK4 sub-steps (`src/engine/stockflow.ts`), so halving `dt` does not change the run's character; the draws come from a seeded generator whose seed is stored in the model, so a reload, an exported file and a share link replay exactly the same run (unit test: two runs of one model are identical, a new seed differs); a "New draw" control next to the run picks a new seed and is one undo step; share-code size for every starter unchanged (`qr.test.ts` passes); labels in NL, EN, FR; `npm test`, `npx tsc -b`, `npm run build` pass.
- Notes: unseeded `Math.random` would make every share link and every projector demo show a different chart; per-sub-step draws would make the noise depend on `dt`.

### B-046 Add weighing and decision functions to formulas  `P2`
- Added: 2026-12-01 · source: Steff (::chief, enriched)
- Done when: formulas read `weigh(w1, x1, w2, x2, …)` (weighted average, weights need not sum to 1, all zero weights give the check's error), `score(x, worst, best)` (rescales a criterion to 0–100, reversed when worst > best) and `threshold(x, limit)` (1 at or above, else 0), so a variable can hold a decision rule built from criteria, weights and `if`/`and`/`or` (B-043); one starter or guide example shows a weighed decision driving a policy variable; unit tests with hand-computed values; the guide explains them in NL, EN and FR; `npm test` passes.

### B-047 Harden formulas, imports and the assistant against injection  `P2`
- Added: 2026-12-01 · source: Steff (::chief, enriched)
- Done when: a test fails the build if `eval`, `new Function`, `innerHTML` or `dangerouslySetInnerHTML` appears in `src`; a property test feeds the formula parser 10 000 random and hostile strings (very long, deep nesting, `__proto__`, `constructor`, unicode tricks) and it returns a tree or an error within 50 ms each, never throws or hangs; model import and share decoding drop `__proto__`, `constructor` and `prototype` keys (test); every CSV the studio writes prefixes cells starting with `=`, `+`, `-`, `@`, tab or CR with `'` (test); `index.html` ships a Content-Security-Policy that allows only the studio's own scripts and the browser still runs every step without CSP errors in the console; `npm test`, `npx tsc -b`, `npm run build` pass.
- Notes: the base is good: the parser never executes text, imports go through `normalizeModel` with size caps (agent scan 2026-12-01). B-048 and B-049 each add their own injection cases before they can close.

### B-048 Let a variable follow an uploaded data series (hosted edition)  `P2`
- Added: 2026-12-01 · source: Steff (::chief, enriched; scope answered 2026-12-01)
- Done when: in the hosted edition a member can upload a CSV, XLSX or JSON table (at most 5 000 rows, 20 columns, 2 MB, checked before parsing), pick a time column and a value column, and turn a variable into a **data variable** whose value at each time unit is the straight-line interpolation of the series (flat before the first and after the last row); the same series can be shown as reference data on the "Behaviour over time" chart next to the simulated line; parsing happens in the browser and the file never leaves the device; the series is kept only in models saved to Mijn modellen: share links and exported files carry the model without it, and a data variable without its series says so on its card and runs at its starting value, without errors; the studio offers this through an edition hook so the community edition shows nothing; injection cases: a table with `__proto__` headers, formula-like cells (`=HYPERLINK(...)`), HTML in labels and a 50 MB file are each handled safely (test); text from the file reaches the assistant only marked as data (test of the prompt it builds); the XLSX parser chosen has no open advisory in the GitHub advisory database on the day it is added; labels in NL, EN, FR; studio and hosted `npm test`, `npx tsc -b`, `npm run build` pass; browser-checked in the hosted mock.

### B-049 Read a Google Sheet into a data variable (hosted edition)  `P3`
- Added: 2026-12-01 · source: Steff (::chief, enriched; Google Sheets first, answered 2026-12-01)
- Done when: a member pastes the link of a Google Sheet that is shared "anyone with the link can view" and picks a tab and columns from lists; the coachsteff.live server side (not the browser) fetches it, only from `docs.google.com` addresses, read-only, capped at the B-048 limits, and returns a table that fills a data variable exactly as an upload does (B-048); the series is stored as a snapshot with its fetch date, a "Refresh" button fetches again, and the model runs offline from the snapshot; the person never types query text; a link to any other host, a private sheet, or an oversized sheet gives a clear message and no request beyond the allowlist (test); no credentials or tokens appear in the model, the share code or the assistant's context; Leverage and Leap only; browser-checked against a real public sheet.
- Notes: private sheets need Google sign-in (OAuth) and are a later item. Needs B-048 first; the server part lives with coachsteff.live/SiteBridge, outside this repo.

## Open
### B-051 Connect to public statistics and other APIs (hosted edition)  `P3`
- Added: 2026-12-01 · source: Steff ("Eurostat, Statbel and APIs later")
- Done when: (not yet defined)
- Checked: 2026-12-01, later than B-049; same rules as B-049 (server-side, allowlist, read-only, snapshot, pick-lists, no secrets in the model).

### B-050 Run a model many times and show the spread  `P3`
- Added: 2026-12-01 · source: ::chief enrichment (follows from B-045)
- Done when: (not yet defined)
- Checked: 2026-12-01. With random inputs one run says little; modellers run it 100 times and show a band (for example 10th to 90th percentile) on the chart. Needs B-045 first; decide whether it belongs in the workshop flow or behind ƒx.

### B-036 Let a variable be a subsystem  `P3`
- Added: 2026-12-01 · source: Steff
- Done when: (not yet defined)
- Checked: 2026-12-01, new; open questions: does a subsystem open as its own map inside the variable, how its inside drives the variable's value in the simulation, and how it is shared and exported.

### B-008 Code-review items deferred on purpose  `P3`
- Added: 2026-11-29 · source: code review of 28 Nov 2026, deferred in two handovers
- Done when: (not yet defined) — decide per item to do or drop: refuse arrows into exogenous and policy variables; Canvas ref writes during render; an accessibility pass; a fallback for `light-dark()`; Biome; component tests.
- Checked: 2026-11-29, still deferred; none of them blocks a workshop.

## Blocked
## Done
### B-020 Make the studio work on tablets such as the iPad  `P2`
- Added: 2026-11-30 · source: Steff
- Done when: in the iOS Simulator (iPad Air 11-inch, Safari) against the dev server, portrait (820×1180) and landscape (1180×820): every step (Projects, Models with framing, map, run and loops, Scenarios, Wind tunnel, Presentation) and every Settings section fit the screen with no clipped, overlapping or unreachable control, shown by one screenshot per step per orientation in `notes/b020/` (local); by touch alone you can open a starter, select and drag a card, draw an arrow, box-select, pan, pinch-zoom, open every menu and popover, run the simulation with a pulse, and open ƒx and type a formula with the on-screen keyboard covering nothing needed, each written as pass/fail in `notes/b020-ipad.md`; the touch gestures for pan versus box-select are named in the map hint in NL, EN and FR; a script run in the page at both orientations under `(pointer: coarse)` finds zero visible buttons, links, inputs or menu items smaller than 44×44 px (output in the notes); desktop at 1440×900 still behaves as before (mouse box-select, Space+drag pan); `npm test` and `npm run build` pass. Anything left unfixed is listed in the notes as a proposed backlog item.
- Notes: overlaps B-007's touch-device check; B-007 stays for Safari and Firefox on the desktop and phones. Touch panning already uses one finger on empty canvas (B-003), which may clash with box-select by touch.
- Started: 2026-11-30
- Notes: code merged to main (989ccc9): two-finger pinch, rest-then-drag box-select, double tap adds, 44 px targets under (pointer: coarse), "Your model" button below 1024 px, keyboard-aware layout, touch hint in NL/EN/FR; desktop pixel-identical; zero sub-44 px targets in both orientations. Criteria 1 and 2 fail on the letter: the iOS Simulator app is missing from Xcode on this Mac, so only portrait was seen in real Safari; landscape and every gesture ran in Chrome iPad emulation with real touch events. Evidence in `notes/b020-ipad.md` (local).
- Notes: 2026-12-01, Xcode 27 replaced Simulator.app with Device Hub (already installed), so the Simulator criteria can be met; Steff asked for special care on pinch and two-finger gestures.
- Notes: 2026-12-01 attempt 2 (d8b13d3, merged 63cb9a3, 168 tests, tsc, build): tested in real iPad Safari (Device Hub; real two-finger touches through an Xcode UI-test runner, method in project memory and `notes/b020-ipad.md`). Fixed: double tap, pinch starting on a marker or arrow, stray click after a pinch, keyboard detection and page jump, 34 px select. Pinch and two-finger pan pass every check, no page zoom; portrait 30/30, landscape 28/30. Every line passes except: in landscape the on-screen keyboard leaves 266 pt, so the formula's feedback is only partly visible (77 of 216 px); one arrow tap missed once in landscape (B-031); Safari's edge swipe goes back a step (B-030).
- Closed: 2026-12-01 · evidence: every Done-when line passes in real iPad Safari (see the attempt 2 note) except the landscape keyboard covering part of the formula feedback, which Steff split off on 2026-12-01 as B-033. Merged 63cb9a3.

### B-026 Make every starter's share link fit its QR code in NL and FR  `P1`
- Added: 2026-12-01 · source: B-025 test (sprint 261130-witty-ripple)
- Done when: B-025's test (`src/lib/qr.test.ts` on sprint/b025-qr-limit) passes for all 18 links with at least 100 characters of margin each; done first by leaving defaults and derivable fields out of the share payload (`src/lib/share.ts`), and only if that is not enough by shortening starter texts; a saved share link from v0.8.0 still opens; `npm test`, `npx tsc -b`, `npm run build` pass.
- Started: 2026-12-01
- Closed: 2026-12-01 · evidence: `share.ts` writes a packed format 1 (positional tuples, defaults as 0, positions rounded) and still reads the old object format; no starter text shortened. All 18 links fit with at least 155 characters to spare (tightest: AI adoption FR 2798 of 2953). A v0.8.0 link fixture decodes to v0.8.0's own model; all 18 starters round-trip; QR rendered in the browser for AI adoption FR and consultancy NL. 175 tests, tsc, build pass on main after the merge. Commit 0932f6e. Note: a new-format link opens only in a studio that has this change (ships with the next release).

### B-025 Keep every starter's share link within the QR limit  `P3`
- Added: 2026-11-30 · source: session 261130-vital-summit
- Done when: a test encodes every starter's share link, in NL, EN and FR, with the same function and error-correction level the share dialog uses (`src/lib/qr.ts`), and fails when any of the 18 does not fit; the limit comes from the QR library, not a hard-coded number; the test is shown to fail once against a deliberately over-long link (reported, not committed); all 18 pass; `npm test` passes and the test prints the remaining margin per starter.
- Notes: the consultancy starter is at 2854 of about 2891 characters in EN after the v0.8.0 rework; any longer text breaks its QR code.
- Started: 2026-11-30
- Notes: 2026-12-01, the test (43f5527, branch sprint/b025-qr-limit, not merged) works and fails on six real links: NL and FR of agency (-84, -289), AI adoption (-40, -271), consultancy (-129, -275) characters over the 2953 the library allows at level L. Merges with B-026.
- Closed: 2026-12-01 · evidence: `src/lib/qr.test.ts` encodes all 18 starter links with `qrMatrix(text, 'L')`, takes the limit from qrcode-generator, prints the margin per starter and language, and now also requires 100 characters of margin; it failed on six real NL/FR links before B-026 (output in the B-025 notes above) and passes after. Commit 43f5527, merged with B-026.

### B-007 Check the studio in Safari on the Mac and on a phone  `P2`
- Added: 2026-11-29 · source: handover (unverified in two handovers)
- Done when: in Safari on the Mac (current macOS) and in Safari in the iOS Simulator on an iPhone (portrait), each of these is written pass/fail in `notes/b007-safari.md`: open a starter, drag a card, draw an arrow, run the simulation with a pulse, ⌘C/⌘V a card within the tab and into a second tab (Mac only), open ƒx and type a formula; a screenshot per check in `notes/b007/` (local); anything that fails is listed there as a proposed backlog item. Firefox is out (Steff, 2026-12-01).
- Started: 2026-12-01
- Closed: 2026-12-01 · evidence: `notes/b007-safari.md` (local) records pass/fail per check with screenshots in `notes/b007/`. Mac Safari 27.3 on macOS 27.3: all six checks pass, including ⌘C/⌘V into a second tab. iPhone 18 Pro, iOS 27.0, Safari: opening a starter passes; dragging a card, drawing an arrow and the formula pass partly (the harness could not send a real release or the keyboard); the pulse fails because the inspector covers Increase/Decrease. The run tested v0.8.0, before B-020's touch fixes; the iPhone findings are B-032.

### B-024 Bring the user guide up to studio v0.8.0  `P2`
- Added: 2026-11-30 · source: session 261130-vital-summit (model review)
- Done when: the user guide (future-thinking-studio-docs) in every language it has says the studio recognises ten archetypes, named exactly as in the studio lexicon (`docs/lexicon.json`); it explains that a delayed arrow starts empty and that tied loops show as one period; every starter description or quoted behaviour matches v0.8.0 (consultancy has the moat and copycat loops), checked against `src/starters` and `docs/model-rules.md`; `grep -ri` for "four archetypes" and its NL/FR equivalents finds nothing; `npm run build` passes; deployed live with `npm run deploy -- --live` (Steff's go, 2026-12-01) and the changed pages checked on futurethinkingstudio.coachsteff.live/docs/.
- Notes: found in `en/guide/05-feedback-loops.md`; source of truth is `docs/model-rules.md` in the studio.
- Started: 2026-12-01
- Closed: 2026-12-01 · evidence: the guide exists in English only; 05-feedback-loops names the ten classic archetypes with a table, the glossary lists all ten in EN/NL/FR by lexicon term; 03-models says a delayed link starts empty, 04-simulate explains merged periods and R1+R2; starter stories rechecked by running the v0.8.0 engine (consultancy's moat and copycats, AI adoption's new curve, hover and loop examples); grep for four/vier/quatre archetypes finds nothing; build and 160 links pass; deployed live, and the live 05, 04 and 03 pages show the new text (checked with curl by the sprint lead). Commit 7b61899 in future-thinking-studio-docs, not pushed. Screenshots still show v0.7.5 runs: B-029.

### B-021 Delete a model from the sidebar's recent list  `P2`
- Added: 2026-11-30 · source: Steff
- Done when: each model in the sidebar's recent list offers Delete on right-click (context menu) and from a "…" button that appears on hover and on keyboard focus, opens with Enter or Space and closes with Escape; Delete asks for confirmation with the same text as on Projects (`projects.model.deleteConfirm`), then removes the model from the library and the list; deleting the open model leaves the studio on Projects or an empty model with no console error; the menu does not appear when the edition supplies its own projects list (`edition.projects`); the menu's labels exist in NL, EN and FR (the i18n key test passes); a unit test removes the open model through the same function the menu calls and checks the library and the recent list no longer hold it; `npm test`, `npx tsc -b` and `npm run build` pass; browser-checked in EN and NL.
- Notes: Projects already deletes via `remove()` in `src/components/LocalProjects.tsx`; the sidebar list is `useLocalRecent()` in `src/components/Sidebar.tsx`. An edition with its own projects lists its own, so the menu should only show where the studio's library owns the model.
- Started: 2026-11-30
- Closed: 2026-12-01 · evidence: Recent items offer Delete on right-click and from a "…" button on hover, keyboard focus and, on touch screens, always (b2c2f73); Enter opens the menu, Escape closes it and returns focus; the confirm text is `projects.model.deleteConfirm`, read back in EN and NL; deleting the open model leaves an empty untitled model, no console error; no menu when `edition.projects` is set (code); new key `shell.recent.actions` in NL, EN, FR; `useLibrary.test.ts` deletes through `deleteModel`, which Projects now shares. Space not exercised (the browser tool swallows it; native button). Commits f5b2f65, b2c2f73; main 168 tests, tsc, build pass after the merge.

### B-022 Keep each model's assistant conversation with that model  `P2`
- Added: 2026-11-30 · source: Steff
- Done when: in the hosted mock (`npm run dev:mock`, against the local studio), chat on model A, open model B (empty chat), back to A shows A's conversation, also after a reload; a brand-new model starts empty; deleting a model (Projects, and the sidebar once B-021 lands) removes its conversation from storage; storage holds one entry per model id, capped (oldest messages trimmed past a stated limit) so it cannot grow without bound; a hosted unit test covers switch, reload and delete; the conversation stays in the browser and is never written into the model file or a share link; hosted tests, `tsc` and build pass; studio tests pass if the studio needed a hook (e.g. a model-deleted event).
- Notes: the assistant is the edition's right-hand panel (`src/edition.ts`, around line 26), so the conversation may live in the host app; first find where it is stored, then key it by model id.
- Started: 2026-11-30
- Closed: 2026-12-01 · evidence: hosted `src/components/chatMemory.ts`, one localStorage key per model id (`fts-hosted-chat:<id>`), newest 60 messages kept, moved along on a model's first save, pruned when a model leaves the library, all wiped on sign-out; never in the model, a file or a share link. Browser-checked in the mock as a Leap member (A, B, back to A, reload, delete B). 9 unit cases; hosted 86 tests and tsc pass. Commit 5fbc436, merged to hosted main c52a7ae (not pushed, ships with the next hosted deploy).

### B-023 Show the "Behaviour over time" chart full screen  `P2`
- Added: 2026-11-30 · source: Steff
- Done when: the chart has a full-screen button with an accessible name and tooltip in NL, EN and FR; full screen shows the same series, colours, legend and time axis filling the viewport, with hover values still working; it is a modal dialog (focus moves into it, Tab stays inside, focus returns to the button on close); Esc and a close button return to the step with selection, time position and scroll unchanged; checked in the browser in light and dark, EN and NL, with a screenshot of each theme in `notes/b023/` (local); `npm test`, `npx tsc -b` and `npm run build` pass.
- Notes: the chart is `src/components/Timeline.tsx`.
- Started: 2026-11-30
- Closed: 2026-12-01 · evidence: a full-screen button beside the chart title ("Grafiek op volledig scherm / Show the chart full screen / Afficher le graphique en plein écran") opens `ChartDialog`, the same Timeline filling the viewport with hover and time scrubbing; focus moves in, Tab stays inside, focus returns to the button; Esc and Close leave the selected loop, time and three scrolled panels unchanged; screenshots light EN and dark NL in `notes/b023/` (local). Commit 7361ac0; main 168 tests, tsc, build pass after the merge.

### B-018 Make the help panel follow whatever is selected  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: the right-hand help section always shows help for the active item, explaining what it does and why it matters: the selected variable, link, loop, stock, flow, scenario, strategy or indicator, and the step itself when nothing is selected; every step (Projects, Frame, Map, Run, Loops, Scenarios, Wind tunnel, Present) has such an entry; a test fails when a selectable item type has no help text in NL, EN or FR; checked in the browser by clicking through each step.
- Notes: help texts today cover frame, factor, link, loop, role, indicator, note and title (`src/i18n/messages/help.ts`).
- Closed: 2026-11-30 · evidence: one help box (`HelpBox`) explains what is selected, else the step. Models: a stock, a flow (a variable whose arrow runs into a stock), an endogenous, policy or exogenous variable, a same or opposite link, a reinforcing or balancing loop, a comment; clicking a field in the panel still explains that field. Scenarios: an axis (critical uncertainty) or a scenario, in a help box under the side panel. Wind tunnel: a strategy, a scenario row or the indicators, in a new right-hand column. Projects and Presentation explain the step. The steps today are Projects, Models (framing, map, run and loops live here), Scenarios, Wind tunnel and Presentation; Settings explains itself. Ten new topics in NL, EN, FR; `help.test.ts` fails when a step or a selectable item has no help in a language (119 tests). Browser-checked by clicking through every step, in EN, with NL and FR read back.

### B-002 The assistant can do everything the user can do  `P1`
- Added: 2026-11-29 · source: Steff · scoped 2026-11-29 (Steff): every action a user can take, the assistant can take too; only for Leverage and Leap members; it works on anything, not only the open map.
- Done when: in the hosted edition a signed-in Leverage or Leap member can ask the assistant to do, in words, anything the interface lets them do, and it does it on screen: variables (add, rename, delete, kind, role, starting value, tint, formula), causal links (draw, delete, polarity, strength, delay, exact rate), comment boxes, framing fields, loop names, running the simulation with pulses and reading the results, scenarios (axes, names), the wind tunnel (strategies, ratings), presentation, opening, creating and saving models (library, starters, archetypes) and the settings; each change it makes is one undo step; Learn members and signed-out visitors get no assistant at all, enforced on the server (the assistant's tiers) as well as in the page; a test lists the studio's actions and fails when a user action has no assistant action; checked in the hosted mock and on the live site.
- Notes: likely shape: the studio exports one action API over its stores (`useStudio`, library, preferences) that the interface and the assistant share; the hosted assistant offers those actions as tools to the model through SiteBridge and runs the tool calls in the browser. Outside agents over MCP can come later on the same action API.
- Closed: 2026-11-30 · evidence: studio v0.6.0 (one action API, 36 actions with the library ones, a coverage test over every store method, 110 tests); SiteBridge CS-Workx/sitebridge#239 merged (03f09c7, opt-in `assistant.actions`) and coachsteff.live redeployed on it; hosted on v0.6.0 and deployed (`index-CtpqNX_4.js`) with 4 library actions of its own; coachsteff-live `site.yaml` `actions: true` and a coach-by-default prompt (fb98c5b). Checked live: a signed-out call is refused (401); Steff confirmed on the live site, signed in, that the assistant makes the changes asked for, each undone in one step.

### B-009 Remove "My models" from the user menu  `P2`
- Added: 2026-11-29 · source: Steff (screenshot of the hosted user menu)
- Done when: the avatar menu in the hosted edition shows no "Mijn modellen / My models / Mes modèles" entry in any language; saved models stay reachable from the Projects step; checked in the browser; hosted tests and build pass.
- Notes: the menu lives in `future-thinking-studio-hosted/src/main.tsx`, the panel in `src/screens/LibraryPanel.tsx`.
- Closed: 2026-11-29 · evidence: the avatar menu now holds My account, Settings and Log out; the "Mijn modellen / My models / Mes modèles" entry and its key are gone (`AccountButton.tsx`, `messages.ts` in the hosted repo). Saved models stay on Projects. Browser-checked in the hosted mock as a Leap member against the local studio; hosted 70 tests and type check pass. Ships with the next studio release: the hosted change is uncommitted until then.

### B-010 Add a Settings entry to the user menu  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: the avatar menu has a "Settings" item (NL/EN/FR labels) between "My account" and "Log out" that opens the settings panel of B-011; checked in the browser.
- Notes: depends on B-011.
- Closed: 2026-11-29 · evidence: "Instellingen / Settings / Paramètres" sits between My account and Log out and opens the settings panel (`setScreen('settings')`). Browser-checked in the hosted mock. Ships with the next studio release: the hosted change is uncommitted until then.

### B-011 Build a settings panel with sections in a side list  `P2`
- Added: 2026-11-29 · source: Steff (reference: Vidgrove's settings screen)
- Done when: a settings panel opens with a left list of sections, each with a title and a one-line description, grouped under headings, and the chosen section's content on the right; at least Appearance (light, dark, system, as the current toggle does) and Language are real sections that change the studio live and are remembered on reload; reachable in the community edition too (it has no user menu); checked in the browser in NL, EN and FR.
- Closed: 2026-11-29 · evidence: Settings is a panel: on the left the sections under headings (General: Appearance, Language; Modelling: Diagram, Charts, Exporting images for members; the edition's own, e.g. Account: Profile; Info: About), each with a one-line description; on the right the chosen section with its title and description. Appearance (system, light, dark) and Language change the studio live and survive a reload; the last section chosen is remembered for the tab. Editions add sections with `settingsSections` (replaces `SettingsSection`; README updated). Reachable from the sidebar in the community edition. Browser-checked in NL, EN and FR (section names read back in each), light and dark. Studio 102 tests, type check and build pass.

### B-012 Add an About section to the settings panel  `P2`
- Added: 2026-11-29 · source: Steff (reference: the Dayshade "Designed by CoachSteff" card)
- Done when: Settings has an About section showing the studio name and version, the licences (code and content, as in LICENSE and LICENSE-CONTENT.md) with a GitHub link, and a "Designed by CoachSteff" card with the CoachSteff logo, a short line about Steff and a "Visit coachsteff.live" link; texts in NL, EN and FR; checked in the browser.
- Notes: depends on B-011.
- Closed: 2026-11-29 · evidence: About shows the studio mark, "Future Thinking Studio" and the version from package.json (0.4.1 at the time), the code licence (AGPL-3.0-or-later) and the content licence (CC BY-SA 4.0) with links to LICENSE and LICENSE-CONTENT.md on GitHub, a GitHub link, and a "Designed by CoachSteff" card with the CoachSteff logo (from Dayshade, drawn as a mask so it follows light and dark), a short line about Steff and a "Visit coachsteff.live" button; NL, EN, FR. Browser-checked in light and dark.

### B-014 Add a setting for drop shadows behind canvas cards  `P3`
- Added: 2026-11-29 · source: Steff
- Done when: Settings > Appearance has an on/off option for card shadows; switched on, every card on the canvas casts a soft shadow in light and dark; the choice is remembered on reload and does not end up in saved model files or exports; checked in the browser.
- Notes: depends on B-011.
- Closed: 2026-11-29 · evidence: Settings > Appearance > Card shadows, on or off (default off). On, variables and comment boxes on the canvas get a soft two-layer shadow that is visible in light and dark (`--card-shadow` in index.css, set through `data-card-shadows` on <html>). It is a browser preference, so it never enters model files; image exports keep their own shadow setting. Remembered on reload (browser-checked). Note: cards used to carry a barely visible fixed shadow; with the setting off they are now flat.

### B-015 Add a setting for the interface font size  `P3`
- Added: 2026-11-29 · source: Steff
- Done when: Settings > Appearance offers at least three text sizes (smaller, default, larger); the whole interface, panels and canvas cards included, scales with it without clipped or overlapping text; the choice is remembered on reload; checked in the browser at the smallest and largest size.
- Notes: depends on B-011.
- Closed: 2026-11-29 · evidence: Settings > Appearance > Text size: smaller (87.5 %), default, larger (112.5 %), set as the root font size so every rem-based part scales; the canvas zooms by the same factor (and its fit and empty-canvas zoom follow it), so cards grow whole instead of clipping their text. The sidebar brand moved from px to rem so it no longer wraps at the smaller size. Remembered on reload. Browser-checked at the smallest and largest size.

### B-016 Add a button to collapse the left sidebar  `P2`
- Added: 2026-11-29 · source: Steff (reference: an icon rail with a sidebar toggle)
- Done when: a sidebar toggle button collapses the left sidebar to a narrow icon rail and expands it again; the steps stay reachable from the rail with tooltips; the choice is remembered on reload; the canvas uses the freed width; checked in the browser.
- Closed: 2026-11-29 · evidence: a "Collapse sidebar" button at the bottom of the sidebar folds it to the icon rail and back (PanelLeftClose / PanelLeftOpen); on the rail every step shows its name and hint as a tooltip; the choice is remembered on reload; the canvas takes the freed width. Below md the sidebar is the rail anyway and the button hides. Browser-checked collapsed and expanded after a reload.

### B-017 Rename the share and export menu to "Share", or give it a clearer icon  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: the top-bar button that opens save, open, share link and QR reads "Share" / "Delen" / "Partager" (or carries a share icon with that tooltip and accessible name); checked in the browser in NL, EN and FR.
- Closed: 2026-11-29 · evidence: the top-bar button now reads "Delen / Share / Partager" with a share icon (the label shows from lg up, the icon always), with tooltip "Save, export, open and share" and the same accessible name in each language; it no longer repeats the model's title. Browser-checked in NL, EN, FR.

### B-019 Align the assistant's Send button with the prompt field  `P2`
- Added: 2026-11-29 · source: Steff (screenshot: the button sits below the field's centre line)
- Done when: the Send button's vertical centre matches the prompt field's at one line and stays aligned (centred or bottom-aligned, consistently) as the field grows to several lines; checked in the browser in light and dark.
- Notes: the assistant input lives in `future-thinking-studio-hosted`.
- Closed: 2026-11-29 · evidence: the prompt field starts one line high, the same 36 px as the Send button at default size, and grows with what is typed up to about eight lines, then scrolls; the button stays bottom-aligned. Measured in the hosted mock at the larger text size: one line, field centre 734.0 px and button centre 734.3 px; four lines, field 106 px high with both bottoms at 754.5 px; emptied, back to one line. Checked in light and dark. Ships with the next studio release: the hosted change is uncommitted until then.

### B-001 Show the AI assistant on every step, not only the map  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: the assistant opens from Projects, Scenarios, Wind tunnel and Present as well as the map, and its question carries that step's context (e.g. the active scenario or strategy); checked in the browser in the hosted edition.
- Closed: 2026-11-29 · evidence: the edition's `Aside` (was `MapAside`) now sits beside every step, hidden only while presenting full screen; the studio exports `currentView()`, which names what is on screen: the selected variable, arrow, loop or comment on the map; the axes and four scenario names on Scenarios; every strategy's rating per scenario with its verdict and the indicators in the wind tunnel; the slide number and title in Present. The hosted assistant sends it as `view` inside `context` (no SiteBridge change: context is any JSON object), and docs/model-rules.md tells the assistant what `view` means. Browser-checked in the hosted mock (`?mock=assistant`, against the local studio): the assistant opened and answered on Projects, the map (Marketing push selected), Scenarios, Wind tunnel and Present (slide 2 of 4), and each answer echoed the matching view. Studio 99 tests (new: the view per step), hosted 70 tests, type checks and build pass. The hosted change needs a studio release before it can ship: it is uncommitted in the hosted repo until then.

### B-006 Export the model as SVG or PNG  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: an export action on the map downloads an SVG and a PNG of the current model; both files open outside the studio and show every variable, link, polarity and loop marker; checked on a starter.
- Closed: 2026-11-29 · evidence: "Exporteren als afbeelding (SVG)" and "(PNG)" in the model menu (the share/export menu under the model's name, reachable from the map; NL, EN, FR). The image is drawn from the model in the light colours, not copied from the screen: title, every variable in its tint, every arrow with polarity and delay marks, loop markers R/B, text boxes; the PNG is the same picture at twice the size. `src/lib/exportImage.ts`, three tests (every starter: all variables, arrows, polarities and markers; XML-safe text; label wrapping). The agency starter's SVG passes xmllint and renders in macOS Quick Look with all 9 variables, 13 arrows and R1, B1, B2, B3 (`notes/b006-agency-export.svg` and `.png`, local). The PNG is built in the browser (1704×1674, 234 KB); the browser pane itself saves no downloads, so the click-to-file step is unverified there. 98 tests, type check and build pass.

### B-005 Snap cards into alignment while dragging  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: dragging a card near another card's horizontal or vertical centre line snaps it onto that line with a faint guide shown; away from any line the card moves freely without snapping; checked in the browser.
- Closed: 2026-11-29 · evidence: while a variable is dragged, its centre snaps onto another variable's vertical or horizontal centre line within 7 screen pixels (each direction on its own, nearest card wins) and a faint dashed guide is drawn between the two; further away it moves pixel-exact without snapping; in a group drag the card under the pointer snaps and the group keeps its shape. `snapCard` in src/canvas/geometry.ts with two tests. Browser-checked on the agency starter: Klantverloop held near Werkdruk's line snapped to its exact y with one guide; moved away it followed the pointer exactly with no guide; release cleared the guide. 95 tests, type check and build pass.

### B-003 Drag-select variables and links, and move the selection  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: dragging on empty canvas draws a selection rectangle that selects every variable and link inside it; dragging any selected variable moves the whole selection with links following; clicking empty canvas or Escape clears it; ⌘C/⌘X/⌘V copy, cut and paste the whole selection with the links between them (the clipboard format, `src/lib/clipboard.ts`, already carries several cards); checked in the browser; tests and build pass.
- Closed: 2026-11-29 · evidence: a mouse drag on empty canvas draws a selection box that picks every variable and text box wholly inside it, with the arrows between those variables; dragging one of them moves all, arrows following, as one undo step; arrow keys nudge the group, Delete removes it; ⌘C/⌘X/⌘V copy, cut and paste the group with its arrows, and a paste of several cards stays selected as a group; Escape or a click on empty canvas clears it. Panning moved to two-finger scroll, Space+drag, the middle button and a finger on touch; the map hint says so in NL, EN and FR. Browser-checked on the agency starter (select two, drag both, copy and paste, cut and paste back in place, Escape, click to clear, Space+drag pans). 93 tests (new: group select, nudge, delete and undo; paste selects the group), type check and build pass.

### B-004 Flatten the link curvature  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: new and existing default links on a starter map bulge visibly less than in the current build (side-by-side screenshot before/after); links Steff reshaped by hand keep their shape; tests and build pass.
- Closed: 2026-11-29 · evidence: default bow halved (`DEFAULT_CURVATURE` 0.25 to 0.12, every starter link's curvature halved with its sign kept, so two-way lenses still open to opposite sides); the arrow geometry itself is unchanged, so a link reshaped by hand keeps its stored curvature and skew and draws as before. Side-by-side of the agency starter at the same view in `notes/b004-before-after.png` (local, git-ignored). 92 tests, type check and build pass. Models saved before this keep the bows they were saved with.

## Dropped
### B-013 Add the other lexicon languages to the interface  `P3`
- Added: 2026-11-29 · source: Steff
- Done when: the language picker offers DE, ES, IT, PT, PL, RO, UK and RU next to NL, EN and FR; every interface message has a translation in each (no fallback to English, checked by a test over all message keys); systems thinking terms match `docs/lexicon.json` for that language (checked by a test on the studio i18n keys the lexicon names); the six starters are translated or clearly fall back; checked in the browser in at least DE and UK (Cyrillic).
- Notes: the language switch is three buttons today; with eleven languages it likely becomes a menu, possibly inside B-011's Language section.
- Dropped: 2026-11-29 · reason: Steff keeps the interface to NL, EN and FR for now; the lexicon keeps its 11 languages. Reopen when that changes.
