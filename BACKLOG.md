---
title: Backlog — future-thinking-studio
project: future-thinking-studio
next_id: 9
last_groomed: 2026-11-29
---

## Doing

## Ready
### B-005 Snap cards into alignment while dragging  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: dragging a card near another card's horizontal or vertical centre line snaps it onto that line with a faint guide shown; away from any line the card moves freely without snapping; checked in the browser.

### B-006 Export the model as SVG or PNG  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: an export action on the map downloads an SVG and a PNG of the current model; both files open outside the studio and show every variable, link, polarity and loop marker; checked on a starter.

### B-001 Show the AI assistant on every step, not only the map  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: the assistant opens from Projects, Scenarios, Wind tunnel and Present as well as the map, and its question carries that step's context (e.g. the active scenario or strategy); checked in the browser in the hosted edition.

### B-007 Check the studio in Safari, Firefox and on a touch device  `P2`
- Added: 2026-11-29 · source: handover (unverified in two handovers)
- Done when: on Safari, Firefox and an iPad or phone, these work and are written down per browser: open a starter, drag a card, draw an arrow, run the simulation with a pulse, ⌘C/⌘V a card within the tab and into a second tab, open ƒx and type a formula; anything that fails becomes its own backlog item.

## Open
### B-008 Code-review items deferred on purpose  `P3`
- Added: 2026-11-29 · source: code review of 28 Nov 2026, deferred in two handovers
- Done when: (not yet defined) — decide per item to do or drop: refuse arrows into exogenous and policy variables; Canvas ref writes during render; an accessibility pass; a fallback for `light-dark()`; Biome; component tests.
- Checked: 2026-11-29, still deferred; none of them blocks a workshop.

### B-002 Let the assistant and outside agents drive the studio through MCP or a similar protocol  `P3`
- Added: 2026-11-29 · source: Steff
- Done when: (not yet defined) — scope to settle first: which actions (create, connect, set values and formulas, run, read results), which edition hosts it, and whether it runs against a saved model file or the open browser session.
- Checked: 2026-11-29, newly added.

## Blocked

## Done
### B-003 Drag-select variables and links, and move the selection  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: dragging on empty canvas draws a selection rectangle that selects every variable and link inside it; dragging any selected variable moves the whole selection with links following; clicking empty canvas or Escape clears it; ⌘C/⌘X/⌘V copy, cut and paste the whole selection with the links between them (the clipboard format, `src/lib/clipboard.ts`, already carries several cards); checked in the browser; tests and build pass.
- Closed: 2026-11-29 · evidence: a mouse drag on empty canvas draws a selection box that picks every variable and text box wholly inside it, with the arrows between those variables; dragging one of them moves all, arrows following, as one undo step; arrow keys nudge the group, Delete removes it; ⌘C/⌘X/⌘V copy, cut and paste the group with its arrows, and a paste of several cards stays selected as a group; Escape or a click on empty canvas clears it. Panning moved to two-finger scroll, Space+drag, the middle button and a finger on touch; the map hint says so in NL, EN and FR. Browser-checked on the agency starter (select two, drag both, copy and paste, cut and paste back in place, Escape, click to clear, Space+drag pans). 93 tests (new: group select, nudge, delete and undo; paste selects the group), type check and build pass.

### B-004 Flatten the link curvature  `P2`
- Added: 2026-11-29 · source: Steff
- Done when: new and existing default links on a starter map bulge visibly less than in the current build (side-by-side screenshot before/after); links Steff reshaped by hand keep their shape; tests and build pass.
- Closed: 2026-11-29 · evidence: default bow halved (`DEFAULT_CURVATURE` 0.25 to 0.12, every starter link's curvature halved with its sign kept, so two-way lenses still open to opposite sides); the arrow geometry itself is unchanged, so a link reshaped by hand keeps its stored curvature and skew and draws as before. Side-by-side of the agency starter at the same view in `notes/b004-before-after.png` (local, git-ignored). 92 tests, type check and build pass. Models saved before this keep the bows they were saved with.

## Dropped
