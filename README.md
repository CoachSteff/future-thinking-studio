<p align="center">
  <a href="https://futurethinkingstudio.coachsteff.live">
    <img src="public/favicon.svg" alt="Future Thinking Studio" width="96">
  </a>
</p>

<h1 align="center">Future Thinking Studio</h1>

<p align="center">
  A studio for systems thinking and strategic foresight. By Steff Vanhaverbeke, <a href="https://coachsteff.live">CoachSteff.live</a>.
</p>

<p align="center">
  <a href="https://github.com/CoachSteff/future-thinking-studio/releases"><img alt="Release" src="https://img.shields.io/github/v/release/CoachSteff/future-thinking-studio?color=00BFFF&label=release"></a>
  <a href="LICENSE"><img alt="Licence: AGPL-3.0" src="https://img.shields.io/github/license/CoachSteff/future-thinking-studio?color=659E2E"></a>
  <a href="LICENSE-CONTENT.md"><img alt="Content: CC BY-SA 4.0" src="https://img.shields.io/badge/content-CC%20BY--SA%204.0-659E2E"></a>
  <a href="TRADEMARKS.md"><img alt="Brand: all rights reserved" src="https://img.shields.io/badge/brand-all%20rights%20reserved-393939"></a>
  <a href="CONTRIBUTING.md"><img alt="Purpose: educational example" src="https://img.shields.io/badge/purpose-educational%20example-393939"></a>
  <a href="CONTRIBUTING.md"><img alt="Contributions: not accepted" src="https://img.shields.io/badge/contributions-not%20accepted-393939"></a>
  <br>
  <a href="CHANGELOG.md"><img alt="Keep a Changelog" src="https://img.shields.io/badge/changelog-keep%20a%20changelog-393939"></a>
  <a href="https://semver.org"><img alt="Semantic Versioning" src="https://img.shields.io/badge/semver-2.0.0-393939"></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-393939?logo=typescript&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-393939?logo=react&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-393939?logo=vite&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind%20CSS-4-393939?logo=tailwindcss&logoColor=white">
  <img alt="Languages: NL, EN, FR" src="https://img.shields.io/badge/languages-NL%20%7C%20EN%20%7C%20FR-393939">
</p>

> **An educational example.** This repository is published so you can learn from it: copy and adapt it under the
> AGPL-3.0-or-later, without the CoachSteff and Future Thinking Studio brand. Issues and pull requests are closed
> without review; changes come from Steff's own backlog and appear in the [changelog](CHANGELOG.md). See
> [CONTRIBUTING.md](CONTRIBUTING.md).

An educational studio for systems thinking and strategic foresight. Participants frame a question, build a
causal loop diagram, predict its behaviour over time, simulate it, identify the feedback loops that drive it,
and test strategies across a scenario matrix.

Made by Steff Vanhaverbeke (CoachSteff) for workshops with adults. The trainer presents on a projector;
participants work on their own laptops. The interface speaks Dutch, English and French, and uses the
standard terminology of systems thinking and system dynamics throughout, because learning that vocabulary
is part of the point.

Everything runs in the browser. There are no accounts and no server: a model stays on the participant's
device unless they choose to share it.

