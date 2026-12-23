# Report: case-022

Run: case-022-20261223081025
Outcome: **solved** (fixed on attempt 1)
Confidence: **65 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<p>**<em>a</em>a</p>\n\n<p>*<strong>a</strong>a</p>\n\n<p>*<em><em>a</em>a</em></p>\n\n<p>***<em>a</em>a</p>\n\n<p>-**<em>[h]</em>&quot;a</p>\n\n<p>**a<em>a</em></p>\n"
actual:   "<p>***a*a</p>\n<p>***a**a</p>\n<p>***a<em>a</em></p>\n<p>****a*a</p>\n<p>-***[h]*&quot;a</p>\n<p>**a<em>a</em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 00f4a0a5be; older ones cannot be built).

## Cause
Fixed. `.crew/repro.mjs` now prints PASS, the spec suite passes (2021 tests), and the unit suite passes (244 tests). I did not run lint, types or recheck.

**Cause:** In `emStrong` in `src/Tokenizer.ts`, a "mid-run" opener is one that starts partway through a run of `*`, for example the second star of an unmatched `***`. The code never let such an opener close against an ambiguous delimiter, meaning one that can both open and close, like the `*` in `a*a`. That rule exists so `**a*b*c` stays `**a<em>b</em>c`. But it also applied when no later span could use that delimiter. So `***a*a` and `***a**a` found no closer and came out as plain text.

**Fix:** The code now refuses to let a mid-run opener close against an ambiguous delimiter only when both of these hold:
- That closer would fully close the opener.
- Another delimiter character appears later in the text.

Otherwise it closes normally.

Two of the reported inputs rely on the first condition, which keeps the opener scanning past a closer that is too short. That is how `***a*a*` becomes `*<em><em>a</em>a</em>`.

I did not add a spec test, because the task said not to change test files.

## Fix
Branch crew/case-022-20261223081025, commit 1a2b12153522e52b87c6cacce5152bca48d8987d.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..7bc2e000 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1033,9 +1033,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           delimTotal += rLength;
           continue;
         } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
-          if (midRun && (match[5] || match[6])) {
+          if (midRun && (match[5] || match[6]) && delimTotal - rLength <= 0
+            && maskedSrc.indexOf(delimChar, endReg.lastIndex) !== -1) {
             // A mid-run opener cannot close against an ambiguous delimiter that
-            // can also open; that delimiter opens its own emphasis span instead.
+            // can also open; that delimiter opens its own emphasis span instead
+            // (only when a later delimiter can close that span).
             break;
           }
           if (runLength % 3 && !((runLength + rLength) % 3)) {

```

## Second opinion
Verdict: BROKEN

The fix holds for the reported inputs, but I found one input with wrong output.

I rebuilt with `npm run build:esbuild` and ran `.crew/probe/a.mjs` with `silent:true`. All six reported cases now match the expected HTML. These variants also gave the expected output:

- `*a*`, `**a**`, `***a***`, `***a**`, `***a*`, `**a*` and `*a**`.
- `***a*a**`, `*a*a*a*`, `**a*a**`, `*foo**bar*` and `**foo*bar**`.
- `***foo* bar**`, `_a_` and `a***b*c`.

One input looks wrong:

- **Input:** `*a**a**`
- **Marked gives:** `<p><em>a**a*</em></p>`
- **CommonMark expects:** `<p>*a<strong>a</strong></p>`. The rule-of-3 check stops the middle `**` from closing the `*`, so the end `**` pairs with the middle `**`. I worked this out by hand; I didn't run a reference parser.

I didn't check whether this input behaved the same before the fix. I also didn't verify `**a*b**c*` or the underscore variants (`___a__a`, `_*a_*`) against CommonMark.

VERDICT: BROKEN — `*a**a**`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 83 s.
