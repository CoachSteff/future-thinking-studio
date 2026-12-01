# Design of Future Thinking Studio

How the app is built and why. For trainers who want to know what happens under the hood, and for anyone who
wants to contribute.

## Principles

**An educational tool, not a forecasting tool.** The app helps adults learn to think in systems and in
futures. It shows direction, feedback and delay. It never pretends to predict numbers.

**Standard terminology.** The interface uses the established terms of systems thinking, system dynamics and
strategic foresight in all three languages: variable, causal link, polarity, endogenous and exogenous,
policy variable, initial value, delay, pulse, behaviour over time, reinforcing and balancing feedback loop,
loop dominance, system archetype, leverage point, critical uncertainty, scenario matrix, wind tunnelling,
robust. It never swaps them for softer everyday words. The full vocabulary lives in
`src/i18n/messages/model.ts`, `work.ts`, `loops.ts`, `futures.ts` and `steps.ts`.

**Predict before you see, by choice.** Before a simulation runs, participants can first predict the behaviour over time of a
variable (growth, decline, equilibrium, overshoot and collapse, decline and recovery), then compare it with
the result. The gap between expectation and outcome is where the learning happens.

**Local first.** No accounts, no server. Models live in the browser, in readable `.scenario.json` files, or
in a share link that carries the whole model, packed (defaults left out, positions rounded) and compressed, so
every starter fits a QR code in every language. Links from older versions keep opening.

## The simulation model

A stock-and-flow model in the sense of system dynamics, with the full rules in
[model-rules.md](model-rules.md). In short: every endogenous variable is a stock, which accumulates what
flows in and out through its arrows, or an auxiliary, which follows its causes. Values are real numbers in
the variable's own unit, or an index where 50 is average and 100 is high. Each simple choice (weak, normal,
strong; no, short, long delay) stands for a fixed exact value that ƒx can replace, and an auxiliary can carry
a formula. Delays are first-order. Integration is fourth-order Runge-Kutta (`src/engine/stockflow.ts`).

The engine adds no limits, targets or smoothing of its own: a reinforcing loop with nothing to stop it grows
without bound, and a model levels off only through a limit or a balancing loop it contains. That is the
lesson the studio exists to teach, so the engine must never undercut it. An earlier engine on a 0..1 scale
pulled every variable back to its starting value; it hid exactly those limits and was replaced. Older files
are converted when they are read (`normalizeModel` in `src/engine/model.ts`, schema 1 to 2).

Exogenous variables and policy variables without incoming arrows are constants: set by the scenario or the
strategy, changed only by a pulse. Formulas are parsed by a small calculator of our own
(`src/engine/formula.ts`) that can only compute and never runs text as code.

## Feedback loops and archetypes

All elementary loops are found by depth-first search. A loop with an even number of opposite links is
reinforcing (R), with an odd number balancing (B). Loop dominance follows the Loops That Matter method
(Schoenberg, Davidsen and Eberlein, 2020): an arrow scores the share of its effect's change it carries, a loop
the product of its arrows' scores, and the largest score dominates. A stock's own drain (an outflow that grows
with the stock) is left out of archetype matching.

System archetypes are recognised from loop structure, richest pattern first, each loop used once:

- **Shifting the burden**: a fast and a delayed balancing loop on the same symptom, often with a reinforcing
  side effect that runs through both.
- **Limits to growth**: a reinforcing loop meeting a delayed balancing loop.
- **Fixes that fail**: a fast balancing fix with a delayed reinforcing side effect.
- **Balancing process with delay**: a delayed balancing loop on its own.

A match is a hint to discuss, not proof, and the interface says so.

## Scenarios and wind tunnelling

Each axis of the scenario matrix is a critical uncertainty carried by an exogenous variable in the causal
loop diagram. A quadrant sets those two variables to their poles. Scenarios never push directly on
endogenous variables.

A strategy sets only policy variables. (In model files strategies are stored under `scenarios` for
backward compatibility; the interface calls them strategies.)

Wind tunnelling simulates every strategy in every scenario and looks at the performance indicators, the
variables marked "higher is better" or "lower is better". The change from start to end is rated on the
standard scale ++, +, 0, −, −−. A strategy is robust when it is unfavourable in no scenario, fragile in one
or two, and not robust in three or four.

## Look and feel

The visual design follows the CoachSteff design system: warm paper and charcoal surfaces, one accent colour
(`#00BFFF`), Inter for the interface and Fraunces for headings, light and dark mode that follow the system.
Every colour has one meaning and is never the only signal: polarity is drawn (solid with + or dashed with −),
reinforcing loops are orange, balancing loops purple.

Causal links are always curved, never straight, and can be reshaped by dragging their middle. They dock on
four connector bullets per card (north, east, south, west), chosen automatically or by hand.

The canvas works by mouse, trackpad and touch. With a mouse, a drag on empty canvas draws a selection box and
Space+drag or a two-finger scroll pans. On a touch screen one finger pans, two fingers pinch to zoom and pan together,
a finger resting a moment on empty canvas starts a selection box, and a double tap adds a variable. A variable is renamed
in place on its card with a double-click or double tap on the name, or F2 or Enter on the selected card; Enter or
leaving the field saves, Escape cancels, and the new name is carried into every formula that used the old one. On coarse
pointers every control is at least 44 px and fields use 16 px text, so Safari does not zoom the page.

## Code layout

| Folder | Contents |
|---|---|
| `src/engine/` | The simulation, loop and archetype detection, wind tunnel, model validation. Pure TypeScript, tested. |
| `src/canvas/` | The causal loop diagram: geometry of curved links and connector bullets, the canvas component. |
| `src/steps/` | One component per step. |
| `src/templates/` | The starter models (`starters.ts`) and their Dutch and French text (`translations.ts`). |
| `src/i18n/` | The interface text in NL, EN and FR. A missing translation fails the type check. |
| `src/lib/` | Sharing, QR codes, display helpers. |

`npm test` runs the engine, translation and sharing tests.
