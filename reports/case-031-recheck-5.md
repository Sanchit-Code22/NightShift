# Report: case-031

Run: case-031-20261223104835
Outcome: **solved** (fixed on attempt 1)
Confidence: **80 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 15 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<p>*<em>#a</em></p>\n<p>**<em>(a)</em></p>\n<p>see *<em>[link]</em></p>\n<p>*<strong>#</strong></p>\n<p>_<em>#</em></p>\n"
actual:   "<p>*_#a_</p>\n<p>**_(a)_</p>\n<p>see *_[link]_</p>\n<p>*_<em>#</em>_</p>\n<p>_<em>#</em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 12e52af8d2; older ones cannot be built).

## Cause
Fixed. `.crew/repro.mjs` now exits 0 and prints "PASS: output is as expected". The spec suite (1989 tests) and the unit suite (243 tests) pass with no failures. I didn't run lint or type checks.

**Cause:** In `emStrong` (`src/Tokenizer.ts`), the check for whether the previous character is punctuation used `rules.inline.punctuation`. That regex deliberately excludes `*` and `_`. So in `*_#a_`, the `_` opener is followed by punctuation (`#`) and preceded by `*`, but `*` wasn't counted as punctuation. The opener was then wrongly rejected as not left-flanking. Only the mid-run path already treated `*` and `_` as punctuation.

**Fix:** `prevPunct` now also treats `*` and `_` as punctuation, matching the existing `runPrevPunct` logic. It's a one-line change at `src/Tokenizer.ts` line 923.

## Fix
Branch crew/case-031-20261223104835, commit fd0dcf4fcd7dd85261a6cbe6c86f42042f374eee.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 5e3f6944..32670052 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -920,7 +920,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     if (runStart < srcStart) {
       prevChar = runPrevChar;
     }
-    const prevPunct = runStart < srcStart ? runPrevPunct : !!this.rules.inline.punctuation.exec(prevChar);
+    const prevPunct = runStart < srcStart ? runPrevPunct : (prevChar === '*' || prevChar === '_' || !!this.rules.inline.punctuation.exec(prevChar));
 
     // _ can't be between two alphanumerics. \p{L}\p{N} includes non-english alphabet/numbers as well
     if (match[4] && prevChar.match(this.rules.other.unicodeAlphaNumeric)) return;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Reported input:** all five lines now give the expected output. For example, `*_#a_` gives `<p>*<em>#a</em></p>` and `*__#__` gives `<p>*<strong>#</strong></p>`.
- **New inputs:** I ran 29 variants, including nested emphasis, `_*…*_`, `*_a_*`, `**_a_**`, `__*#*__`, code spans, links, inline HTML and whitespace after the delimiter. All the outputs match what CommonMark would give. Cases that should stay literal still do: `*_ #a_`, `*_a_b` and `*#a_`.
- **Test suites:** `npm run test:specs` and `npm run test:unit` both passed (1989 tests, 0 failures).
- **Baseline:** I couldn't compare against the pre-fix build. `git stash` found nothing to stash, so the "before" run was the same code as the "after" run.

My probe script is `.crew/probe/a.mjs`. I only rebuilt `lib/` with `npm run build:esbuild` (git-ignored) and changed no other files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 56 s.
