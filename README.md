# Night Shift: Bug Autopsy Crew

[![Quality gate](https://sonarcloud.io/api/project_badges/measure?project=Sanchit-Code22_NightShift&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=Sanchit-Code22_NightShift)

A crew of eight that fixes real bugs while you sleep. Each case is a bug that the developers of [marked](https://github.com/markedjs/marked) once had to fix. The crew gets only the symptom. It reproduces the bug, looks for the commit that caused it, writes a fix, tests it, and then asks a second agent to break that fix. If the crew is killed in the night, it carries on from its last checkpoint. In the morning you read one report, and every number in it comes from a log you can check.

![The morning report in the Night Shift Console](docs/console-report.png)

## How it works

```mermaid
flowchart LR
  C[Coordinator<br/>Omega] -.runs, saves, resumes.-> I
  I[Intake] --> R[Reproducer] --> T[Time-of-death<br/>git bisect] --> S[Surgeon<br/>Tirion]
  S --> V[Verifier]
  V -- tests fail, up to 3 attempts --> S
  V -- tests pass --> G{SonarQube gate<br/>optional}
  G -- fails, once --> S
  G -- pull request checked --> O[Second opinion<br/>Tirion]
  O --> P[Reporter]
```

| Member | Job | Passes on |
|---|---|---|
| Coordinator | Runs the steps in order and saves a checkpoint after each one (Omega workflow) | the case |
| Intake | Reads the symptom and checks the workspace | a clean checkout |
| Reproducer | Writes and runs a test that shows the bug | a failing test |
| Time-of-death | Uses `git bisect` to find the first bad commit | the cause, or "inconclusive" |
| Surgeon | Tirion writes the fix, in the workspace only and without network | a commit |
| Verifier | Runs the repro test and all existing tests; refuses a fix that changes tests | pass, or the failure for the next attempt |
| SonarQube gate (optional) | Opens a pull request with the fix on our fork of marked and waits for SonarQube's check of that commit. A failed check goes back to the Surgeon once | passed, failed or not checked |
| Second opinion | A separate Tirion call tries to break the fix | holds, broken or could not check |
| Reporter | Scores confidence with a fixed formula, never with a number from a model | the report |

Omega runs the workflow, using only the `@future-agi/omega-*` packages. Commands, limits and file formats are in [docs/DETAILS.md](docs/DETAILS.md).

## Cold cases: why the crew can't cheat

- **The fix is not there.** A workspace holds the code from just before the fix and its older history. It has no later commits, no remote and no tags.
- **The answers are locked.** They are encrypted before the shift, and the crew refuses to start while they can be read.
- **There is no way to look them up.** Tirion has no network and may only touch the workspace of its case.
- **The tests can't be bent.** A fix that changes anything under `test/` is rejected.
- **The grade comes from outside.** In the morning the answers are unlocked, and the real developers' own tests run on the crew's fix. The crew never sees those tests.

## Results

| What | Result | Proof |
|---|---|---|
| A real case, start to end | case-003 solved with one fix attempt, confidence 80 of 100 | [log](runs/case-003-20261222131646.jsonl), [report](reports/case-003.md) |
| A run killed in the middle | resumed from its checkpoint, and solved | [log](runs/case-003-20261221195956.jsonl) |
| The night of 22 December | 47 of 47 cases solved in 1.9 hours: 41 on the first attempt, 4 on a later attempt, 2 in a second run. Then it ran out of cases | [shift log](runs/shift-20261222173058.jsonl), [reports](reports) |
| Second opinion on those 47 fixes | held 27, broke 15, no clear answer on 5 | "Second opinion" in each [report](reports) |
| The real developers' tests on the fixes | pending: the fixes are not graded yet | |
| The longest unattended shift | 5 h 37 min (23 Dec, 17:08 to 22:46 IST), 3 random kills written to the log before the start, 3 resumes from the checkpoint. It stopped itself 34 minutes before its 23:20 deadline because no re-check pass fitted. **Short of the 6 hours the rules ask for**, see below | [supervisor log](runs/supervisor-20261223113853.jsonl), [morning report](https://sanchit-code22.github.io/NightShift/morning-report.html) |
| All the crew's logged work | about 15 h 22 min in 4 separate runs: 1 h 53 min (22 Dec, ran out of cases), 2 h 50 min (stopped early by a re-check bug that Tirion then fixed), 5 h 02 min (stopped by hand), 5 h 37 min (above) | [night 1](runs/shift-20261222173058.jsonl), [drill 1](runs/supervisor-20261222210554.jsonl), [drill 2](runs/supervisor-20261223062644.jsonl), [final shift](runs/supervisor-20261223113853.jsonl) |
| A crew fix checked by SonarQube | pending: the gate is built and tested with fakes, and no real pull request has gone through it yet | [code](src/crew/sonar-gate.js), [tests](test/crew-gate-flow.test.js) |

"Solved" means that the repro test and all existing tests of marked pass on the fix. A fix that the second opinion broke still counts as solved, but it loses 15 points of confidence and a person should look at it first.

Don't take our word for it. Read the results from the logs:

```
npm run verify
```

It checks the hash chain of every log, compares each result with its log, and lists hours, gaps, crashes and resumes. It needs no keys and no network. The hashes of all evidence files are in [docs/evidence-sha256.txt](docs/evidence-sha256.txt). That list was made on the computer that ran the crew, so it also has Tirion's transcripts and the checkpoint files, which are not in this repo. The saved nights are in [docs/data/nights](docs/data/nights).

## For judges

**A tour in 2 minutes:**

1. `npm ci`, then `npm run verify`: every log is checked again, with no keys and no network.
2. `npm run console`, then open http://127.0.0.1:4317 and click **For judges**.
3. Open the killed run there and look at its **Hand-offs** tab: killed, then resumed from step 3.
4. Read one [case report](reports/case-003.md): the symptom, the first bad commit, the fix and the second opinion.

The console has this table with live numbers: `npm run console`, then **For judges**.

| Scoring point | Points | Proof |
|---|---|---|
| Tirion + SonarQube | 25 | The gate failed and the code was fixed: [PR #2](https://github.com/Sanchit-Code22/NightShift/pull/2). Tirion fixed SonarQube findings: [commit 886eb30](https://github.com/Sanchit-Code22/NightShift/commit/886eb30). Every Tirion call is in the [logs](runs); the second opinion is in the [case report](reports/case-003.md) |
| Omega | 25 | The [workflow](src/crew/workflow.js) with a checkpoint after every step. A [killed and resumed run](runs/case-003-20261221195956.jsonl): line 10 is the last before the kill, line 11 is `run.resumed` from step 3 |
| Tools working together | 20 | One case through the whole chain: [log](runs/case-003-20261222131646.jsonl), or its Hand-offs tab in the console |
| Would a real team leave this running? | 20 | Hours, gaps, crashes and resumes: `npm run verify`. Unsolved cases and why: "What went wrong" in the morning report. [Limited access](src/crew/tirion.js) for Tirion |
| Video | 10 | [3-minute demo on YouTube](https://youtu.be/Shth_gd_Rrc) |

## Pull the plug

Kill the crew at any moment and start it again. It continues from the last checkpoint and does not repeat finished steps.

We did this to a real run. It was killed while Tirion was writing the fix, started again the next day, and solved the case. The console marks both moments on the timeline:

![The hand-offs of the killed run: crew killed, then resumed from step 3](docs/console-crash.png)

`npm run shift-drill` does it without a person: it picks random kill times, writes them to the log *before* any work starts, and kills the crew at those times.

## SonarQube

SonarQube Cloud checks every pull request. On [PR #2](https://github.com/Sanchit-Code22/NightShift/pull/2), which added the crew, its gate failed. It had found path traversal: case and run IDs from the command line went into file paths unchecked. For a tool that runs alone at night, that is a real risk. We fixed it in the code: IDs are validated, every path must stay inside its folder, and `git`, `npm` and `node` run by absolute path. Then the gate passed. We never marked an issue as safe to get past it.

**The crew's own fixes** can go through SonarQube too. With the gate on, each fix that passes its tests becomes a pull request on our fork of marked, and SonarQube checks exactly that commit. When the check fails, Tirion gets the findings once, and its change must pass the same tests again. A check that doesn't answer counts as "not checked", never as passed. A person decides about every merge. How to turn it on: [docs/DETAILS.md](docs/DETAILS.md#the-sonarqube-gate).

## What went wrong, and the limits

- **No single run reached 6 hours.** Our longest unattended shift ran 5 h 37 min with 3 kills and 3 resumes. It ended early on purpose: the crew does not start a re-check pass it can't finish before the deadline, and with 34 minutes left none fitted. An earlier drill ended after 2 h 50 min because of a bug in counting re-check passes after a restart (fixed by Tirion), and another was stopped by hand after 5 h 02 min. We report these as they are; the logs show every gap.
- **A model outage cost us a run.** In [the first run](runs/case-003-20261221192013.jsonl) Tirion's model plan was unavailable, all three attempts failed within seconds, and the case ended as unsolved. The crew now stops the shift when the model is unavailable.
- **`git bisect` can't always name a commit.** Some old versions of marked don't build any more. In the night of 22 December it confirmed the first bad commit in only 3 of the 47 solved cases. For the others the report says "inconclusive".
- **A second opinion is not proof.** It is another model trying to break the fix. In the night of 22 December it reported inputs that break 15 of the 47 fixes. They are in the case reports, and a person has to judge them. When it can't finish, the report says so and the confidence score drops.
- **A model may know an old bug.** marked is public, so a fix from before a model's training could be in its memory. The locks above can't rule that out.
- **The SonarQube gate is new.** Its tests use a fake GitHub and SonarQube. A result from a real pull request is pending, and the runs in this repo were made without the gate.
- **Code that Tirion wrote runs on this computer.** The crew builds and tests it as the same user. GitHub and SonarQube tokens are taken out of its environment, but it is not in a sandbox.
- **The crew knows one project.** All cases come from marked.
- **Some proof stays local.** Tirion's transcripts and the checkpoint files are not in this repo. The logs that list them are.

## How to run

You need Node.js 22.18 or newer and git. It works on macOS, Linux and Windows. The crew also needs [Tirion](docs/DETAILS.md), signed in. The console and `verify` need nothing else.

```
npm ci
npm run console    # the console, at http://127.0.0.1:4317
npm run verify     # check every claim from the logs
npm run shift      # the night shift, until 06:00
npm test
```

Before the first shift, build the workspaces and lock the answers: see [docs/DETAILS.md](docs/DETAILS.md).

## AI tools used

- **Tirion** is the main tool we built this project with. It is also the Surgeon and the Second opinion inside the crew.
- **Claude Code** did planning and review, and it wrote code: Windows support, `npm run verify`, the SonarQube gate, this README, and in the console the For judges page, the crash markers and the report export.

## The team

- Sanchit Gupta ([@Sanchit-Code22](https://github.com/Sanchit-Code22))
- Aditya Gupta ([@AdityaGupta-source](https://github.com/AdityaGupta-source))

## License

MIT
