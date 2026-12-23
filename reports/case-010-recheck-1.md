# Report: case-010

Run: case-010-20261222224810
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
The fix is in and `.crew/repro.mjs` now exits 0. The spec suite (2061 tests) and the unit suite (288 tests) also pass. I didn't run lint, the type check or `test:recheck`.

**Cause:** in `Tokenizer.emStrong`, a left delimiter that can also close (like the `**` in `x**b`) had the CommonMark rule 9–10 "multiple of 3" check applied to every closer. That included closers that belonged to an inner span such as `*c*`. The check treated the `*` after `c` as if it paired with the outer `**`, because 2 + 1 is a multiple of 3. It skipped that closer, so the outer `**` failed to match and the output came out as `x*<em>b …`.

**Fix:** in `src/Tokenizer.ts`, the rule now applies to such an opener only when the closer actually reaches it. The condition changed from `openerCanClose` to `openerCanClose && delimTotal - rLength < lLength`.

I first tried `delimTotal <= lLength`. It broke `)*.*ab**`, so I switched to the condition above.

The standalone run of `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0. That confirms the build, the spec suite and the unit suite pass. `.crew/repro.mjs` passed in the earlier run. Lint, the type check and `test:recheck` still haven't been run.

## Fix
Branch crew/case-010-20261222224810, commit 19bf68d7f8fe826c749d1ee54a9dae0ac0a051e4.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 083abce0..86fcacaa 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1104,7 +1104,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if (match[3] || match[4]) { // found another Left Delim
           delimTotal += rLength;
           continue;
-        } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
+        } else if (match[5] || match[6] || (openerCanClose && delimTotal - rLength < lLength)) { // either Left or Right Delim
           if (runLength % 3 && !((runLength + rLength) % 3)) { // CommonMark Emphasis Rules 9-10
             if (midRun && (match[5] || match[6])) {
               // A delimiter that can also open and cannot close this run

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran about 44 inputs through a fresh `build:esbuild` build. All six inputs from the task give the expected output.

I compared against the previous commit's `src/` (9a826dc0), built the same way. Only five outputs differ between the two builds, and all five are improvements:
- The four reported cases.
- `a**b *c* d**e`, which now gives `<strong>b <em>c</em> d</strong>`.

Every other input, including the ones below, gives identical output before and after the fix.
- Nested and triple emphasis: `***a***`, `***a** b*`, `**a *b* c**`, `*a **b** c*`, `__a _b_ c__`, `_a __b__ c_`.
- Intraword and unmatched delimiters: `foo**bar**baz`, `a ** b *c* d**`, `x*a **b** c`.
- Emphasis inside `~~del~~`, a link, or after a code span.
- Cases with CJK text next to delimiters.

I found some outputs that differ from CommonMark, but they are the same before and after the fix, so the fix didn't cause them:
- `**a *b** c*` gives nested `<em>`.
- `x**a *b c**` gives `*<em>a <em>b c</em></em>`.
- `**中文 *斜体*文本**` stays literal.

I only changed files under `.crew/probe/`. To compare builds I temporarily checked out the old `src/` and then restored it, and `git status` is clean. The build also rewrote the git-ignored `lib/` bundles, as the build does every time.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 76 s.
