# Issue tracker: beads

Issues and specs for this repo live in [beads](https://github.com/gastownhall/beads), driven by the `bd` CLI. Issue IDs look like `asyar-gif-search-a3f2dd`. Run `bd prime` for beads' own workflow reference.

## Storage and source control

- The live store is an embedded Dolt database under `.beads/`, which `.beads/.gitignore` keeps out of git.
- Issues are source controlled as `.beads/issues.jsonl`. `export.auto` is on, so `bd` rewrites that file after write commands, at most once every 60 seconds.
- Before a commit that should carry issue changes, refresh the export so it is current: `bd export -o .beads/issues.jsonl`, then stage it with the code.
- Don't edit `issues.jsonl` by hand, and don't `bd import` it during normal work. It is an export, and the Dolt database is the source of truth.
- No Dolt remote is configured. Once the repo has a git remote, `bd dolt push` / `bd dolt pull` can be added for cross-machine sync.

## Conventions

Add `--json` to any read command for machine-readable output.

- **Create an issue**: `bd create "Title" -t <bug|feature|task|epic|chore> -p <0-4> -d "..."`. For multi-line bodies, pipe a heredoc into `--stdin`. Add `--acceptance "..."` for acceptance criteria and `-l a,b` for labels. `--silent` prints only the new ID.
- **Read an issue**: `bd show <id> --json`, then `bd comments <id> --json` for the comment thread.
- **List issues**: `bd list --json` with `--status open,in_progress`, `-l <label>` (all must match), `--label-any <label>` or `--all` (to include closed). `bd ready --json` lists open issues with no open blockers.
- **Make an issue a child of a parent**: `bd create "..." --parent <parent-id>`, or `bd update <id> --parent <parent-id>` afterwards. List children with `bd children <parent-id> --json`.
- **Blocking**: `bd dep <blocker-id> --blocks <blocked-id>`, which is the same as `bd dep add <blocked-id> <blocker-id>`. A ticket is unblocked when every blocker is closed, and only then does it appear in `bd ready`. To inspect blockers, run `bd dep list <id>`.
- **Comment on an issue**: `bd comment <id> "..."`, or `bd comment <id> --stdin` for multi-line text.
- **Apply / remove labels**: `bd update <id> --add-label <label>` / `--remove-label <label>`.
- **Close**: `bd close <id> --reason "..."`. For a longer explanation, post it with `bd comment` first.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(There is no PR host yet. `/triage` reads this flag.)_

## When a skill says "publish to the issue tracker"

Create a beads issue with `bd create`.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single epic with **child** issues as tickets.

- **Map**: an epic labelled `wayfinder:map`, with the Notes / Decisions-so-far / Fog body as its description: `bd create "..." -t epic -l wayfinder:map --stdin`.
- **Child ticket**: `bd create "..." --parent <map-id> -l wayfinder:<type>`, where the type is `research`, `prototype`, `grilling` or `task`. Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: `bd ready --parent <map-id> --unassigned --sort oldest --json` lists open, unblocked, unclaimed children, and the first one wins.
- **Claim**: `bd update <id> --claim` (sets assignee and `in_progress` atomically) as the session's first write.
- **Resolve**: `bd comment <id> "<answer>"`, then `bd close <id>`, then append a context pointer (gist + ID) to the map's Decisions-so-far by rewriting its description: `bd update <map-id> --stdin`.
