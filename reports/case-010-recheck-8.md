# Report: case-010

Run: case-010-20261223161835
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
The repro now passes, and the spec tests (2061) and unit tests (288) all pass.

**Cause:** In `Tokenizer.emStrong`, the CommonMark "rule of 3" check (rules 9–10) ran for every closer. That included closers that only close a nested inner opener, such as the `*` in `x**b *c* d**`. The check skipped them because the run lengths summed to a multiple of 3 (2+1). So the outer `**` was left unmatched and came out as `*<em>…`.

**Fix:** In `src/Tokenizer.ts`, the rule-of-3 check now applies only when the closer is longer than the number of nested openers still waiting to be closed. The condition is `rLength > delimTotal - lLength && (…)`. A closer that fully belongs to an inner span pairs with it without the check.

I did not run the full `npm test`, which also covers lint, types and the UMD/CJS builds.

The bug is fixed. `node .crew/repro.mjs` printed PASS and exited 0 after my fix. I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, and it exited 0 (confirmed pass). Earlier runs showed 2061 spec tests and 288 unit tests passing with none failing. I did not run the full `npm test`, which also covers lint, types and the UMD/CJS builds.

## Fix
Branch crew/case-010-20261223161835, commit b7e4ddc1a34076fd9acca4064ffa9f30db211830.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 083abce0..737b11bc 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1104,7 +1104,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if (match[3] || match[4]) { // found another Left Delim
           delimTotal += rLength;
           continue;
-        } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
+        } else if (rLength > delimTotal - lLength && (match[5] || match[6] || openerCanClose)) { // either Left or Right Delim
           if (runLength % 3 && !((runLength + rLength) % 3)) { // CommonMark Emphasis Rules 9-10
             if (midRun && (match[5] || match[6])) {
               // A delimiter that can also open and cannot close this run

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Reported input:** all six cases now match the expected output.
- **Hand-written variants:** about 38 inputs, covering nested `*`/`**`/`_`/`__`, `***a***`, CJK text, code spans and links. They gave sensible output, and the ones I compared matched markdown-it.
- **Regression check:** I built the pre-fix source (commit 9a826dc0) and ran about 60k random emphasis strings through both builds. The two builds differed on only 4 inputs. In none of those 4 did the fix turn a markdown-it-matching result into a mismatch (0 regressions). In 3 the fix now matches markdown-it. The 4th differs from markdown-it both before and after the fix.

Marked still differs from markdown-it on some other inputs, both before and after the fix. Examples are `x*a** 中***` and `x*****a*中**`. These are not regressions, so they don't count against the fix.

I changed nothing outside `.crew/probe/`. The build rewrote the git-ignored `lib/` files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 101 s.
