# Progress — Future Thinking Studio

Chronological spine of the project. Append a block at every milestone; never rewrite earlier blocks.

## 2026-11-28 13:17 — Redo built and published (phases 1 to 6)
- Done: review of the first (AI-built) attempt and a phased plan (local in `notes/`); foundation in the
  CoachSteff Studio look with NL/EN/FR; Map canvas with always-curved, reshapable causal links on four
  connector bullets; Run with predict-first, pulses and a behaviour-over-time chart; Feedback loops with loop
  markers, dominance band and system archetypes; Scenarios (2x2 matrix on two exogenous variables) and Wind
  tunnelling (strategies on policy variables, ++ to −− ratings, robustness); Present mode; model files, share
  links (`?m=`), starter links (`?starter=`) and QR codes; six starters in NL/EN/FR; Framing fields; standard
  systems thinking terminology throughout.
- Published: clean single-commit history on `main` at https://github.com/CoachSteff/future-thinking-studio;
  full history kept locally as `archive/private-history`. Live at https://futurethinkingstudio.coachsteff.live
  (a static site on Steff's server).
- Verified: 44 tests pass; build passes; live site answers 200 with a valid certificate and serves the same
  build hash as local `dist/` (`index-BOJYyhk2.js`); starter link, QR dialog and loops step checked live.
- Next: make the feast-or-famine, discount and shop starters follow the strategy rule; run a first workshop.
- Risk: not yet tested with real participants; loop dominance is an approximation.

## 2026-11-28 14:30 — Strategy rule everywhere, chart range preference
- Done: the freelancer, discount and shop starters got a policy variable each (protected selling time, pricing
  discipline, safety stock policy); their strategies now set only that variable, and the shop's "Holiday demand
  spike" (an exogenous change, not a choice) became "Keep a safety stock". The strategy test covers every starter
  and forbids `bias` pushes. The behaviour-over-time chart zooms in on the range the lines use by default, with a
  Zoomed / Full toggle remembered in the browser. Fixed a React key warning in the framing step.
- Verified: 44 tests pass; build passes; chart checked in the browser in both modes.
- Next: deploy; decide the split between the open community edition and the hosted edition (sign-in through
  coachsteff.live, profiles, Settings, model library); run a first workshop.

## 2026-11-29 07:43 — Code review fixes (uncommitted)
- Done: fixes from a pasted code review on top of v0.2.3: QR dialog render loop; hardened model loading
  (horizon cap 120, field-by-field validation, dedupe, 2 MB decompress cap, 10 MB file cap); `tidyReferences`
  after deleting a factor or changing its role; archetype pairing for shifting the burden; loop search pruned and
  capped after sorting; drag performance (`src/lib/modelKeys.ts`); live sliders that commit on release
  (`src/lib/useSlider.ts`); pointercancel and listener cleanup in canvas and timeline; present mode keys; storage
  guards; dead i18n keys and phase scaffolding removed; `src/engine/xmile.ts` removed (Steff).
- Done (Steff's calls): loop dominance is length-neutral (geometric mean per link); broken `?m=` or unknown
  `?starter=` links show a dismissible notice in NL/EN/FR; agency starter retuned (quality 0.6, word of mouth
  0.8, clients to word of mouth normal) so R1 leads to about month 10, then B2, then B1 from about 19.5; B2 named
  Reputation brake / De reputatierem / Le frein de la réputation.
- Verified: 58 tests pass, tsc and vite build clean, checked in the browser.
- Next: commit, tag, bump the tag in the hosted repo, deploy the hosted repo.

## 2026-11-29 — v0.2.4 shipped to GitHub; new sidebar (v0.2.6)
- Done: the code review fixes committed in six commits, pushed and tagged v0.2.4.
- Done (Steff's sketch and answers): a new sidebar in both editions. New model opens a blank canvas (also on a
  first visit); Projects holds your own models in folders, with the starter models as a fixed folder beside an
  edition's own folders (the hosted archetypes); the model steps are renamed in NL/EN/FR (Models, Scenarios,
  Windtunnel, Presentation); Framing is no longer a step, its fields live in the side panel and `#/frame` opens
  Projects; Recent lists the last eight models with a dot beside the open one; Settings holds language,
  appearance and chart range. The community edition keeps models in a browser library (`src/store/useLibrary.ts`,
  autosaved after a pause; an untouched blank canvas is not kept). Editions get `projects` (panel, recent list,
  open) and `SettingsSection`; the open model is known by `useStudio.docId`.
- Hosted: Mijn modellen is the Projects panel, the archetypes a starter folder, profile under Settings, old
  `#/x-library` and `#/x-settings` addresses redirect. The archetype "Bewaar een kopie" button is gone.
- Verified: studio 58 tests, hosted 69 tests, type checks clean; both editions checked in the browser (hosted
  against the mock API).
- Next: deploy the hosted edition on v0.2.6 to the live site after Steff's go.
- Note: tag v0.2.5 holds only a file rename (an incomplete commit) and does not build; use v0.2.6.

## 2026-11-29 — v0.3.0: the stock-flow engine
- Why (Steff): the 0..1 tendency engine pulled every variable back to its starting value, so a reinforcing
  loop plateaued without anything in the model to stop it. That undercut the core workshop lesson (people
  forget limits and dream themselves rich).
- Done: a stock-flow engine (`src/engine/stockflow.ts`): stocks accumulate, auxiliaries follow their causes,
  no limits the model does not set; schema 2.0.0 with real values, older files converted on reading; simple
  choices with exact values, limits and formulas behind ƒx (`src/engine/formula.ts`, a parser that can only
  compute); loop dominance after Loops That Matter; an automatic chart scale; a hint on loops without a stock;
  BETA label; the six starters rebuilt with a story test each; the rules written up in `docs/model-rules.md`
  and exported as `MODEL_RULES` for the assistant. Archetype detection leaves immediate drains out and judges
  fast and slow by the total delay round a loop. Clipboard copy and paste of cards (v0.2.x on main).
- Steff's calls: system dynamics terms; variables auxiliary by default (a stock is a deliberate step, after
  "all stocks" proved unbrakable); minimum 0 by default, may go negative; ƒx instead of %; old engine dropped.