**Try it:** [futurethinkingstudio.coachsteff.live](https://futurethinkingstudio.coachsteff.live)

**Status:** working prototype, ready to be tried in a first workshop.

## The sidebar

**New model** opens a blank canvas. **Projects** holds your own models, kept automatically in this browser
in folders, and the starter models as a folder of their own. **Recent** lists the models you opened or
changed last, with a dot beside the open one. **Settings** holds language, appearance and the chart's range.
In between are the steps on the open model:

| Step | What participants do |
|---|---|
| Models | Set the research question, the time horizon and the system boundary in the side panel. Draw variables, as stocks or auxiliaries, and causal links, each with a polarity (same or opposite, marked + / − or s / o as chosen in Settings), a strength and a delay (exact values and formulas behind ƒx), and add comment boxes (with a colour and markdown). Feedback loops (R, B) appear on the canvas as soon as a chain of links closes; click one to read about it, name it, see when it dominates and which system archetype it belongs to; the side panel lists every loop and archetype. Press Simulate under the canvas to open the behaviour-over-time chart and watch dots travel along the active links; apply pulses, keep editing, and optionally predict the behaviour of one variable first. A strip under the chart shows which loop dominates when. |
| Scenarios | Turn two critical uncertainties, carried by exogenous variables, into a scenario matrix of four plausible futures. |
| Wind tunnel | Test up to four strategies, each a set of policy variables, in all four scenarios and see which one is robust. |
| Presentation | The trainer builds the diagram up loop by loop on the projector, full screen. |

## Running a workshop

**Before.** Pick a starter model under Projects, or prepare your own and save it as a file. Check the
Presentation step: starter
models come with a prepared walkthrough; your own models are revealed feedback loop by feedback loop.

**In the room.** Open the model menu at the top right and choose *Show QR code*. Participants scan it and
get their own copy of the starter model on their laptop or phone. For a model you built yourself, copy the
share link and post it in the chat. Present with the Presentation step; let participants work through the steps
on their own device.

**After.** Participants save their model as a `.scenario.json` file, or keep working: the app remembers the
model in their browser.

The QR code and share links only work for others once the app runs on a public address. On `localhost`
the app warns about this.

## Starter models

| Starter | System archetype |
|---|---|
| Agency growth & burnout | Limits to growth, with a scenario matrix and three strategies |
| Feast-or-famine freelancer | Balancing process with delay |
| Discount death spiral | Fixes that fail |
| AI adoption & team trust | Shifting the burden, with a side effect |
| Shop cash & supply delay | Balancing process with delay |
| Consultancy futures | Scenarios and wind tunnelling, two strategies |

Every starter is available in Dutch, English and French and loads in the language of the interface.

## What the model is, and is not

You can build and run a model without a single number (low to high, weak to strong, no to long delay). A
plain variable is a level from 0 to 100 that moves towards where its causes push it, read against the middle,
so a setting of 80 pushes from the first moment, a reinforcing loop fills up in an S-curve and a balancing loop
settles; the cards fill and drain while it runs. Variables that really pile up are stocks. Behind **ƒx** a
variable takes a unit, exact values, limits, exact percentages and delays, and formulas, and then runs on the
exact stock-and-flow rule of system dynamics. It shows what your assumptions imply over time; it does not
forecast. Loop dominance follows the Loops That Matter method. The studio is in beta while this settles.

How every rule works, with a worked example: [docs/model-rules.md](docs/model-rules.md).
More background on how the app is built: [docs/design.md](docs/design.md).

## Run it yourself

You need [Node.js](https://nodejs.org) 20 or later.

```bash
npm install
npm run dev
```

The app opens on `http://localhost:4110`. `npm test` runs the tests.

## Host it

`npm run build` makes a static version in `dist/`: plain HTML, CSS and JavaScript with relative paths, no
server code. Copy the contents of `dist/` to any web server or static host, in the root of a site or in a
subfolder. Share links and QR codes then point to that address.

## Editions

This repository is the **community edition**: complete on its own, no accounts, work kept in the
browser. Another edition can build on it without changing it, by depending on this package (pinned to a
release tag) and starting the app with its own edition object:

```ts
import { mount } from 'future-thinking-studio';
import 'future-thinking-studio/styles.css';

mount({
  id: 'my-edition',
  persistLocally: false,            // work lasts as long as the browser tab
  TopbarExtra: AccountButton,       // controls in the top bar
  ModelMenuItems: LibraryItems,     // extra entries in the model menu
  Aside: Assistant,                 // a panel beside every step; currentView() says what is on screen
  // a folder beside the starter models under Projects
  starterFolders: [{ id: 'archetypes', label: 'x.archetypes', description: 'x.archetypes.about', models: (locale) => archetypeModels(locale) }],
  // its own saved models in place of the browser library: a panel on Projects, and the Recent list
  projects: { Panel: MyModels, useRecent: useRecentModels, open: (id) => openFromAccount(id) },
  // sections in the settings panel, after the studio's own; same group key = same heading
  settingsSections: [{ id: 'account', group: 'x.group', label: 'x.account', description: 'x.account.about', render: AccountSettings }],
  useExportStyling: () => isPaidMember(), // lets this person style exported images
  actions: libraryActions,            // assistant actions of its own, next to the studio's
  FactorData: DataUpload,             // a section in a variable's panel: turn it into a data variable (factor.data)
  messages: { nl: { 'x.archetypes': 'Archetypes' }, en: { 'x.archetypes': 'Archetypes' }, fr: { 'x.archetypes': 'Archétypes' } },
});
```

Every field is optional. Import only from the package root (`src/index.ts`): it exports `mount`, the
edition types, the model store (`useStudio`), the preferences store, the share helpers, the
translation function, the map preview (`MiniMap`), the engine (`engineFor`) and the action API an assistant
uses to do what a person can do (`studioActions`, `actionDeclarations`, `runAction`). A Tailwind build in the other edition must also scan this package's `src`.

## Licence

Code: [AGPL-3.0-or-later](LICENSE). If you run a modified version for others, you share your changes under
the same licence. Starter models and documentation: [CC BY-SA 4.0](LICENSE-CONTENT.md).
The CoachSteff and Future Thinking Studio names, logos and the "Designed by CoachSteff" signature are
reserved: [TRADEMARKS.md](TRADEMARKS.md).
