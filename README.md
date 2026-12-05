# GIF Search for Asyar

An Asyar launcher extension that searches GIPHY and copies the
animated GIF to the clipboard as a file, so pasting delivers the GIF rather than a link.

Status: in development (v0.1). Full documentation arrives with the first release.

## Development

```bash
pnpm install
pnpm run check   # every quality gate: types, lint, format, tests at 100% coverage, validate, build, audit
pnpm run dev     # build, link into Asyar and rebuild on change
```

The same gates run in GitHub Actions and in the beads pre-commit hook (`.beads/hooks/pre-commit`).
