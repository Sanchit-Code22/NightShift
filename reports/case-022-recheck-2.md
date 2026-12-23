# Report: case-022

Run: case-022-20261223065533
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
The repro now passes (exit 0). The spec suite (2021 tests) and unit suite (244 tests) also pass. I did not run lint or the type check.

**Cause:** In `emStrong` in `src/Tokenizer.ts`, a "mid-run" opener is a `*` that follows another `*` of the same run. It aborted its closer search whenever it met an ambiguous closer, meaning a `*` that could both open and close, like the one in `a*a`. That check was meant for `**a*b*c`, but it ran before the CommonMark rule 9/10 check and fired on every ambiguous closer. So in `***a*a` the third `*` could never close against `*a`, and the whole run stayed literal text.

**Fix:** I moved the `break` into the rule 9/10 branch, where that closer would have been skipped (`midDelimTotal`). A mid-run opener now only aborts when it would otherwise skip an ambiguous closer. Otherwise it closes normally. `**a*a*` still gives `**a<em>a</em>`.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the build, spec suite and unit suite all pass.

The repro (`node .crew/repro.mjs`) printed PASS and exited 0 on the same build in the earlier run. I did not run lint or the type check.

## Fix
Branch crew/case-022-20261223065533, commit 464ac10e0d836fad18181fee394bf4683676339e.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..a934cce0 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1033,12 +1033,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           delimTotal += rLength;
           continue;
         } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
-          if (midRun && (match[5] || match[6])) {
-            // A mid-run opener cannot close against an ambiguous delimiter that
-            // can also open; that delimiter opens its own emphasis span instead.
-            break;
-          }
           if (runLength % 3 && !((runLength + rLength) % 3)) {
+            // A mid-run opener cannot skip an ambiguous delimiter that can also
+            // open; that delimiter opens its own emphasis span instead.
+            if (midRun && (match[5] || match[6])) break;
             midDelimTotal += rLength;
             continue; // CommonMark Emphasis Rules 9-10
           }

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input but fails on a related one: a run of five or more `*` before the text. The reported input now gives exactly the expected output.

I also checked about 35 variants, and they match CommonMark. They covered 2–4 star runs, nested and unbalanced closers, intraword stars, `_` forms and `***` as a horizontal rule.

Wrong outputs found:
- `*****a*a` gives `<p>*****a*a</p>`. CommonMark gives `<p>****<em>a</em>a</p>`.
- `xx*****a*b` gives it all as literal text. CommonMark gives `xx****<em>a</em>b`.
- `x*****a*` gives `<p>x*****a*</p>`. CommonMark gives `x****<em>a</em>`.
- `xxx*****a*` gives `<p>xxx*****a*</p>`. CommonMark gives `xxx****<em>a</em>`.

Some five-star inputs do work: `*****a*` gives `****<em>a</em>`, and `x******a*` (six stars) gives `x*****<em>a</em>`. So the break only shows up with five stars in some combinations. I couldn't tell whether it was already there before the fix. `git stash` found no local changes, so the fix may already be committed and I had no baseline build to compare.

I changed no files besides the scripts `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. Running `npm run build:esbuild` rewrote the ignored `lib/` bundles.

VERDICT: BROKEN — `*****a*a`, `xx*****a*b`, `x*****a*`, `xxx*****a*`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 86 s.
