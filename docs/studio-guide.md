# Future Thinking Studio: member's guide

How the studio works, from the member's side: where everything is, what each control does and how to do common tasks. It is for trainers, participants and the assistant. For how the engine calculates, see "How Future Thinking Studio calculates". This guide does not repeat it. Edition differences are marked "in the hosted edition".

## Layout
- Sidebar (left): logo with Collapse sidebar / Expand sidebar (folds to an icon rail, hover for names), New model, Projects, the five steps Driving forces, Models, Scenarios, Wind tunnel, Presentation, then Recent (last 8 models, a dot marks the open one; right-click or the ... button gives Delete), then Settings.
- Top bar: model title and description (other steps: step name), Share, language NL / EN / FR, appearance System / Light / Dark. Hosted: Sign in or avatar.
- Canvas (middle): toolbar Variable, Comment, Undo, Redo; below it zoom controls and Simulate.
- Side panel (right): with nothing selected it shows Your model (framing) and the list of loops and archetypes; with an item selected, its settings. Close with x or Esc. Collapse panel folds it to a strip. Its lower part is context help that follows what you click, including individual fields. On a small screen the panel appears only on selection and floats over the canvas; the Your model button opens the framing.
- Step names, EN (NL, FR): Projects (Projecten, Projets), Driving forces (Drijvende krachten, Forces motrices), Models (Modellen, Modèles), Scenarios (Scenario's, Scénarios), Wind tunnel (Windtunnel, Soufflerie), Presentation (Presentatie, Présentation), Settings (Instellingen, Paramètres).

## Projects (Projecten, Projets)
- My models: everything is kept automatically in this browser (clear site data and it is gone; use Share > Save as file for safety). Each model has a preview, title, variable count. Click to open. Every new model, starter, opened file or share link makes its own entry.
- Folders: New folder, then Create. Pencil renames, bin deletes (models move to No folder). Move a model with its folder list (appears once a folder exists). One level deep.
- Delete: bin plus confirm, cannot be undone. Several at once: tick checkboxes (Shift-click for a range, Select all, Cancel or Esc), then Delete.
- Starter models folder (top): Agency growth & burnout, Feast-or-famine freelancer, Discount death spiral, AI adoption & team trust, Shop cash & supply delay, Consultancy futures, Your first model (guided: open it, go to Presentation, do each step on Models). Opening a starter twice gives two copies. Starters open in the interface language; later language switches do not translate an open model. Link `?starter=<id>` after the studio address opens a starter.
- In the hosted edition: signed out, a card offers Sign in (without an account the model is gone when the window closes). Signed in, models are kept in the account, with Open, Rename, Delete, last saved date, a Folder list (up to 50 folders), and Share > Open from my models. A System archetypes folder (Archetypes) holds ten archetype models for everyone. Opening one makes your own copy; deleting that copy never removes the archetype.

## Driving forces (Drijvende krachten, Forces motrices)
The first step on a model, before the map: the forces from outside the system boundary that push on the question. A large STEEP radar sits left and the list right from 1024 px (stacked on narrow screens, radar first); help sits under the list.
- Add a force: a name, a STEEP sector (Social, Technological, Economic, Environmental, Political), a kind (Predetermined element, circle; Critical uncertainty, diamond) and an impact 1 to 5 (1 small, 5 decisive). The radar places each force in its sector, nearer the centre the higher its impact. Where the radar is wide enough its sectors carry their full names; narrower, each gets its own abbreviation (EN S, T, Ec, En, P; NL S, T, Econ, Ecol, P; FR S, T, Éc, En, P), explained in the legend and used in the list. Selecting a force in the list or on the radar selects it in both and opens its fields; Delete force removes it (a variable placed from it stays).
- Place on map adds the force as an Exogenous variable, switches to Models and selects it; once placed the button reads Go to variable and does the same without adding anything. A variable of the same name is linked instead of duplicated. Variables placed from critical uncertainties come first in the scenario axis pickers.

## Models (Modellen, Modèles)
Frame in Your model: Title, Research question, Time horizon (4 to 120 weeks, months, quarters or years), Pace, System boundary, Description. Text saves when you click away. A new model is Untitled model, 24 months. After System boundary one line counts the driving forces (e.g. 3 driving forces, Open) and opens the Driving forces step.
- Add a variable: double-click an empty spot, or Variable. Rename it in the side panel.
- Per variable: Name; Variable type (Endogenous, Policy variable with sliders icon, Exogenous with cloud icon); Kind (Level / Stock, or Auxiliary / Stock once it has a unit or formula); Colour (cosmetic, follows the variable into the chart); Initial value slider Very low to Very high (index 0 to 100, 50 is As today, the current situation) with Can exceed 100% box; Performance indicator (No, Higher is better, Lower is better); Show in the behaviour-over-time graph; Definition; bin to delete.
- Draw a link: drag from a bullet on a variable's edge to another variable. Per link: Polarity same / opposite (opposite is dashed; marks + and - , or s and o under Settings > Diagram), Strength Weak / Moderate / Strong, Effect Pushes or Limits (bar end, mark with a bar), Delay None / Short / Long (two or three marks across the link). The panel reads the link as a sentence. Drag the middle to bend it, drag blue ends to re-dock, Pick bullets automatically resets docking.
- ƒx exact face: next to Initial value and next to Exact values on a link. Variable: Unit, Starting value, Minimum / Maximum, May go below zero, Formula (names in square brackets; the panel lists causes, explains errors, and a large formula window shows a Curve editor for lookup: drag points, click to add, Remove point). Link: Effect in %, Delay in time units. Empty fields show the default. ƒx opens by itself when exact values exist. Pace has an ƒx too: "Pace set for a run of".
- Random in formulas (random, normal): the run controls get a New draw button; the model keeps the draw.
- Comment: Comment button, markdown, finish with click outside, Esc or Cmd/Ctrl+Enter, double-click to edit, drag to move, side handle for width, colour in side panel. Comments do not affect the simulation.
- Loops: the studio marks loops R1, B1 ... on the canvas automatically (orange reinforcing, purple balancing). Click a marker to see the loop, give it a Loop name, read the chain, With delay, Dominant in the baseline simulation, and its System archetypes. With nothing selected, the panel lists all loops and archetypes with a question for discussion. Recognition is a hint, not proof.
- Data variables, hosted edition, Leverage and Leap members: an upload section in the variable's panel (after Show in chart) turns the variable into a data variable from a CSV, JSON or XLSX series, to follow or compare against the model. Reference dots are drawn on the chart. The series is not included in share links or files.

## Simulate
Press Simulate under the canvas. The panel opens and runs. Dots travel along links, stocks show a ring, other variables a bar, the clock reads e.g. Month 29 of 36 (the enlarged chart shows the same reading and a time axis with its unit), the chart draws every variable ticked for the graph (the Enlarge icon at the panel's top right, beside Start and Reset, opens it large; Back or Esc returns).
- Controls: Run / Pause (space bar too), Speed (1x or 2x), Start over, range Automatic / Zoomed / Full (also in Settings > Charts), No limits switch (this run only, not saved), Close the simulation. You can keep editing while it runs.
- Pulse: click a variable on the canvas while the panel is open, then Decrease or Increase. Not possible at the end of the run; press Start over.
- Predict first: before a run, choose the variable, then Growth, Decline, Equilibrium, Overshoot and collapse or Decline and recovery, then Simulate (or Skip). Afterwards a card says Correctly predicted or Not what you predicted, and Show the dominant loop.
- Push: the run controls always hold Push with Which variable and Up / Down arrows: a 10 point push now, the model itself is unchanged. When everything sits at 50 nothing moves, so Push lights up and one line "Nothing moves" appears under the controls (its X hides it for that model). Test a disturbance (Variable, Step, At month, Run the test) gives one clean step instead.
- Slow down time: when a loop hits the top of its scale early, the chart offers Slow down time (stretches the pace so the loop peaks around 60 % of the run, at most 20 times slower) and Show without limits. Pace then reads e.g. 6.5x slower in Your model; Normal speed undoes it. Delays typed behind ƒx are exact and never stretch. See How Future Thinking Studio calculates.
- Expected curve toggle draws the textbook curve of the recognised archetype as a dotted line.
- Loop dominance strip under the chart: hover for the loop and period (R1 Word of mouth: Month 0 to 13). Ties show as R1+R2.
- Resting loop: when the run moves but one loop's variables stay where they started, its marker gets a dashed ring and one line names the loop under the run controls; Push then preselects one of its variables. At rest is no error: a balancing loop may sit at its goal.
- Beyond a limit: with No limits on, a value past a variable's minimum or maximum shows the real value with an arrow and a text cue (e.g. 155 % · above 100 % maximum) on the card and in the chart; it clears back within range or when No limits goes off.

## Scenarios (Scenario's, Scénarios)
- Signposts: each scenario card has up to five Signposts, early signs that this future is arriving. Type an observable event; optionally tie it to a variable, rising above or falling below a number. They show on the card, in the enlarged scenario and on the Signposts slide of the Presentation and its PDF.
Needs at least two Exogenous variables; otherwise the step offers To the causal loop diagram. Pick the horizontal and vertical axis variables, press Create the scenario matrix. Four cards Q1 to Q4: click to set a name and a story. Per axis in the side panel: Exogenous variable, Low pole / High pole labels, value at each pole. Delete the scenario matrix removes it (Undo on Models restores it). Cards show a rating mark (++, +, 0, -, --) once indicators and a strategy exist.

## Wind tunnel (Windtunnel, Soufflerie)
Needs a scenario matrix (else To the scenarios), a performance indicator (else To the causal loop diagram) and a Policy variable. + Strategy adds up to four; each has a name, description, a slider per policy variable, and Delete strategy. The table has scenarios as rows and strategies as columns, each cell a rating and chart; the bottom row says Robust, Fragile or Not robust. A help column on the right explains what you clicked.

## Presentation (Presentatie, Présentation)
Tells the model's whole story in one order, the same in the slideshow, the Steps panel and the PDF: Driving forces (radar), the diagram (a starter's prepared steps first, then The complete causal loop diagram), one slide per feedback loop (highlighted, with its R/B type, its chain of variables and when it dominates the base run), Behaviour over time per strategy, Four scenarios with their narratives, Signposts, Wind tunnel (ratings and robustness) and a Conclusion built only from the model's own loops, scenarios and windtunnel results. A part the model has nothing for is skipped. The Steps panel (right) shows Step 3 of 16 and All steps to jump. Keys: next with the next button, Right arrow, Page Down or space; previous with the left button, Left arrow or Page Up; F toggles full screen; Esc stops. Download as PDF saves one landscape A4 page per slide, named after the model (hidden in full screen). Full screen hides the sidebar and top bar. Name loops first for a better story.

## Share menu
- Save as file: a .scenario.json with everything. Open file: opens one as a new entry; an invalid file is refused and the open model stays.
- Export as image (SVG) or (PNG, twice size): transparent background, light colours, copyright line, built from the model, not the screen.
- Copy share link: whole model in the link; the receiver gets their own copy. A link not copied in full cannot be read; send the file instead.
- Show QR code: choose Starter model (short link to the original starter, only if the model came from one) or This model as it is now (large models may not fit). Copy button for the link. On localhost participants cannot scan it; it needs a public address, as the hosted edition has.
- In the hosted edition, Open from my models appears at the top for signed-in members.

## Settings (Instellingen, Paramètres)
- Appearance: System / Light / Dark, Card shadows (off by default), Text size Smaller / Default / Larger. Screen only; images are not affected.
- Language: NL, EN or FR for the interface and later starters. First visit opens in English.
- Diagram: Marks on the arrows, + / - or s / o.
- Charts: Automatic, Zoomed or Full.
- Hosted edition: Exporting images (Leverage and Leap: Colours Light / Dark, Shadows, Copyright line); Account with Profile (name and photo from coachsteff.live, plan Learn, Leverage or Leap, My account, Sign out). Chart range and folders follow the account; other settings stay in the browser.
- About: version, licences (code AGPL-3.0-or-later, starters and docs CC BY-SA 4.0), View the source.

## Keyboard and touch
- Move the canvas: hold space and drag, two-finger scroll, or middle mouse button. Zoom: pinch, Ctrl/Cmd + scroll, or the + and - buttons (30 to 250 %); the frame button fits the diagram.
- Select several: drag across empty space. Arrow keys nudge 1 pixel, Shift 10. Cmd/Ctrl+C, X, V copy, cut, paste (also between models). Delete or Backspace removes. Cmd/Ctrl+Z undo, plus Shift redo. Esc deselects. Shortcuts pause while typing in a field.
- Touch: double-tap adds a variable, tap selects, rest a finger then drag selects several, one finger on empty space or two fingers anywhere moves, pinch zooms, double-tap edits a comment.

## Limits and languages
Time horizon 4 to 120. Loops up to seven variables, at most 24 shown. Four strategies, four scenarios, one matrix per model. Interface in English, Dutch and French; a model keeps its own words. A model is a way to explore assumptions, not a forecast.
