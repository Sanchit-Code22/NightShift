# Bug Autopsy Crew: case builder

Part 1 of a Night Shift hackathon project. Later, agents will investigate bugs overnight on Omega, using only `@future-agi/omega-*` packages (never the `@omega` scope). This repo builds only the **cases** the agents will investigate. No agent code exists yet.

## Tools

- **Tirion**: the main tool used to build this project.
- **Claude Code**: used for planning, review and writing code, including Windows support and the page design drafts.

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

Needs Node.js 22.18+ and git. Works on macOS, Linux and Windows (no WSL needed). Run `npm ci` once first.

On Windows, install [Git for Windows](https://git-scm.com/download/win) and run the same commands in PowerShell. Tirion is found in its default install folder (`%LOCALAPPDATA%\Programs\tirion`); use `--tirion=PATH` or `TIRION_BIN` for another place.

```
node src/build-cases.js [--workspaces=DIR] [--max=3]
npm test
```

`npm ci --ignore-scripts` is used for marked. If a build ever needs install scripts, the builder stops and reports it.

## How workspaces hide the fix

Each workspace is a new git repo that fetches only the parent commit, so it holds the parent and its ancestors and nothing later. It has no remote or tags. The builder checks that no later commit exists in it and that the hidden test files are not present as the fix has them.

## The crew (Part 2)

For each case an Omega workflow (`defineWorkflow` + `AgentWorkflowRunner`) runs: intake, reproduce, time of death (git bisect), treat (Tirion, up to 3 attempts), verify, second opinion, report. A checkpoint is saved to `runs/<run-id>/checkpoints/latest.json` after every step, and every step is safe to repeat.

```
npm run prepare-crew -- case-003      # once, before a run: npm ci --ignore-scripts in the workspace
npm run seal                          # lock answers/ into the next free answers[-N].sealed, remove work/marked (passphrase, no echo)
npm run crew -- run case-003          # run one case (--tirion=PATH picks the tirion binary)
npm run crew -- run --resume <run-id> # continue a killed run from its last checkpoint
npm run nightly                       # run every case that is not finished (resumes unfinished runs)
npm run shift                         # night shift: nightly, then one second try per unsolved case, until 06:00
npm run nightly                       # run every case that is not finished (resumes unfinished runs, retries after an outage)
npm run nights                        # rebuild the saved nights in docs/data from runs/
npm run verify-log -- <run-id>        # check the hash chain of runs/<run-id>.jsonl
npm run unseal                        # morning: bring answers/ back from every answers*.sealed
npm run grade -- <run-id>             # hidden tests, file overlap, time of death, audit -> reports/<id>.md
npm run e2e                           # case-003 end to end with a FAKE Tirion, with kill and resume
```

The run refuses to start while `answers/` or `work/marked` is readable. The crew never runs npm install/view/pack, curl or git fetch: dependencies are installed by `prepare` before the run. Limits per case: 30 minutes and 4 Tirion runs, checked before every Tirion call. The confidence score (0-100) comes from the fixed formula in `src/crew/confidence.js`. Tests use `test/helpers/fake-tirion.js`, so they cost nothing.

### Saved nights

After every case the crew saves the night to `docs/data/nights/<date>.json` and lists it in `docs/data/nights.json`: results, scores, evidence, what went wrong, what needs you and a timeline. The files are built from the event logs, so they survive a crash and `npm run nights` can build them again. A night runs from noon to noon in the computer's time zone (`NIGHT_TZ` changes it) and has the date of its evening. Folder paths and user names are taken out, because the files are published.

### Design only: Sonar check (step 5b, not built)

After verify passes, run the SonarQube scanner on the files the fix changed (offline server or `sonar-scanner` against a local instance, never during the Tirion runs). A new bug, vulnerability or code smell on the changed lines would count as a failed check and be sent back to Tirion like a test failure (inside the same retry budget). The result would be added to the report and to the confidence formula as a new part.

### More cases

`npm run build-cases-batch2` adds up to 120 cases from marked's 2023–2025 `fix:` commits after the ones in `cases/` (`--append --since --until --start`, see `src/build-options.js`).

### Crash drills

```
node src/crew.js shift --until=HH:MM --kills=N [--seed=S]   # npm run shift-drill: until 17:00, 3 kills
```

The supervisor writes N random kill times to its own hash-chained log (`runs/supervisor-<stamp>.jsonl`) before any work, runs `nightly --until` as a child in its own process group, SIGKILLs that group at each time (Tirion dies with its crew, see `src/crew/tirion-guard.js`) and starts it again 30 s later. When the cases run out it runs `nightly --recheck`: every solved case once more, to measure consistency. A step that was killed is run again and its Tirion calls are not counted (`attempt.interrupted`).

## Night Shift Console (Part 3)

A local, read-only web view of the crew: live during the night, a morning report afterwards.

```
npm run console       # then open http://127.0.0.1:4317
```

- **Shift sky:** a band on Live and the morning report whose x axis is the night (to 06:00): a mark for each finished case, the time now and the time left.
- **Live:** the running case with its 7 steps and limits, a trace waterfall of the night (one row per case on the real clock), the case table and a plain-English activity feed (Server-Sent Events).
- **Permissions and second opinion:** Tirion runs with `--access workspace --prompt-permission-mode fail-on-ask` and no network (a request that needs approval is denied and ends that call); every approval or denial is logged (`tirion.permissions`) and listed in the report and the audit. A second opinion whose call fails is `COULD_NOT_CHECK` (0 of 15 points).
- **Morning report** (`#/report` or `#/morning`): a summary with four numbers, filters, search and a sortable results table; copy the summary or print it.
- **Runs** (`#/runs`): every run with its log check.
- **Run detail** (`#/run/<id>`): Overview, Timeline, Fix (unified diff) and Log tabs.
- **Keys and theme:** `g l` and `g r` switch pages, `j`/`k` move in tables, `Enter` opens, `?` lists them. Light and dark follow the system; the sidebar has a toggle.

It binds to 127.0.0.1 only, reads only `runs/`, `reports/` and `cases/`, and never writes or runs commands. A run with no event for 15 minutes is treated as interrupted (shown as Interrupted). Outcomes are counted once per case (a running run, else the newest finished one); time, Tirion runs and retries are summed over all runs.

## License

MIT
