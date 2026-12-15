# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.24.0] - 2026-12-15

### Fixed

- On a phone a scenario's narrative grows with its text, so the whole story shows without scrolling inside the field (B-101).
- On a phone in landscape, fitting the map keeps every card clear of the map toolbar (B-100).
- On a phone in landscape the sidebar shows a soft shadow where more icons sit out of view, and scrolling it no longer drags the page (B-099).
- Chart end labels are no longer cut off on the iPad or in the enlarged chart: a long name wraps onto two lines, and a name that still has to be shortened shows in full on tap, keyboard focus or hover (B-109).
- On a phone in landscape, Wind tunnel and Presentation fold the help into a strip beside the content, so a strategy card and the diagram fit on screen; one tap opens the help (B-098).

## [0.23.5] - 2026-12-13

### Fixed

- The English interface calls the fifth step "Wind tunnel" instead of "Windtunnel": sidebar, help, presentation slide and conclusion (B-151).

## [0.23.4] - 2026-12-13

### Changed

- `BACKLOG.md` and `PROGRESS.md` no longer name other apps, the server or local paths (B-150).

## [0.23.3] - 2026-12-13

### Fixed

- `BACKLOG.md` and `PROGRESS.md` are back in the repository; v0.23.2 had taken them out by mistake (B-149).

## [0.23.2] - 2026-12-13

### Added

- `TRADEMARKS.md`, `CONTRIBUTING.md`, an educational-example notice and badges at the top of the README: the code stays AGPL-3.0-or-later, the brand is reserved, and issues and pull requests are not taken (B-145).

### Changed

- `BACKLOG.md` and `PROGRESS.md` are local working files and no longer published in the repository; what shipped
  stays in this changelog (B-145).
- The design system package is pinned at v2.0.0 instead of v1.1.1; its tokens are unchanged and the app uses none of the components that changed, so there is no visible change (B-147).
- `src/styles/app.css` names the design system package as the source of the brand tokens and no longer repeats four of them (`--surface-raised`, `--sidebar-width`, `--sidebar-width-compact`, `--topbar-height`) with the package's own values; no visible change (B-146).

## [0.23.1] - 2026-12-13

### Changed

- The brand tokens come from the design system package `@coachsteff/designed-by-coachsteff`, pinned at v1.1.1, instead of a copy in `src/styles/tokens.css`; no visible change (B-144).

## Earlier versions

Versions v0.21.0 to v0.23.0 are described on the [GitHub releases page](https://github.com/CoachSteff/future-thinking-studio/releases).

[Unreleased]: https://github.com/CoachSteff/future-thinking-studio/compare/v0.24.0...HEAD
[0.24.0]: https://github.com/CoachSteff/future-thinking-studio/compare/v0.23.5...v0.24.0
[0.23.5]: https://github.com/CoachSteff/future-thinking-studio/compare/v0.23.4...v0.23.5
[0.23.4]: https://github.com/CoachSteff/future-thinking-studio/compare/v0.23.3...v0.23.4
[0.23.3]: https://github.com/CoachSteff/future-thinking-studio/compare/v0.23.2...v0.23.3
[0.23.2]: https://github.com/CoachSteff/future-thinking-studio/compare/v0.23.1...v0.23.2
[0.23.1]: https://github.com/CoachSteff/future-thinking-studio/compare/v0.23.0...v0.23.1
