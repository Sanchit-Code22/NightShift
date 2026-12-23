# Report: case-022

Run: case-022-20261223103709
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
The repro now passes, along with the spec tests (2021) and unit tests (244). I haven't run the lint, types or recheck scripts.

**Cause:** In `emStrong` in `src/Tokenizer.ts`, an opener that sits in the middle of a star run, such as `**a*a` after the first `*` of `***a*a` has been taken as text, gave up whenever the next closer could also open (`*` in `a*a`). That check ran without applying the CommonMark rule 9/10 sum check, so it rejected valid pairs like `*a*` inside `***a*a`.

**Fix:** The "give up" now happens only inside the rule 9/10 branch, where a mid-run opener skips an ambiguous delimiter whose length would break the multiple-of-3 rule. That keeps `**a*b*c` and `**a*a*` correct. A closer that passes the sum check is matched normally, which fixes `***a*a`, `***a**a`, `***a*a*`, `****a*a` and `-***[h]*"a`.

The standalone `npm run build:esbuild && npm run test:specs && npm run test:unit` run exited 0 and was recorded as a confirmed pass. `node .crew/repro.mjs` passed earlier in the same build, and I didn't re-run it separately. I haven't run lint, `test:types` or `test:recheck`.

The fix is in `src/Tokenizer.ts`. In `emStrong`, a mid-run opener now gives up on an ambiguous closer only inside the CommonMark rule 9/10 branch (the multiple-of-3 length check). Before, it gave up on every ambiguous closer.

## Fix
Branch crew/case-022-20261223103709, commit 0ece97b0432a93d695cba9a127e58a157f07f199.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..214f83fb 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -972,9 +972,6 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     if (!match[1] && !match[2] && !match[3] && !match[4]) return;
 
     const delimChar = match[0][0];
-    // A mid-run opener (for example the second star of an unmatched `**`) must
-    // only pair with a delimiter that can only close, otherwise it steals the
-    // opener of a later span (`**a*b*c` must be `**a<em>b</em>c`).
     const midRun = prevChar === delimChar;
 
     // The start of this delimiter run may already be behind src, either taken
@@ -1033,12 +1030,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           delimTotal += rLength;
           continue;
         } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
-          if (midRun && (match[5] || match[6])) {
-            // A mid-run opener cannot close against an ambiguous delimiter that
-            // can also open; that delimiter opens its own emphasis span instead.
-            break;
-          }
           if (runLength % 3 && !((runLength + rLength) % 3)) {
+            // A mid-run opener must not skip an ambiguous delimiter that can
+            // also open; it starts its own span (`**a*b*c`).
+            if (midRun && (match[5] || match[6])) break;
             midDelimTotal += rLength;
             continue; // CommonMark Emphasis Rules 9-10
           }

```

## Second opinion
Verdict: HOLDS

The fix holds. All five reported inputs now give the expected output, and `**a*a*` still gives `**a<em>a</em>`.

I built with `npm run build:esbuild` and ran 30 inputs through `new Marked({silent:true}).parse` in `.crew/probe/p.mjs`. I compared the results with CommonMark from memory, since I didn't run a reference parser.

- **Inputs that used to work:** `*a*`, `**a**`, `***a***`, `***a**`, `***a*`, `*a**b*`, `**a*b**` and `_a_b_` give correct output. So do `*a *<b>b</b>* c*`-style nests like `*a **b** c*` and `**a *b* c**`, and `a*b*c` and `***` (which gives `<hr>`).
- **Mixed and unbalanced runs:**
  - `***a*a**` gives `<strong><em>a</em>a</strong>`.
  - `****a***` gives `*<em><strong>a</strong></em>`.
  - `***foo** bar*` and `***foo* bar**` nest correctly.
  - `**a**b**` gives `<strong>a</strong>b**`, and `*a**` gives `<em>a</em>*`.
  - `**a*` gives `*<em>a</em>`.
- **Underscores:** `___a_a` and `___a__a` stay literal, which is correct because `_` can't close emphasis before an alphanumeric.

The build rewrote the git-ignored files in `lib/`. I changed no tracked files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 73 s.
