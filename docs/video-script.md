# Demo video script: Bug Autopsy Crew (3:00 max)

Record at 1440x900 or 1920x1080 with Cmd+Shift+5 (or QuickTime). Dark theme. Close other tabs and notifications (Focus mode on).
Talk calmly; it's fine to record each scene separately and join them (iMovie or CapCut).
Numbers in [brackets] are filled in from the morning report.

---

## 0:00–0:15 Hook
**Show:** the Morning report page, the shift sky full of green and red dots.
**Say:** "While I slept, a team of AI agents worked a night shift on 48 real bugs from marked, a popular Markdown library. By 6 AM it had closed [31] of them, and every fix comes with proof."

## 0:15–0:40 The problem and the rule
**Show:** the Crew page (8 members, honest labels).
**Say:** "AI coding agents often say 'fixed' without proof. Our crew has one rule: no proof, no fix. Omega coordinates the team. Two members are AI agents running on Tirion: the Surgeon writes the fix, and the Second opinion tries to break it. Everything else is checked by deterministic tools."

## 0:40–1:15 One case, end to end
**Show:** open one solved case, the Hand-offs tab, then Overview, then Fix.
**Say:** "Here's case [0xx]. The Reproducer wrote a failing test from the symptom only. Time-of-death used git bisect to find the commit that caused it. The Surgeon, Tirion, fixed it. The Verifier ran the repro and all of marked's existing tests, and rejects any change to test files. The Second opinion couldn't break it. Confidence: [80] out of 100, and every point comes from a fixed formula, not a model's opinion."

## 1:15–1:40 Cold cases: we can't cheat
**Show:** Terminal: `npm run unseal` then `npm run grade`, and the grade output.
**Say:** "These are cold cases: real fixes, hidden from the crew. The answers were encrypted all night with a passphrase only I know. This morning I unsealed them: [24] of the crew's fixes pass the real developers' hidden tests."

## 1:40–2:05 Pull the plug
**Show:** the run with the "Resumed after crash" marker (case-003-20261221195956), Hand-offs and Log tab.
**Say:** "Would a team leave this running? We killed the crew with kill -9 in the middle of a fix. Omega had checkpointed every step, so it resumed exactly where it stopped, without repeating finished work, and the hash-chained log still verifies."

## 2:05–2:30 SonarQube in the loop
**Show:** GitHub PR #2: SonarQube failed (12 issues, path traversal), then passed (0 issues, all A).
**Say:** "All of this code was built with Tirion, and SonarQube checks every change. It caught real security bugs in our AI-written code, like path traversal. Tirion fixed them until the quality gate passed. Nothing merges until SonarQube says yes."

## 2:30–2:50 Honest results
**Show:** Morning report table, filter "Unsolved", then one unsolved case.
**Say:** "It doesn't hide failures. [9] cases are unsolved, and the report says exactly why. A morning report you can trust."

## 2:50–3:00 Close
**Show:** the Live page with the crew roster, then the GitHub repo.
**Say:** "Bug Autopsy Crew. Built with Tirion, run on Omega, checked by SonarQube. Thanks for watching."

---
Checklist before recording: unseal + grade done; console restarted; numbers filled in; GitHub PR pages open in tabs; SonarQube project page open.
