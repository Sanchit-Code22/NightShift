# Report: case-031

Run: case-031-20261222184414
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
The bug is fixed: the repro now passes, the spec tests (1989) and unit tests (243) show no failures, and ESLint and `tsc --noEmit` pass.

**Cause:** when a `*` can't open emphasis, it stays as plain text, and a `_` run right after it should treat that `*` as punctuation. `emStrong` in `src/Tokenizer.ts` checks the previous character with `rules.inline.punctuation`, which deliberately excludes `*` and `_`. So in `*_#a_`, the `_` wasn't recognised as an opener and the whole string stayed literal.

**Fix:** in the same function, a literal `*` or `_` immediately before the delimiter run now counts as punctuation. This applies only outside pedantic mode, so pedantic behaviour is unchanged.

I didn't add a spec test, since you asked me not to change test files.

The full check run you asked for (build, spec tests, unit tests, ESLint on `src/Tokenizer.ts`, `tsc --noEmit`) now exits 0 on its own, with no pipes. My earlier summary of the cause and fix is unchanged.

## Fix
Branch crew/case-031-20261222184414, commit 52999ffbbadcd512ad2a56543a0444a1fdc3ce7a.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 5e3f6944..41939ac5 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -920,7 +920,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     if (runStart < srcStart) {
       prevChar = runPrevChar;
     }
-    const prevPunct = runStart < srcStart ? runPrevPunct : !!this.rules.inline.punctuation.exec(prevChar);
+    // A delimiter left as text right before the run is punctuation too (`*_#a_`),
+    // which `rules.inline.punctuation` does not match.
+    const prevPunct = runStart < srcStart
+      ? runPrevPunct
+      : !!this.rules.inline.punctuation.exec(prevChar) || (!this.options.pedantic && (runPrevChar === '*' || runPrevChar === '_'));
 
     // _ can't be between two alphanumerics. \p{L}\p{N} includes non-english alphabet/numbers as well
     if (match[4] && prevChar.match(this.rules.other.unicodeAlphaNumeric)) return;

```

## Second opinion
Verdict: HOLDS

I could not break the fix: I found no input that rendered correctly before and renders wrongly now.

**Checks run**
- `.crew/repro.mjs` passes on the rebuilt bundle.
- Spec tests pass (1989/1989), unit tests pass (243/243), and ESLint is clean on `src/Tokenizer.ts`.
- I compared the fixed build with the pre-fix source (`HEAD~1`) on generated inputs, using `commonmark` and `markdown-it` as references. The inputs covered `*` and `_` mixed with punctuation, escapes, code, links, HTML, newlines, `~`, autolinks and the `gfm: false` and `breaks` options. No changed output went from matching a reference to matching neither.
- In the first pass, pedantic mode gave identical output before and after.
- I tried 43 hand-written variants of the symptom. Three differed from both references as printed:
    - The table and strikethrough cases are GFM syntax, which these references don't parse in this mode. The emphasis inside looks right.
    - The image case differs only by the self-closing slash.

**Emoji**
`commonmark` alone suggested regressions such as `*_<_😀`. `markdown-it` agrees with the new output, and both references agree on the same shape with `€` (`*_<_€`). I take this to be a `commonmark.js` quirk with emoji, not a fault in the fix.

**Still wrong, but also wrong before**
Some mixed delimiter runs changed from one wrong output to another. The bug report doesn't cover these, so I don't count them against the fix:

| Input | Before | After | `commonmark` |
|---|---|---|---|
| `*_*a_*` | `*_<em>a_</em>` | `*<em>*a</em>*` | `<em><em>*a</em></em>` |
| `*__*__` | `*_<em>*</em>_` | `*<strong>*</strong>` | `<em>__</em>__` |
| `***_*_` | `***_*_` | `***<em>*</em>` | `**<em>_</em>_` |

I changed nothing outside `.crew/probe/`, apart from the git-ignored `lib/` files that the build rewrote. `git status` is clean.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 250 s.