- Hosted: the ten archetypes rebuilt for stock-flow; the assistant gets the rules with every question (the
  coachsteff.live server still has to use them); the automatic chart setting is kept with the account.
- Verified: studio 92 tests, hosted 70; browser checks of the pub, a formula S-curve, the agency in NL and an
  archetype with the mock account.
- Next: deploy after Steff's go; the coachsteff.live assistant endpoint should use the `rules` field.

## 2026-11-29 11:57 — v0.3.0 live, the assistant reads the studio's rules
- Done: hosted edition on studio v0.3.0 deployed live (build index-PZpkJmKL.js); the site backend PR #237 merged
  (3b8c38a) so a connected app's assistant takes the app's `rules` as reference; coachsteff.live redeployed
  with it. Backlog (BACKLOG.md, started by another session) groomed: B-003 now includes multi-card
  copy and paste, B-007 (browser and touch checks) and B-008 (deferred review items) added.
- Verified: studio 92 tests and build, hosted 70 tests, both on main; live site and coachsteff.live answer 200;
  the assistant route answers 401 without a session.
- Not verified: an assistant answer signed in (needs Steff's account); Safari, Firefox, touch (B-007).
- Next: the backlog, from B-004 (link curvature) and B-003 (drag-select).

## 2026-11-29 — v0.4.0: working the backlog
- Done: B-004 links bow half as much (new and starter links; hand-shaped ones untouched); B-003 a selection
  box on empty canvas picks several cards with their arrows, which move, nudge, delete, copy, cut and paste
  as one (panning moved to two-finger scroll, Space+drag, middle button and touch); B-005 a dragged card
  snaps onto another card's centre line with a faint guide; B-006 the share menu exports the diagram as SVG
  and PNG, drawn from the model in light colours; B-001 the edition's `Aside` (was `MapAside`) sits beside
  every step and `currentView()` tells an assistant what is on screen. The freelancer starter retuned so the
  protected outreach habit also earns more cash. A multilingual lexicon (docs/lexicon.*) for translations.
  the site backend tagged so pinned sites get the assistant rules.
- Steff's calls: retune the freelancer; keep the lexicon in the repo; flatter links look right.
- Verified: 99 tests, type check and build; each item browser-checked (B-001 in the hosted mock against the
  local studio, on all five steps).
- Not verified: an image download in a normal browser (the pane saves none); Safari, Firefox, touch (B-007).
- Next: hosted edition onto v0.4.0, then deploy on Steff's go.

## 2026-11-29 13:16 — v0.4.0 live
- Done: hosted edition moved to studio v0.4.0 (704d9ed) and deployed live (build index-ZrC7PZ89.js); its
  signed-out text now says the assistant helps at every step (ca4a705, NL/EN/FR).
- Verified: hosted 70 tests and build in the deploy; live page serves index-ZrC7PZ89.js and shows the new line;
  the assistant route answers 401 without a session.
- Not verified: an assistant answer signed in on the live site; image download in a normal browser; B-007.
- Next: the backlog's Ready list (B-007, then B-009 to B-019 added by other sessions today).

## 2026-11-29 13:45 — Links are same or opposite
- Done (Steff): polarity is never positive or negative. Settings choose the arrow marks, + / − (system dynamics,
  default) or s / o (Senge), kept in the browser; canvas, link panel, loop paths and SVG/PNG export follow.
  NL says "de relatie is gelijk / tegengesteld"; EN same / opposite; FR même sens / sens opposé. Help, model
  rules, README and the lexicon (v1.1.0: `same-direction`, `opposite-direction`, old terms on the avoid lists)
  updated.
- Verified: 99 tests, tsc clean; canvas marks and link panel checked in the browser in both notations, NL and EN.
- Not verified: the lexicon terms in de, es, it, pt, pl, ro, uk, ru (written without a native speaker).
- Next: Steff checks the live assistant signed in and a PNG download in her own browser; then B-007.

## 2026-11-29 14:30 — v0.4.1: exports for members
- Done (Steff): exported images have a transparent background and the line "Future Thinking Studio ©
  CoachSteff.live", also written into the file metadata (SVG Dublin Core, PNG iTXt). Editions can let a person
  style exports (`useExportStyling`): light or dark, shadows, copyright line on or off; the hosted edition allows
  it for Leverage and Leap. The share menu widens to its labels. Also in this release: links are same or opposite
  (gelijk / tegengesteld), with + / − or s / o as the arrow marks.
- Verified: studio 102 tests, tsc and build; hosted 70 tests against the local checkout; in the hosted mock a
  Leap member sees the export settings and a Learn member does not; four export styles rendered; a PNG with the
  metadata decodes with a transparent corner.
- Not verified: a real download in a normal browser of the new files; Safari, Firefox, touch (B-007).

## 2026-11-29 15:30 — v0.5.0: settings panel, sidebar, Share
- Done (backlog): a settings panel with sections in a side list (B-011), About with version, licences and the
  CoachSteff card (B-012), card shadows (B-014) and text size (B-015) under Appearance, a collapsible sidebar
  (B-016), a Share button (B-017); in the hosted edition the user menu drops My models and gains Settings (B-009,
  B-010) and the assistant field grows from one line level with Send (B-019).
- Breaking for editions: `SettingsSection` became `settingsSections` (README updated).
- Verified: studio 102 tests, tsc, build; hosted 70 tests and type check against the local checkout; every item
  browser-checked in the hosted mock (NL/EN/FR, light and dark, text sizes small and large).
- Next: B-018 (help follows the selection), B-013 (more languages), B-007 on Steff's devices.

## 2026-11-29 18:00 — v0.6.0: the assistant can do what a person can do
- Done: one action API (`src/lib/actions.ts`, B-002): 33 studio actions plus 3 for the browser library, each
  with a schema that AI function calling accepts and each change one undo step; editions add their own through
  `Edition.actions`; a coverage test fails when a store method has no action and no reason. The interface opens
  in English on a first visit.
- Elsewhere: the site backend passes the calls through, opt-in per app (backend #239); the hosted edition
  runs them in the browser for Leverage and Leap members.
- Verified: studio 110 tests, tsc, build; hosted 70 tests against the local checkout; in the hosted mock the
  assistant adds a variable (undone in one step) and starts a simulation.
- Not verified yet: a live check with the production model.

## 2026-11-30 — v0.6.1: arrows above loop labels, markdown for editions
- Done: loop labels are drawn under the arrows and the selected arrow above the rest, so a label no longer
  covers a curve handle; the markdown renderer reads fenced code blocks and is exported (`Markdown`), which the
  hosted assistant now uses for its answers.
- Verified: 111 tests, tsc, build; in the hosted mock the selected arrow is drawn last and the labels first.

## 2026-11-30 — v0.7.0: levels that fill, settings that push
- Done: a plain variable (no unit, no formula) is a level from 0 to 100, read against the middle: a cause pushes
  it from 50 by 110/130/160 % of its own distance from the middle and it moves there with a lag of 2 time
  units. Reinforcing loops fill up in an S-curve, balancing loops settle (longer with a delay), a setting of 80
  pushes from the first month. An index stops at 100 unless "May grow above 100". Variables with a unit or
  formula keep the exact stock-and-flow rule. Cards fill from the bottom during a run. Discount spiral and AI
  adoption starters retuned; `docs/model-rules.md`, help and the assistant's actions rewritten.
- Verified: 116 tests, tsc, build; the AI adoption starter in the browser (safety to 0 by month 18, real
  adoption 14 at 36; coaching first reaches 100).
- Breaking: saved models with plain variables behave differently.
- Next: the user guide (docs repo) still describes the old rule.

## 2026-11-30 — v0.7.1: ƒx help on limits
- Done: the ƒx help says an index runs from 0 to 100 unless it may grow above; with a unit there is no upper
  limit by default. Found by the user guide session (docs commit 7e7d95e).
- Verified: 116 tests, tsc, build.

## 2026-11-30 — v0.7.2: stocks as a ring
- Done: cards no longer fill during a simulation (it repeated the bar and made cards unreadable); a stock
  shows its level as a ring, every other variable keeps its bar. Help texts (NL/EN/FR) and model-rules updated.
- Verified: 116 tests, tsc, build, checked in the local studio.

## 2026-11-30 — v0.7.3: No limits
- Done: a "No limits" switch beside the chart lets every variable run past 0 and 100 (and its own limits) for
  the run; the model and the wind tunnel keep their limits; the assistant's simulate follows the switch.
  "Can exceed 100%" (default off) moved from behind ƒx to under the start slider.
- Verified: 117 tests, tsc, build, checked in the local studio.

## 2026-11-30 17:22 — Handover: polarity wording audit
- Done: v0.7.3 live (studio tag v0.7.3, hosted 7a1a900 deployed). Audited Steff's remark that links are
  never "positive" or "negative": the Settings switch + / − versus s / o already exists, and the lexicon's
  same-direction and opposite-direction entries carry "avoid: positive/negative" in all 11 languages.
- Gaps found, not yet fixed: docs/model-rules.md line 148 says "a negative arrow"; the lexicon's
  `polarity` entry has no `avoid` field in any language.
- Next: close those two gaps, then a full wording sweep (see HANDOVER.md).

## 2026-11-30 17:40 — Sidebar toggle by the logo, collapsible side panel
- The sidebar toggle sits beside the logo (as on coachsteff.live); folded to the rail, the logo turns into the
  expand button under the pointer. BETA moved beside STUDIO so the name stays on one line.
- The Map step's side panel folds to a narrow strip like the hosted assistant's, naming what is selected;
  remembered in the browser, and the assistant's change_settings has panel_collapsed.
- Hosted: "My account" opens the profile page on coachsteff.live (/account/settings, per language).
- Verified: 117 tests, tsc, build, checked in the browser at 1440x900; hosted 75 tests and tsc.

## 2026-11-30 17:50 — Polarity wording: no link is positive or negative
- Steff confirmed "Same" / "Opposite" for links. model-rules.md: Churn is drawn as an opposite (− or o) arrow.
- Lexicon 1.2.0: `polarity` gets a disambiguation and `avoid` ("positive or negative polarity" and equivalents)
  in all 11 languages. Code comments and a test name say opposite instead of negative.
- Swept: interface messages (only "May go below zero" remains, about values), the assistant's actions and rules,
  the hosted src, the live prompt in site.yaml, the user guide (one example fixed). 117 tests, tsc, build.

## 2026-11-30 — v0.7.4: sidebar toggle by the logo, folding side panel, same/opposite wording
- Done: the sidebar toggle sits beside the logo; the Map step's side panel folds to a strip; hosted "My account"
  opens the profile page; no surface calls a link positive or negative (lexicon 1.2.0).
- Verified: 117 tests, tsc, build; hosted 75 tests and tsc.

## 2026-11-30 18:30 — B-018: help follows the selection
- Done: a help box on every step explains what is selected (variable by kind or role, link, loop, comment,
  scenario axis, scenario, strategy, indicators) or else the step itself. New column on Wind tunnel.
- Verified: 119 tests, tsc, build; browser-checked each step in EN, NL and FR read back.

## 2026-11-30 — v0.7.5: help follows the selection
- Done: B-018, a help box on every step for what is selected, or the step itself.
- Verified: 119 tests, tsc, build; hosted 75 tests and tsc.

## 2026-11-30 21:00 — Model review with simulations; engine, detector and all 16 models retuned
- Done: every provided model (6 starters, 10 hosted archetypes) run through the engine and reviewed; none told
  its story cleanly. A delayed arrow now starts empty (breaking for saved models with delays); dominance periods
  under 1.5 time units merge. The detector recognises all ten archetypes (names follow the lexicon). All six
  starters retuned with a behaviour test each; the ten archetypes retuned in the hosted repo (separate commit).
- Verified: studio 160 tests, tsc, build; hosted 77 tests and tsc against the local studio.
- Next: release a studio tag, bump the hosted pin, deploy, on Steff's go. Open questions on AI adoption pinning,
  consultancy's dominance band, the shop's safety-stock cash dip, shifting the burden's opening band and the
  commons band for two symmetric actors.
- Note: an empty stock can still pay out through a plain arrow; documented in model-rules.md, not fixed.

## 2026-11-30 — v0.8.0: models that tell their story
- Done: delayed arrows start empty (breaking for saved models with delays); the detector knows all ten
  archetypes; the dominance band shows tied loops of mirror-image actors as one period; all six starters retuned
  with behaviour tests; AI adoption's learning formula and consultancy's loops reworked (Steff's calls). The ten
  hosted archetypes retuned in the hosted repo.
- Verified: 166 tests, tsc, build; hosted 77 tests against the local studio.

## 2026-12-01 — Sprint 261130-witty-ripple: touch, sidebar delete, chat per model, QR fit
- Done: B-021 delete from the sidebar's recent list; B-022 each model keeps its own assistant chat (hosted); B-023 chart full screen;
  B-024 user guide on v0.8.0 (deployed); B-025/B-026 packed share links, every starter fits its QR code in NL, EN, FR
  (old links still open); B-007 Safari check (Mac all pass, iPhone findings in B-032); B-020 iPad touch fixes tested in
  real iPad Safari through Device Hub (Xcode 27 replaced Simulator.app), one landscape keyboard question open.
- Verified: 175 tests, tsc, build on main; hosted 86 tests. Pushed; not released, not deployed (docs excepted).

## 2026-12-01 — v0.9.0: iPad by touch, share links that fit every QR code
- Done: B-020 the studio works on an iPad by touch (pinch, two-finger pan, rest-then-drag select, 44 px targets,
  keyboard-aware layout), tested in real iPad Safari; B-021 delete from the sidebar; B-023 chart full screen;
  B-026 packed share links (old links still open, new ones need v0.9.0). docs/design.md describes both.
- Verified: 175 tests, tsc, build. Hosted pins v0.9.0 with B-022 (chat per model).

## 2026-12-01 — Sprint 261201-focal-torrent: small editing fixes
- Done: B-041 clicked variables go into the formula as `[Name]`; B-040 the causes list is one per line and scrolls past 12rem;
  B-037 rename the model in place from the top-bar title; B-038 rename a variable in place on its card (double-click,
  double-tap, F2, Enter); B-034 iPad top-bar switch labels at 12 px and centred (real iPad Safari).
- Verified: 185 tests, tsc, build on main; renames and list checked by mouse and iPad touch emulation. Not pushed, not released.

## 2026-12-01 — v0.10.0: rename in place, a tidier formula field
- Done: B-037 rename the model from the top-bar title; B-038 rename a variable on its card; B-041 clicked variables go
  into the formula as `[Name]`; B-040 the causes list scrolls one per line; B-034 iPad top-bar labels sized and centred.
- Verified: 185 tests, tsc, build.

## 2026-12-01 — Sprint 261201-sunny-wolf: sidebar menu, formula language, large scenario charts
- Done: B-035 "…" menu beside each model (pin, rename, move to project, delete) with a Pinned section; B-039 formula names as
  pills in the card's colour; B-043 constants (pi, e), the run clock (time, dt, horizon) and the classic functions
  (root, log, floor, ceil, mod, clamp, and/or/not, choose, step, ramp, pulse); B-052 wind-tunnel and matrix charts open
  large on a shared scale; B-053 Scenarios and Wind tunnel panels fold like the map inspector.
- Verified: 233 tests, tsc, build on main; wind tunnel and panel checks rerun by CDP on the merged build.
- Next: B-057 the same model menu for hosted members.

## 2026-12-01 — v0.11.0: model menu, richer formulas, large scenario charts
- Done: B-035, B-039, B-043, B-052, B-053 (see the sprint above). Hosted pins v0.11.0; guide lists the new formula functions.
- Verified: 233 tests, tsc, build.
- 2026-12-01 (same sprint): B-057 hosted members get the sidebar's pin, rename, move and delete menu, backed by Mijn modellen; hosted deployed live.

## 2026-12-01 — v0.11.1: the simulator chart follows the selection
- Done: B-058 selecting a variable highlights its line and clicking a line selects the variable; B-059 the time line shows a drag cursor.
- Verified: 233 tests, tsc, build; CDP check of selection, click-to-select and dragging the time line.

## 2026-12-02 — Sprint 261202-lean-silver: richer, safer formulas and touch fixes
- Done: B-042 the formula editor opens in its own large window with a searchable variable list and buttons for every
  operator and function; B-045 seeded `random` and `normal` with a "New draw" control (same link, same run); B-046
  `weigh`, `score` and `threshold` for decision rules, with a worked example in the guide; B-047 injection hardening
  (no-markup test, parser fuzzing, prototype keys dropped on import and share) and a strict CSP in the build;
  B-032 usable on an iPhone in portrait; B-027 44 px arrow targets on touch, cards spread in five starters.
- Verified: 292 tests, tsc, build on main; each item's browser check rerun by the lead on the merged build.
- Next: release (Steff's go), B-060 hosted CSP, B-061 phone Scenarios step.

## 2026-12-02 — v0.12.0: formula window, random and decision functions, CSP, iPhone
- Done: B-042, B-045, B-046, B-047, B-032, B-027 (see the sprint above). The build now ships a strict Content-Security-Policy.
- Verified: 292 tests, tsc, build.

## 2026-12-03 09:10 — Sprint 261203-steady-ocean: measuring the curves against the textbook
- Done: B-062 conformance harness (15 reference cases × 3 modelling styles × sweeps, `npm run conformance`,
  `docs/conformance.md`); B-067 limit marker on the charts; B-068 nine prediction shapes with "right direction",
  plus a fix: shapes were classified on raw 0..100 values instead of 0..1. B-063 (only stocks and // carry time)
  and B-064 (an index cause pours its distance from 50 into a stock) are complete on branch `engine-fixes`.
- B-071 round 1, done by the agent at Steff's request (not a blind human prediction): the textbook shape of each
  of the 10 archetype cases (style (b), one start value moved) as the prediction, the shape the studio classifies
  as the result. Current engine: 1 of 10 match (only the balancing loop with delay). With `engine-fixes`: 5 of 10
  (shifting the burden, eroding goals, success to the successful, fixes that fail, balancing loop with delay).
  Misses with the fixes: limits to growth, tragedy of the commons, growth and underinvestment and accidental
  adversaries run to 100 (need the limit arrow, B-065); escalation goes flat at 55. Cases and scores: session
  261203-steady-ocean data/b071/.
- Conformance, style (b): 35/106 → 66/106 with the fixes; archetypes reproduced 0/10 → 4/10; style (c) 119/119.
- Next: B-070 realigns the starters on `engine-fixes` (7 starter tests fail there), then merge; B-065 limit arrow;
  B-066 "nothing moves" message and step test.

## 2026-12-03 — v0.13.0: curves that match the textbook, expected curve, limit marker
- Done: B-062..B-070, B-073..B-079 (engine: only stocks and // carry time, index causes pour their distance from 50 or from their start, ⊣ limit links, depletable stocks, fixed-point formula init, short delay 3), B-067 limit marker, B-068 nine prediction shapes, B-069 expected archetype curve. Every conformance cell passes: (a) 95/95, (b) 107/107, (c) 119/119; step test 13/15.
- Verified: 448 tests, tsc, build, `npm run conformance` unchanged.
- Guide: "Reading a simulation" chapter (B-072) deployed with this release.

## 2026-12-03 12:24 — Handover: v0.13.0 released, live deploy waits on B-080
- Done: v0.13.0 tagged and pushed; guide b072 merged and pushed; KnowledgeBase excluded from the guide.
- Blocked: hosted edition's archetype models fail 5 tests on v0.13.0 (B-080), so neither hosted nor guide is deployed.
- Next: B-080, then deploy hosted and the guide (Steff's go given).

## 2026-12-03 13:00 — v0.13.0 live: hosted and guide deployed (B-080)
- Done: B-080 hosted edition pins v0.13.0; five archetype models retuned to the new engine rules without touching a
  test (explicit 2-unit short delays, outside pressure 75, regeneration 60, a 15 % success→allocation return).
  Hosted deployed live; guide README says 0.13.0 and the guide is live at /docs/ with "Reading a simulation".
- Verified: hosted 94/94 tests, tsc, build; preview and live checked by CDP; live bundle hash matches the build.
- Open: the hosted assistant's prompt lives on the coachsteff.live server, not in either repo; not checked against
  the v0.13.0 rules.

## 2026-12-04 — v0.14.0: presentation panel and PDF, lookup curves, Projects order
- Done: B-081 folder cards above your own models, B-054 Steps panel on the Presentation tab, B-055 download the presentation as a PDF (jsPDF + svg2pdf.js, lazy chunk), B-044 `lookup()` table function with an editable curve in the formula window. Hosted: B-060 strict CSP and assistant injection review.
- Verified: 459 tests, tsc, build.

## 2026-12-04 — v0.15.0: Slow down time, tidy Settings, multi-delete, guide links
- Done: B-090 "Slow down time" (per-model pace `meta.paceHorizon`: when a variable reaches 0 or 100 in the first 40 % of a run, one sentence with Slow down time / Show without limits; the whole simple clock stretches together, exact ƒx values do not). Scaling every model's clock was measured first and rejected: it drops fresh-model archetypes from 10/15 to 2/15. Also on main since v0.14.0: B-083..B-085 Settings layout, B-086 multi-select delete, B-087 guide links, B-088 menu shadow. B-091 merged into B-090.
- Verified: 482 tests, tsc, build; conformance unchanged ((a) 95/95, (b) 107/107, (c) 119/119, step test 13/15); no starter share code changed.
- Not done: not pushed, tagged or deployed (Steff decides). The user guide does not yet describe Slow down time; the hosted assistant cannot set the pace.


## 2026-12-04 07:20 — v0.15.0 live
- Done: v0.15.0 tagged and pushed; hosted edition pinned to v0.15.0 (107/107 tests, tsc), pushed and deployed live with `npm run deploy -- --live` on Steff's go.
- Verified: live bundle `index-zoCqfBM1.js` matches the local hosted build and contains "Slow down time"; /docs/ answers 200.
- Next: B-094 (guide text for Slow down time).

## 2026-12-04 08:20 — hosted B-087 avatar menu link live
- Done: hosted branch b087 merged (fc360f9) on the v0.15.0 pin, 107/107 tests, tsc, build; pushed and deployed with `npm run deploy -- --live` on Steff's go.
- Verified: live bundle `index-TCNjqlcN.js` matches the local build and contains the guide URL; /docs/ answers 200.
- Next: B-048 can start once Steff approves `read-excel-file` (vetting in its backlog notes).

## 2026-12-04 08:45 — sprint 261204-high-rose: data series, push, arrow preview, guide
- Done: B-048 data variables (studio `factor.data`, `Edition.FactorData`; hosted upload of CSV/XLSX/JSON with read-excel-file 9.3.20, CSP `worker-src blob:`), B-092 "Give it a push" in the flat-run notice, B-089 the dragged arrow's preview bows like the created arrow, B-094 and B-082 guide pages (Slow down time and pace; Steps panel, PDF, lookup(), folders).
- Verified: studio main 505/505 tests, tsc, build; hosted b048 on a /tmp copy with studio main 119/119, tsc, build; guide build and 218 links OK.
- Not done: nothing pushed, tagged or deployed. Hosted b048 stays unmerged until a studio tag exports `Edition.FactorData` (B-097 waits on Steff's go).

## 2026-12-04 09:10 — v0.16.0 live
- Done: v0.16.0 tagged and pushed; hosted merged b048 (data upload), pinned v0.16.0, pushed and deployed live; guide (Slow down time, Steps panel, PDF, lookup()) pushed and deployed. All on Steff's go.
- Verified: studio 505/505, hosted 119/119, tsc, builds; live bundle `index-BpEtil2y.js` matches the local hosted build; /docs/ 200 with the new sections.
- Next: B-095, B-096, B-093.

## 2026-12-04 11:25 — Sprint 261204-bold-seal, v0.17.0 live
- Done: B-095 readable own-model titles on Projects (grid fills by width), B-096 guide on multi-select delete and random()/normal(), B-093 "Your first model" starter with a four-step walkthrough (EN/NL/FR) plus guide section, B-028 variable panel as a bottom sheet below 64rem with the map panning to keep the selection and its links visible, B-061 Scenarios step stacks on an iPhone. Fix found by B-093: an arrow set to Limits now refreshes loops and the run (modelKeys include link.limit).
- Verified: studio main 508/508, tsc, build; hosted pinned v0.17.0, 119/119, tsc, build, audit 0; live bundle `index-Bwzs2IHa.js` matches the local build and contains "Your first model"; /docs/ 200 with "Your first model" and "Deleting several models". Tagged, pushed and deployed on Steff's go ("deploy when finished").
- New in backlog: B-098..B-101 (phone landscape: help panel height, sidebar rail, map toolbar; scenario narrative on a phone).

## 2026-12-04 13:40 — Sprint 261204-sleek-tulip, v0.19.0 live
- Done (Pub 2 feedback): B-103 the initial-value slider shows its exact number ("72 · High"); B-104 the "Nothing moves" box over the chart is gone, a Push control (variable + up/down) sits in the run controls and lights up when the run is flat, with one closable line; B-105 the chart's enlarge button now says "Enlarge" and the large view has a Back button (why it was missed: a faint 14 px icon next to the range option "Full"); B-106 the assistant's model rules make it push every model it builds and say what it pushed; B-107 50 is called "As today" / "Zoals vandaag" / "Comme aujourd'hui" in the studio and the guide.
- Verified: studio main 517/517, tsc, build; offline assistant eval 3/3 first runs move; hosted pinned v0.19.0, 123/123, build, deployed live (bundle `index-C4anEiSm.js` contains "As today" and "Enlarge the chart"); guide pushed and deployed, /docs/en/guide/glossary.html has "As today". Tagged, pushed and deployed on Steff's go ("deploy when finished").
- Next: B-108 (point at a resting loop, uses B-104's preselect), B-109, B-110.

## 2026-12-10 16:55 — Sprint 261210-snug-summit, v0.20.0 live
- Done: B-108 a loop at rest in a run that moves gets a dashed marker, one neutral line, and Push preselects its variable; B-111 the enlarged chart shows the panel's time reading ("Month 26 of 36") and a time axis with its unit; B-112 with No limits on, values past a limit show the real value plus an arrow and text cue on cards and charts; B-116 up to five signposts per matrix scenario (card, enlarged view, last Presentation slide, share links, assistant); B-117 driving forces with a STEEP radar in Your model, placed on the map as exogenous variables, critical uncertainties first in the axis pickers. Assistant guide (docs/studio-guide.md) describes all five.
- Verified: studio main 559/559, tsc, build; every worker's browser check re-run by the lead on merged main; hosted pinned v0.20.0 (cd7b4bf), 137/137, tsc, build, deployed live (bundle `index-B6jReYaI.js` contains "Driving forces" and "Signposts"). Tagged, pushed and deployed on Steff's go ("release this update"). User guide unchanged: the method chapter is B-123.
- Next: B-125 (signposts in the PDF), B-123 (Scenario thinking chapter in the guide), B-118, B-119, B-124.

## 2026-12-10 17:35 — v0.20.1 live
- Done: B-126 driving forces are a step of their own before Models (#/forces), large radar beside the list, Your model shows a one-line summary; B-127 the radar names every sector (full names when wide, distinct abbreviations Ec/En, Econ/Ecol, Éc/En when narrow).
- Verified: studio main 561/561, tsc, build; B-126 check 204/204 and B-127 check 66/66 re-run by the lead on merged main; hosted pinned v0.20.1, 137/137, deployed live (bundle `index-DS8LWcqO.js` contains "Drijvende krachten"). Tagged, pushed and deployed on Steff's go.

## 2026-12-10 19:55 — v0.21.0 released
- Done: B-108 a hint points at a loop that stays at rest while the rest moves; B-111 the run's time and unit in the panel and the enlarged chart; B-112 limit cues on cards and chart with No limits; B-116 signposts per scenario; B-117 driving forces turned into variables and scenario axes; B-129 (+B-125) the Presentation tells the whole story, Steps panel and PDF from one slide list; B-131 icon-only Enlarge and Reset at the simulation header's top right; B-132 studio credit on every PDF page; B-113 browser checks in scripts/checks/.
- Verified: 575/575 tests, tsc, build; scripts/checks b103, b104, b105 pass on the release commit (dev 4110). Tagged and pushed on Steff's go (B-137).
- Live: hosted pinned v0.21.0 (0b87b5b), 142/142, tsc, build, deployed (bundle `index-62J495QF.js` contains the presentation credit). `npm audit` flags vitest (dev-only), B-141.

## 2026-12-10 21:05 — v0.22.0 released
- Done: B-134 and B-135 the Presentation's download is one Export menu with PDF, a video script (Markdown, one timed scene per slide, narration only from the model) and a standalone HTML page (self-contained, works offline, keyboard, touch and play animations); B-136 Space presses the focused control in the simulation panel and plays only when no control has focus; B-118 the Scenarios help teaches the rules of a good scenario set; B-119 the variable help offers the "an increase in ..." name test. User guide: matching tips in 06-scenarios and 03-models.
- Verified: 667/667 tests, tsc, build; scripts/checks b134, b135, b136, b118, b119, b130, b105 pass on the release commit (dev 4110). Tagged and pushed on Steff's go.

## 2026-12-10 22:00 — v0.23.0 released
- Done: B-143 a driving force on the map takes its variable's colour on the radar and in the list, with the same colour picker in Driving forces (one colour, shared with the variable; an unplaced force keeps its own until placed); B-133 (first version) the Export menu adds a LinkedIn carousel: a 4:5 portrait PDF in the CoachSteff house style (flat dark, top bar, Fraunces Black Italic caps headlines with one accent word, Inter body, logo and CoachSteff.live), on Steff's grid, at most 20 pages. Fonts are vendored OFL stand-ins; the logo is Steff's trademark (LICENSE-CONTENT.md).
- Verified: 698/698 tests, tsc, build; scripts/checks b133, b134, b135, b143, b136, b130 pass on the release commit (dev 4110). Tagged and pushed on Steff's go. The carousel stays open in the backlog (B-133) for a refinement after Steff's best-practice research.

## 2026-12-13 14:45 — v0.23.1 released
- Done: B-144 the brand tokens come from the design system package `@coachsteff/designed-by-coachsteff` pinned at v1.1.1 instead of a copy; first app to consume the design system. A CHANGELOG.md now records every release (R27).
- Verified: 698/698 tests, tsc, build on the merge; :root tokens light and dark 0 changed; 10 screens 0 differing pixels. Tagged and pushed on Steff's go (sprint 261213-fine-eddy).

## 2026-12-13 15:40 — v0.23.2 released
- Done: B-145 public-repo standard (TRADEMARKS, CONTRIBUTING, README notice and badges, issues off); BACKLOG.md and PROGRESS.md are local only from now on (Steff, 13 Dec, option c); B-146 app.css cleanup; B-147 design system pinned at v2.0.0.
- Verified: 698/698 tests, tsc, build; :root tokens 0 changed, 10 screens 0 differing pixels. Tagged and pushed on Steff's go (sprint 261213-fine-eddy).

## 2026-12-13 16:00 — v0.23.3 released
- Done: B-149 BACKLOG.md and PROGRESS.md back in the repository (Steff: the backlog belongs in the repo; v0.23.2 had untracked both on a misread answer).
- Verified: no code change; tags and release on Steff's earlier go for this sprint.

## 2026-12-13 16:05 — v0.23.4 released
- Done: B-150 BACKLOG.md and PROGRESS.md reworded so they name no other app, server or local path (Steff, answer a). No code change.

## 2026-12-15 13:20 — v0.24.0 released
- Done: phone landscape and iPad layout (sprint 261215-agile-meadow): B-098 help folds beside the content on Wind tunnel and Presentation, B-099 the sidebar shows where icons sit out of view, B-100 map fit keeps cards clear of the toolbar, B-101 a scenario's narrative grows to show in full, B-109 chart end labels wrap instead of being cut, with the full name on tap, focus and hover.
- Verified: browser checks b098 42/42, b099 33/33, b100 48/48, b101 28/28, b109 30/30 on merged main with the real web fonts, plus real Mobile Safari and iPad Safari screenshots; 698/698 tests, tsc, build. Tagged and pushed on Steff's go; hosted edition not updated.
- Next: B-153 (bottom map controls cover cards in phone landscape), B-154 (worktrees serve no web fonts in dev).
