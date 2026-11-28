# Progress — Future Thinking Studio

Chronological spine of the project. Append a block at every milestone; never rewrite earlier blocks.

## 2026-11-28 13:17 — Redo built and published (phases 1 to 6)
- Done: review of the first (Gemini-built) attempt and a phased plan (local in `notes/`); foundation in the
  CoachSteff Studio look with NL/EN/FR; Map canvas with always-curved, reshapable causal links on four
  connector bullets; Run with predict-first, pulses and a behaviour-over-time chart; Feedback loops with loop
  markers, dominance band and system archetypes; Scenarios (2x2 matrix on two exogenous variables) and Wind
  tunnelling (strategies on policy variables, ++ to −− ratings, robustness); Present mode; model files, share
  links (`?m=`), starter links (`?starter=`) and QR codes; six starters in NL/EN/FR; Framing fields; standard
  systems thinking terminology throughout.
- Published: clean single-commit history on `main` at https://github.com/CoachSteff/future-thinking-studio;
  full history kept locally as `archive/private-history`. Live at https://futurethinkingstudio.coachsteff.live
  (hostinger-web, Caddy static site, rsync of `dist/`).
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
