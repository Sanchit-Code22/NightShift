# Report: case-010

Run: case-010-20261223130157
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
expected: "<p>x<strong>b <em>c</em> d</strong></p>\n<p>这是<strong>加粗 <em>斜体</em> 文本</strong>。</p>\n<p>x<em>a <strong>b</strong> c</em></p>\n<p>x<strong>a <em>b</em> c*d</strong></p>\n<p>)*.<em>ab</em>*</p>\n<p>x**b <em>c</em></p>\n"
actual:   "<p>x*<em>b <em>c</em> d*</em></p>\n<p>这是*<em>加粗 <em>斜体</em> 文本*</em>。</p>\n<p>x*a <strong>b</strong> c*</p>\n<p>x**a <em>b</em> c*d**</p>\n<p>)*.<em>ab</em>*</p>\n<p>x**b <em>c</em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 59386ad0d4; older ones cannot be built).

## Cause
The repro now passes. The spec tests (2061) and unit tests (288) all pass.

**Cause:** In `emStrong` in `src/Tokenizer.ts`, the CommonMark "multiple of 3" rule (rules 9–10) runs before the closer is matched against any inner openers. In `x**b *c* d**` the inner `*c*` closer was skipped because 2+1 is a multiple of 3. It should have closed the inner `*c`. The outer `**` then failed to match, which gave the wrong `<em>` nesting. `x*a **b** c*` failed the same way.

**Fix:** The rule is now applied only when the closer is not fully absorbed by inner openers. The condition changed to `(match[5] || match[6] || openerCanClose) && delimTotal - lLength < rLength`. A closer that does reach the outer opener, as in `)*.*ab**`, is still checked as before.

I did not run the lint, types or UMD/CJS test scripts.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the build, spec tests and unit tests all pass.

The repro also passed after the last change, with `node .crew/repro.mjs` exiting 0. I haven't run the lint, types or UMD/CJS test scripts.

## Fix
Branch crew/case-010-20261223130157, commit 64ce97e1f969d97f58ce59f0ef2b7674dbb06c96.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 083abce0..91b96077 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1104,7 +1104,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if (match[3] || match[4]) { // found another Left Delim
           delimTotal += rLength;
           continue;
-        } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
+        } else if ((match[5] || match[6] || openerCanClose) && delimTotal - lLength < rLength) { // either Left or Right Delim
           if (runLength % 3 && !((runLength + rLength) % 3)) { // CommonMark Emphasis Rules 9-10
             if (midRun && (match[5] || match[6])) {
               // A delimiter that can also open and cannot close this run

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Target input:** all six paragraphs now give the expected HTML.
- **Wider probe:** I ran 47 inputs, including nested `**` and `*`, `_` and `__` variants, `***a***`, a CJK neighbour, a code span, a link, `~~` and unmatched delimiters. I compared each against a build of `HEAD~1` (before the fix).
- **What changed:** the output differs from `HEAD~1` only for five inputs, the four target cases plus `**\`a\`*b*c**`. `这是*斜体 **粗** 文本*。` also changed. In all of these the new output is correct, and I found no regressions.
- **Tests:** the spec suite passes, and so do all 2061 unit tests.

Some oddities remain, but they're identical before and after the fix, so the fix didn't cause them. For example, `*a**b**` gives `<em>a**b*</em>`, and `**foo *bar** baz*` gives nested `<em>`. Marked already diverges from CommonMark there. I didn't check CommonMark output directly for these.

I only added scripts and a baseline build under `.crew/probe/`, and changed no other files. The `npm run build:esbuild` run rewrote the git-ignored `lib/` bundles, as it always does.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 113 s.
