# Report: case-022

Run: case-022-20261222215103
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
expected: "<p>**<em>a</em>a</p>\n\n<p>*<strong>a</strong>a</p>\n\n<p>*<em><em>a</em>a</em></p>\n\n<p>***<em>a</em>a</p>\n\n<p>-**<em>[h]</em>&quot;a</p>\n\n<p>**a<em>a</em></p>\n"
actual:   "<p>***a*a</p>\n<p>***a**a</p>\n<p>***a<em>a</em></p>\n<p>****a*a</p>\n<p>-***[h]*&quot;a</p>\n<p>**a<em>a</em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 00f4a0a5be; older ones cannot be built).

## Cause
I fixed it in `src/Tokenizer.ts` (`emStrong`). The repro now exits 0, and all 2021 spec tests and 244 unit tests pass. I didn't run lint, the type check or the other `npm test` steps.

**Cause:** When a delimiter run like `***a*a` failed to match as a whole, the tokenizer retried from its later stars. That retry is the "mid-run opener" case. In that case it stopped at any closer that could also open, even when CommonMark's rules 9–10 allow the closer to match. So in `***a*a` the closing `*` in `a*a` ended the search, and the `<em>` was never produced.

**Fix:** The early stop now applies only when rules 9–10 would reject that closer. Only then does the later delimiter get to open its own span. This keeps `**a*a*` as `**a<em>a</em>`. Closers that are allowed now match, so `***a*a` becomes `**<em>a</em>a`.

The build, spec tests and unit tests now pass as one command with exit 0. The repro passed in the earlier run, and I haven't changed anything since.

The fix is in `emStrong` in `src/Tokenizer.ts`. A retry from a later star in an unmatched run (a "mid-run" opener) used to stop at any closer that could also open. It now stops only when CommonMark rules 9–10 would reject that closer. That makes `***a*a` render as `**<em>a</em>a` and keeps `**a*a*` as `**a<em>a</em>`.

I didn't run lint or `npm run test:types`.

## Fix
Branch crew/case-022-20261222215103, commit 9c3551b481c8bcd5655528968983542ad57b14e3.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..35357a25 100644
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
+            // A mid-run opener cannot close against an ambiguous delimiter that
+            // rules 9-10 reject; that delimiter opens its own emphasis span instead.
+            if (midRun && (match[5] || match[6])) break;
             midDelimTotal += rLength;
             continue; // CommonMark Emphasis Rules 9-10
           }

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The build succeeded, and all six inputs from the report now give the expected output. I ran them with `{"silent":true}` through `new Marked(...).parse`.

I also tried 16 related inputs. Each matches what CommonMark would give, going by my reading of the rules rather than a reference parser:
- `***a***` gives `<em><strong>a</strong></em>`.
- `***a**` gives `*<strong>a</strong>`.
- `*a**a` stays as plain text.
- `**a**a*` gives `<strong>a</strong>a*`.
- `***foo** bar*` gives `<em><strong>foo</strong> bar</em>`.
- `*foo **bar***` gives `<em>foo <strong>bar</strong></em>`.
- `**foo*bar*` gives `**foo<em>bar</em>`.
- `a***b*c` gives `a**<em>b</em>c`.
- `***a*a**` gives `<strong><em>a</em>a</strong>`.
- `*a*a*a` gives `<em>a</em>a*a`.
- `**a**` gives `<strong>a</strong>`.
- `***a***b` gives `<em><strong>a</strong></em>b`.
- `__a_a_` gives `_<em>a_a</em>`.
- `***a**b*c` gives `<em><strong>a</strong>b</em>c`.
- `_a__a` and `___a_a` stay as plain text.

I did not run the repo's test suite, only my probe script, `.crew/probe/t.mjs`. I changed nothing else, except that `npm run build:esbuild` regenerated the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 71 s.
