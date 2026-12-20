# Bug Autopsy Crew: case builder

Part 1 of a Night Shift hackathon project. Later, agents will investigate bugs overnight on Omega, using only `@future-agi/omega-*` packages (never the `@omega` scope). This repo builds only the **cases** the agents will investigate. No agent code exists yet.

## Tools

- **Tirion**: the main tool used to build this project.
- **Claude Code**: used for planning and review.

## What a case is

A case is a real bug from [marked](https://github.com/markedjs/marked) (2026 fix commits). A case is kept only if the fix's new tests:

1. are added to the parent commit, where the parent's existing tests pass first,
2. **fail on an output mismatch** (expected vs actual HTML), not on a build error, crash, timeout or missing file,
3. **pass** on the fix commit.

Every rejected commit gets a recorded reason (`answers/rejected.json`).

## Layout

| Path | Contents | Agents may see it? |
|---|---|---|
| `cases/<id>/case.json` | Symptom only: input, expected output, actual output | yes |
| `~/night-shift-workspaces/<id>/` | Git checkout of the parent commit with older history only | yes |
| `answers/<id>.json` | Fix commit, changed files, hidden tests (git-ignored) | **never** |
| `work/` | Clone of marked and temp build folders (git-ignored) | **never** |

Workspaces are created outside this repo so an agent cannot reach `answers/` or `work/` with `../..`. Change the location with `--workspaces=DIR` or `NIGHT_SHIFT_WORKSPACES`. A folder inside this repo is refused.

> **Important for the Omega step:** moving workspaces is only the first protection. When agents are added, their file access must also be restricted to their own workspace folder (for example with a sandbox or path allow-list). Otherwise they can still read `answers/` by absolute path.

## Usage

Needs Node.js 22.18+ and git. There are no dependencies.

```
node src/build-cases.js [--workspaces=DIR] [--max=3]
npm test
```

`npm ci --ignore-scripts` is used for marked. If a build ever needs install scripts, the builder stops and reports it.

## How workspaces hide the fix

Each workspace is a new git repo that fetches only the parent commit, so it holds the parent and its ancestors and nothing later. It has no remote or tags. The builder checks that no later commit exists in it and that the hidden test files are not present as the fix has them.

## License

MIT
