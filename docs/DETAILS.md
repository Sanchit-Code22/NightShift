# Bug Autopsy Crew: details

How the parts work, for people who want to run or change them. The short version is in the [README](../README.md).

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

For each case an Omega workflow (`defineWorkflow` + `AgentWorkflowRunner`) runs: intake, reproduce, time of death (git bisect), treat (Tirion, up to 3 attempts), verify, the SonarQube gate if it is on, second opinion, report. A checkpoint is saved to `runs/<run-id>/checkpoints/latest.json` after every step, and every step is safe to repeat.

```
npm run prepare-crew -- case-003      # once, before a run: npm ci --ignore-scripts in the workspace
npm run seal                          # lock answers/ into the next free answers[-N].sealed, remove work/marked (passphrase, no echo)
npm run crew -- run case-003          # run one case (--tirion=PATH picks the tirion binary)
npm run crew -- run --resume <run-id> # continue a killed run from its last checkpoint
npm run nightly                       # run every case that is not finished (resumes unfinished runs)
npm run shift                         # night shift: nightly, then one second try per unsolved case, until 06:00
npm run nights                        # rebuild the saved nights in docs/data from runs/
npm run verify-log -- <run-id>        # check the hash chain of runs/<run-id>.jsonl
npm run unseal                        # morning: bring answers/ back from every answers*.sealed
npm run grade -- <run-id>             # hidden tests, file overlap, time of death, audit -> reports/<id>.md
npm run e2e                           # case-003 end to end with a FAKE Tirion, with kill and resume
```

The run refuses to start while `answers/` or `work/marked` is readable. The crew never runs npm install/view/pack, curl or git fetch: dependencies are installed by `prepare` before the run. Limits per case: 30 minutes and 4 Tirion runs, checked before every Tirion call. The confidence score (0-100) comes from the fixed formula in `src/crew/confidence.js`. Tests use `test/helpers/fake-tirion.js`, so they cost nothing.

### Saved nights

After every case the crew saves the night to `docs/data/nights/<date>.json` and lists it in `docs/data/nights.json`: results, scores, evidence, what went wrong, what needs you and a timeline. The files are built from the event logs, so they survive a crash and `npm run nights` can build them again. A night runs from noon to noon in the computer's time zone (`NIGHT_TZ` changes it) and has the date of its evening. Folder paths and user names are taken out, because the files are published.

### The SonarQube gate

Off by default: without the two settings the crew runs exactly the steps above. With them, three steps come before the second opinion: `gate-1`, `gate-fix`, `gate-2`.

```
npm run nightly -- --gate-fork=OWNER/marked --gate-project=SONAR_PROJECT_KEY
npm run crew -- gate <run-id> --gate-fork=... --gate-project=...   # a solved run that has no result yet
npm run crew -- gate restore --gate-fork=... --gate-project=...    # after the night, see below
```

`NIGHT_GATE_FORK` and `NIGHT_GATE_PROJECT` do the same as the flags. The logins are the one of the `gh` CLI and, only for a private SonarQube project, `SONAR_TOKEN`.

**Setup, once, by hand:** fork marked, turn off GitHub Actions on the fork, give the account of the crew write access, and import the fork into SonarQube Cloud with Automatic Analysis on. The gate refuses a repository that is not a fork.

**What happens to a fix:**

1. The crew builds one commit on top of the case's base commit, with only the files of the fix. It is always the same commit for the same fix, so a killed step can be repeated.
2. It moves the **main branch of the fork** to the base commit, and waits until SonarQube has scanned it. This is needed because SonarQube's Free plan only checks pull requests into the main branch, and compares them with its latest scan.
3. It pushes the fix to `crew/<run-id>` and opens a pull request, or finds the one that is already there.
4. It waits for the check of exactly that commit. `PASSED` and `FAILED` only come from a finished check. No answer, an error or a missing scan is `NOT_CHECKED`.
5. After `FAILED`, Tirion gets the findings once (the limit is then 5 Tirion runs). Its change must pass the repro test and all existing tests, and may not contain `NOSONAR`. Otherwise the earlier, tested fix stays.

The gate waits at most 9 minutes per round and keeps the last 3 minutes of a case free. Its result is not part of the confidence score. Only `PASSED` means "ready for a person to merge", and the crew never merges.

**Because main moves:** never use the gate from two computers at once. While the cases run, older pull requests can show too many changes; `gate restore` puts main back to the newest base commit. Never fetch the fork into a workspace, because its history has the real fixes.

`gate <run-id>` only checks; it does not send findings to Tirion. It writes to its own log, `runs/<run-id>-gate.jsonl`, and changes neither the log nor the state of the finished run.

### More cases

`npm run build-cases-batch2` adds up to 120 cases from marked's 2023–2025 `fix:` commits after the ones in `cases/` (`--append --since --until --start`, see `src/build-options.js`).

### Crash drills

```
node src/crew.js shift --until=HH:MM --kills=N [--seed=S]   # npm run shift-drill: until 17:00, 3 kills
```

The supervisor writes N random kill times to its own hash-chained log (`runs/supervisor-<stamp>.jsonl`) before any work, runs `nightly --until` as a child in its own process group, SIGKILLs that group at each time (Tirion dies with its crew, see `src/crew/tirion-guard.js`) and starts it again 30 s later. When the cases run out it runs `nightly --recheck`: every solved case once more, to measure consistency. A step that was killed is run again and its Tirion calls are not counted (`attempt.interrupted`).

## Night Shift Console

A local, read-only web view of the crew: live during the night, a morning report afterwards.

```
npm run console       # then open http://127.0.0.1:4317
```

- **Shift sky:** a band on Live and the morning report whose x axis is the shift, from its start to the time it was told to stop. It has a mark for each finished case, the time now, and a red ✕ and a green ↺ where the crew was killed and where it took up the work again.
- **Live:** the running case with its 7 steps and limits, a timeline of the night (one row per case on the real clock), the case table and an activity feed (Server-Sent Events).
- **Morning report** (`#/report` or `#/morning`): the night in one sentence, its numbers, the results table and "What went wrong". Export saves it as one HTML file without scripts; Print has its own page style.
- **Runs** (`#/runs`): every run with its log check, and a filter for the runs that crashed and were resumed.
- **Run detail** (`#/run/<id>`): Overview, Hand-offs, Fix (unified diff) and Log tabs.
- **For judges** (`#/judges`): each scoring point with links to its proof, and the checks of `npm run verify`.
- **Keys and theme:** `g l`, `g r` and `g j` switch pages, `j`/`k` move in tables, `Enter` opens, `?` lists them. Light and dark follow the system; the sidebar has a toggle.

It binds to 127.0.0.1 only, reads only `runs/`, `reports/` and `cases/`, and never writes or runs commands. A run with no event for 15 minutes is treated as interrupted. Outcomes are counted once per case (a running run, else the newest finished one).

Tirion runs with `--access workspace --prompt-permission-mode fail-on-ask` and no network: a request that needs approval is denied and ends that call. Every approval or denial is logged (`tirion.permissions`) and listed in the report and the audit. A second opinion whose call fails is `COULD_NOT_CHECK` (0 of 15 points).
