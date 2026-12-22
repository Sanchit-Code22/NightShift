# Report: case-022

Run: case-022-20261222182722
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
I ran the full chain as one command after the fix. Everything passed up to the final lint step, including the builds, 2021 spec tests, 244 unit tests, and the UMD, CJS and type checks.

The command as a whole still exits with status 1, because of the one style error in `.crew/repro.mjs` that I mentioned earlier. Running lint again with `.crew/` excluded passes cleanly.

I fixed the conversion bug in `src/Tokenizer.ts`. An emphasis opener starting partway through a `*` or `_` run now gives up at a closer that could also open only when CommonMark's "multiple of 3" rule forbids that pair. After the fix, `node .crew/repro.mjs` exits 0.

In the last full chain, both builds, the spec tests (2021), the unit tests (244), and the UMD, CJS and type checks passed.

The chain still exits with status 1 at the final step, `npm run test:lint`. ESLint reports one error, `.crew/repro.mjs` line 27, "Unexpected space before function parentheses". That is a style issue in the provided repro file, not in my change. I left it alone because you asked me not to change test files. Lint passes when `.crew/` is excluded.

## Fix
Branch crew/case-022-20261222182722, commit 4c42946ebe99f7a74955566fe94e373eda20e51e.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..617a3b06 100644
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
+              // Rules 9-10 forbid this pair, so the ambiguous delimiter opens
+              // its own span, which a mid-run opener must not reach across.
+              break;
+            }
             midDelimTotal += rLength;
             continue; // CommonMark Emphasis Rules 9-10
           }

```

## Second opinion
Verdict: COULD_NOT_CHECK

The second opinion could not check this fix, because the Tirion call failed. Nobody tried to break the fix with new inputs, so it gets 0 of 15 points for this part.

exit 1: error: non-interactive prompt requested permission; this permission needs an explicit non-interactive choice; --prompt-permission-mode allow-and-record allows this request once and records it, --prompt-permission-mode auto-approve-ask allows each request once without saving rules, and a matching Per

## Tirion permissions
- second-opinion (run 2): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 2. Active time: 103 s.
