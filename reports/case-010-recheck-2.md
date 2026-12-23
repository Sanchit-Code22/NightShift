# Report: case-010

Run: case-010-20261223063102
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
The repro now exits 0, and the spec tests (2061) and unit tests (288) all pass.

**Cause:** In `emStrong` in `src/Tokenizer.ts`, CommonMark's "multiple of 3" rule (rules 9–10) was applied to every closer whenever the opener could also close. That includes openers like `x**b` or `这是**加`. Closers that actually pair with a nested inner opener, such as the `*` in `*c*` or the `**` in `**b**`, were wrongly skipped. This broke `x**b *c* d**` and the other cases in the repro.

**Fix:** The `openerCanClose` branch of the rule now applies only when the closer would use up the outer opener (`delimTotal - rLength <= 0`). It is skipped when the closer pairs with a nested inner opener. `)*.*ab**` still gives the expected output.

I ran `npm run build:esbuild`, then `node .crew/repro.mjs`, `npm run test:specs` and `npm run test:unit`. I did not run lint, types or recheck.

The bug is fixed, and the clean check you asked for passed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` unpiped, and it exited 0. I did not run lint, types or recheck.

**Fix:** For openers that can also close, the rule now applies only when the closer would use up the outer opener (`delimTotal - rLength <= 0`).

## Fix
Branch crew/case-010-20261223063102, commit 2d58898b59bfbd701e6607f5a9a65ac23b238787.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 083abce0..cf1170b3 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1104,7 +1104,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if (match[3] || match[4]) { // found another Left Delim
           delimTotal += rLength;
           continue;
-        } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
+        } else if (match[5] || match[6] || (openerCanClose && delimTotal - rLength <= 0)) { // either Left or Right Delim
           if (runLength % 3 && !((runLength + rLength) % 3)) { // CommonMark Emphasis Rules 9-10
             if (midRun && (match[5] || match[6])) {
               // A delimiter that can also open and cannot close this run

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran 30 new inputs through `new Marked({silent:true}).parse`, and the script is `.crew/probe/a.mjs`. All six inputs from the report now produce the expected HTML.

The new inputs covered:
- **Nesting:** mixed `**` and `*` nested several levels deep, `***a***`, and `x**a*b*c**`.
- **Other delimiters:** `__` and `_` variants, and CJK text next to `**`.
- **Inline content:** code spans and links inside strong.
- **Unbalanced openers and closers:** for example `**a *b**`, `*a **b*` and `**a *b* c*`.
- **Several emphasis runs in one paragraph.**

Everything came out as CommonMark would give it. For the unbalanced cases I worked out the CommonMark delimiter-matching result by hand and did not run a reference parser. For example, `**a *b**` gives `*<em>a <em>b</em></em>`, and `a*b**c*` gives `a<em>b**c</em>`.

I didn't see the fix's diff. `git status --short` printed nothing, so there was no uncommitted change to diff.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 85 s.
