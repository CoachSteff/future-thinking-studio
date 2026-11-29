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
in a share link that carries the whole model, compressed.

## The simulation model

Every variable has a value between 0 and 1. Each simulation step it moves, with a first-order lag (its
inertia), towards a target. The target is a logistic function of the weighted deviations of its causes from
the midpoint: a positive link pushes the effect the same way as the cause, a negative link the opposite way.
Strength sets the weight. A delay inserts a first-order exponential delay on the link. Integration is
fourth-order Runge-Kutta.

Exogenous variables and policy variables without incoming links keep their value: they are set by the
scenario or by the strategy, and change only through a pulse.

A variable may carry a `quantity` (unit, low and high value, level or stock). The engine ignores it; the
display uses it to show "32 clients" instead of "medium". A stock-and-flow engine can later be added beside
this one behind the same `SimulationEngine` interface (`src/engine/engine.ts`) without touching the screens.

## Feedback loops and archetypes

All elementary loops are found by depth-first search. A loop with an even number of negative links is
reinforcing (R), with an odd number balancing (B). Loop dominance is approximated from the strength of the
signals along each loop at each moment, averaged per link so a loop's length does not count; it is not the
formal Loops That Matter method.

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
