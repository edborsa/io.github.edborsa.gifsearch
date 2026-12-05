# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-05

First release.

### Added

- **GIF Search** command: a view that searches in Asyar's own search bar and shows **Trending**
  GIFs when the query is empty.
- Search as you type, starting once the query has stayed unchanged for 500 ms. Responses that
  arrive out of order never replace newer results.
- A grid of up to 24 animated thumbnails that load as they scroll into view, with a placeholder
  while loading or after a failure.
- Keyboard selection with the arrow keys, clamped at the grid's edges, with the selected tile
  scrolled into view. Enter or a click copies the selected GIF.
- Copying the full-size GIF to the clipboard as a file, so pasting delivers the animated GIF. The
  file is written to `/tmp/asyar-gif-<gif-id>.gif` by `/usr/bin/base64` (see ADR-0001). A
  "copying" state shows while it downloads, and a "Copied" confirmation hides the launcher.
- Two Providers, GIPHY and KLIPY, picked with the **Provider** preference. Each has its own
  encrypted API key preference, and neither key is required up front.
- **Rating** (G, PG, PG-13, R; default PG-13) and **Language** (11 languages; default English)
  preferences. Preference changes apply right away.
- Messages for a missing or rejected API key, rate limiting, network failures and timeouts, empty
  results, GIFs over Asyar's 10 MiB limit, and failed copies.
- Attribution: "Powered by GIPHY", or "Powered by KLIPY" plus a "Search KLIPY" heading.
- Permissions limited to `network`, `clipboard:write` and `shell:spawn` for `/usr/bin/base64`.
- Quality gates (strict type checks, ESLint, Prettier, tests at 100% coverage, `asyar validate`,
  build and dependency audit) in CI and in the pre-commit hook, and an opt-in live test against
  the real GIPHY and KLIPY APIs.
- README, contributing guide, glossary, ADR-0001, MIT license and Dependabot configuration.
