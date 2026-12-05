# Contributing to GIF Search

Thanks for helping. This guide covers setting up the project, the scripts and quality gates, how
work is tracked, and where the design decisions are written down.

## Setup

You need:

- macOS with [Asyar](https://github.com/Xoshbin/asyar) 0.1.2 or later, to run the extension.
- Node.js 22 or later (`.node-version` pins the version CI uses).
- pnpm, at the version in `package.json`'s `packageManager` field. With Corepack:
  `corepack enable`.
- [beads](https://github.com/gastownhall/beads) (`bd`), for issues and the pre-commit hook.

Then:

```bash
pnpm install
```

### Dependency build scripts

pnpm runs a dependency's build script only if `pnpm-workspace.yaml` approves it under
`allowBuilds`, and `pnpm install` fails while a build is neither approved nor denied:

- `esbuild: true`. Vite needs esbuild's native binary.
- `keytar: false`. Only `asyar publish` uses it, to keep the GitHub login in the Keychain. Set it
  to `true` (or run `pnpm approve-builds`) on the machine you publish from.

If a dependency update adds another package with a build script, decide whether it needs to run
and add it to `allowBuilds` with `true` or `false`.

## Scripts

| Script                  | What it does                                                                   |
| ----------------------- | ------------------------------------------------------------------------------ |
| `pnpm run dev`          | Builds, links the extension into Asyar and rebuilds when `src/` changes.       |
| `pnpm run check`        | Runs every quality gate below, in order. Run it before each commit.            |
| `pnpm run typecheck`    | `tsc --noEmit` and `svelte-check`, failing on any error or warning.            |
| `pnpm run lint`         | ESLint (typescript-eslint strict and eslint-plugin-svelte) with zero warnings. |
| `pnpm run format`       | Formats everything with Prettier.                                              |
| `pnpm run format:check` | Checks formatting without changing files.                                      |
| `pnpm run test`         | Runs the tests with v8 coverage. Fails below 100%.                             |
| `pnpm run test:watch`   | Runs the tests in watch mode.                                                  |
| `pnpm run test:live`    | The opt-in live test against the real APIs. See [Live test](#live-test).       |
| `pnpm run validate`     | `asyar validate`: checks `manifest.json`.                                      |
| `pnpm run build`        | `asyar build`: Vite build plus Asyar's output checks.                          |
| `pnpm run deps:audit`   | `pnpm audit`.                                                                  |

`scripts/generate-icon.sh` regenerates `public/assets/icon.png` (needs ImageMagick 7).

To try a change in Asyar, run `pnpm run dev`, then open **GIF Search** from Asyar. Run
`pnpm exec asyar unlink` when you're done, or Asyar keeps loading the extension from your checkout.

## Quality gates

`pnpm run check` must pass before every commit. It runs, in order:

1. Type checks: `tsc` and `svelte-check`, with no errors or warnings.
2. ESLint with `--max-warnings 0`.
3. Prettier's check.
4. vitest with 100% line, branch, function and statement coverage. No file is excluded from
   coverage: a line that can't be covered is a design problem to fix, not to exclude.
5. `asyar validate`.
6. `asyar build`.
7. `pnpm audit`.

The same gates run in GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) on
every push and pull request, after a frozen-lockfile install.

### Pre-commit hook

The gates also run before each commit, through beads' own git hooks. `bd hooks install` installs
them and points git's `core.hooksPath` at `.beads/hooks/`. The project's gates are chained at the
end of [`.beads/hooks/pre-commit`](.beads/hooks/pre-commit), outside beads' managed markers, so
reinstalling the hooks keeps them. Don't add a separate hook manager: it would replace beads' hooks.

The hook checks the working tree, not just the staged changes. Skip it once with
`git commit --no-verify` only when you have a reason, and CI still runs the gates.

## Tests

- Tests live next to the code, in `src/**/*.test.ts`, and run in jsdom.
- The main seam is the host interface in [`src/host/host.ts`](src/host/host.ts). Tests build a fake
  host with `createFakeHost()` from `src/testing/fakeHost.ts`, mount the real view against it and
  drive it as a user would: type a query, press the arrow keys, press Enter. They assert what the
  user or the outside world sees: the grid, messages, the spawn command and the clipboard path.
- Only the SDK adapters (`src/host/sdkView.ts`, `src/host/sdkWorker.ts`) import `asyar-sdk`. Their
  tests, and the entry points' tests, mock it with `src/testing/fakeSdk.ts`.
- Recorded GIPHY and KLIPY responses are in `src/testing/fixtures/`, with the keys removed. Prettier
  ignores them so they stay byte-for-byte as recorded.

### Live test

`pnpm run test:live` calls the real GIPHY and KLIPY APIs. It is opt-in: `pnpm test`, coverage and
CI never run it.

1. Create a `.env` file in the project root (git ignores it):

   ```bash
   GIPHY_API_KEY=your-giphy-key
   KLIPY_API_KEY=your-klipy-key
   ```

   See the README for [getting a GIPHY key](README.md#get-a-giphy-api-key) and
   [getting a KLIPY key](README.md#get-a-klipy-api-key). Variables already set in the environment
   work too.

2. Run `pnpm run test:live`.

Only `GIPHY_*` and `KLIPY_*` variables are read, and the tests never print a key or a URL (the URL
carries the key). Each run uses a few of the 100 calls per hour that new GIPHY and KLIPY keys allow.
A missing key fails that Provider's tests with a message saying which variable to set.

## Issues and workflow (beads)

Issues, specs and tickets live in beads, driven by the `bd` CLI. See
[`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md) for the conventions, and run
`bd prime` for beads' own reference. In short:

```bash
bd ready                    # open issues with no open blockers
bd show <id>                # read an issue; `bd comments <id>` for its thread
bd update <id> --claim      # take an issue (assigns it and sets it in progress)
bd comment <id> "..."       # record a decision or a handoff note
bd close <id> --reason "..."
```

- The live store is a local Dolt database under `.beads/`. `.beads/issues.jsonl` is an export that
  is committed with the code. Refresh it with `bd export -o .beads/issues.jsonl` before a commit
  that should carry issue changes. Don't edit it by hand.
- Labels follow [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md).
- Don't keep TODO lists in markdown files: file a beads issue instead.

## Design docs

- [`GLOSSARY.md`](GLOSSARY.md) defines the domain terms (**Provider**, **GIF**, **Rendition**,
  **Thumbnail**, **Original**, **Trending**, **Rating**). Use them in code, tests and docs, and
  avoid the synonyms it lists.
- [`docs/adr/`](docs/adr/) holds the architecture decision records. ADR-0001 explains why copying
  spawns `/usr/bin/base64`. Add a new ADR when you make a decision that is hard to reverse or
  surprising without its context.
- [`docs/upstream/`](docs/upstream/) holds drafts of the proposed Asyar issue and PR for a
  "copy file from URL" API, which would let the extension drop `shell:spawn`.

## Code conventions

- Strict TypeScript and Svelte 5.
- Every module except the SDK adapters depends on the host interface, never on `asyar-sdk`.
- Each Provider's API knowledge stays in its own module (`src/giphy.ts`, `src/klipy.ts`).
- All file and clipboard work goes through `copyGif` in `src/gifCopier.ts` (ADR-0001).
- API keys are read only from preferences, and never logged, shown or put in an error message.
- Exported functions and types have TSDoc comments.

## Releases

Versions follow [semantic versioning](https://semver.org/). To release:

1. Set the same version in `package.json` and `manifest.json`.
2. Move the changes under **Unreleased** in [`CHANGELOG.md`](CHANGELOG.md) to a new version
   section.
3. Commit, push, and make sure CI passes.
4. Run `pnpm exec asyar publish`. It creates the `v<version>` tag and GitHub Release and submits
   the extension to the Asyar Store for review. Use `--dry-run` first.
5. Run `pnpm exec asyar pack` and attach the `.asyar` file it writes to the GitHub Release. That
   file is what Asyar's **Install from File…** accepts. Publish attaches only a `.zip`.
