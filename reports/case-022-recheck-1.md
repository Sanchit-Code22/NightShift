# Report: case-022

Run: case-022-20261222230531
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
The repro now exits 0, and the spec tests (2021) and unit tests (244) all pass. I didn't run lint or the type checks.

**Cause:** The fault was in `emStrong` in `src/Tokenizer.ts`. When the opener was in the middle of a `*` run, any closer that could also open a span made the scan stop immediately. That broke inputs like `***a*a`, where the last `*` of the run should pair with the later `*`. The whole run then stayed as plain text.

**Fix:** I removed that early `break` and now stop only when CommonMark rules 9–10 reject the closer. In that case the closer opens its own span, so `**a*a*` still gives `**a<em>a</em>`.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` run as one command exited 0, and the repro (`node .crew/repro.mjs`) exited 0 earlier. I didn't run lint or the type checks.

**Cause:** In `emStrong` in `src/Tokenizer.ts`, a delimiter in the middle of a `*` run had an early `break` whenever the next closer could also open a span. That broke `***a*a`, where the last `*` of the run should pair with the later `*`, so the whole run stayed as plain text.

## Fix
Branch crew/case-022-20261222230531, commit 2afdcbbace91b9dad1b666037ba6fcc84ea80857.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..794262ec 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1033,12 +1033,12 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           delimTotal += rLength;
           continue;
         } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
-          if (midRun && (match[5] || match[6])) {
-            // A mid-run opener cannot close against an ambiguous delimiter that
-            // can also open; that delimiter opens its own emphasis span instead.
-            break;
-          }
           if (runLength % 3 && !((runLength + rLength) % 3)) {
+            if (midRun && (match[5] || match[6])) {
+              // A mid-run opener cannot close against an ambiguous delimiter
+              // rejected by rules 9-10; that delimiter opens its own span.
+              break;
+            }
             midDelimTotal += rLength;
             continue; // CommonMark Emphasis Rules 9-10
           }

```

## Second opinion
Verdict: BROKEN

The fix holds for the reported inputs. All six give the expected output, and about 40 variants I tried (single, double and triple emphasis, `_` forms, mixed delimiters, a punctuation-adjacent opener) came out CommonMark-correct.

One input is wrong:

- `****a**a` gives `<p>****a**a</p>`. CommonMark gives `<p>**<strong>a</strong>a</p>`.
- It is the same shape as the reported `****a*a`, but with a 2-delimiter closer instead of a 1-delimiter one.
- I didn't check whether this already failed before the fix, because that would mean changing source files. So it may be an old gap rather than a regression.

I ran everything with `.crew/probe/a.mjs`, and changed no other files.

VERDICT: BROKEN — `****a**a` (expected `<p>**<strong>a</strong>a</p>`, got `<p>****a**a</p>`; possibly an existing gap rather than a regression)

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 92 s.
