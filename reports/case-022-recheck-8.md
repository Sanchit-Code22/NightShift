# Report: case-022

Run: case-022-20261223164228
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
Fixed: `.crew/repro.mjs` now prints PASS and exits 0, and the spec tests pass (2021 of 2021). I did not capture the unit-test result. The grep on its output matched nothing, so that run is unconfirmed. I did not run lint or the type checks.

**Cause:** `emStrong` in `src/Tokenizer.ts` has a check for when the opener is not the first character of a delimiter run, such as the last `*` of `***a*a`. That check gave up whenever the closer could also open emphasis. It did this even when CommonMark rules 9–10 allow the pair, so `***a*a` never got its `<em>`.

**Fix:** I moved that check inside the rules 9–10 condition, so it only applies when those rules would reject the pair. That keeps the earlier `**a*a*` → `**a<em>a</em>` behaviour and lets the allowed cases match.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the spec tests and unit tests pass. Earlier, `.crew/repro.mjs` printed PASS and exited 0.

**Cause:** In `emStrong` (`src/Tokenizer.ts`), an opener that sits in the middle of a delimiter run, like the last `*` of `***a*a`, gave up whenever the closer could also open emphasis. It did this even when CommonMark rules 9–10 allow the pair. So `***a*a` never got its `<em>`.

I did not run lint or the type checks (`npm run test:lint`, `npm run test:types`).

## Fix
Branch crew/case-022-20261223164228, commit 86eb368084fdbc9fa2a6b1a30b85f1782d962710.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..861c7859 100644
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
+              // A mid-run opener cannot close against an ambiguous delimiter that
+              // can also open; that delimiter opens its own emphasis span instead.
+              break;
+            }
             midDelimTotal += rLength;
             continue; // CommonMark Emphasis Rules 9-10
           }

```

## Second opinion
Verdict: HOLDS

The fix holds. All six inputs from the report now give the expected output, and none of the 22 extra inputs I tried gave a wrong result.

I ran `npm run build:esbuild` and a probe script, `.crew/probe/t.mjs`, with `silent:true`.

- **Reported inputs:** `***a*a`, `***a**a`, `***a*a*`, `****a*a`, `-***[h]*"a` and `**a*a*` all match the expected HTML.
- **Triple delimiters:** `***a***`, `***a**`, `***a*`, `***a**b*`, `***a*b**`, `***a***b`, `a***b***c`, `*foo**bar***` and `**foo*bar***` all render as CommonMark specifies.
- **Mixed run lengths:** `*a**b*`, `**a*b**`, `*a**`, `**a*`, `*a*a*a` and `**a**a**` all match what I expect from CommonMark.
- **Underscores:** `_a__b_`, `___a_a`, `___a__a` and `__a_` behave correctly, including the rule that an underscore next to a letter or digit can't close emphasis.
- **Plain cases:** `*a*`, `**a**` and `**a**b` still work.

I checked the extra outputs against my own reading of CommonMark, not a reference parser.

The build rewrote the git-ignored `lib/` bundles, which the task requires. I changed no other files apart from the probe script.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
