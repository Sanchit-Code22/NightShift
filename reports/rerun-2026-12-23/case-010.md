# Report: case-010

Run: case-010-20261222213249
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
The bug is fixed in `src/Tokenizer.ts`. `.crew/repro.mjs` now exits 0, and the spec tests (2061) and unit tests (288) all pass. I didn't run lint or the type check.

**Cause:** In `emStrong`, the CommonMark rules 9–10 (the "multiple of 3" rule) were applied to a closer that can only close, such as the `*` in `c* d`. This happens when the opener (`x**b`) is both left- and right-flanking (`openerCanClose`). That closer actually closes the inner `*c` span, but the outer `**`'s run length (2) plus its length (1) made 3, so it was wrongly skipped. The leftover `*` characters then paired up as `<em>` tags.

**Fix:** The opener-can-close branch now applies rules 9–10 only when the closer isn't fully consumed by pending inner openers. The condition is `openerCanClose && delimTotal - rLength < lLength`. My first, broader version of this guard broke `)*.*ab**`, so I narrowed it.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. Earlier, `node .crew/repro.mjs` printed PASS and exited 0. I didn't run lint or the type check.

The change is a one-line fix in `src/Tokenizer.ts`. When the opener could also close, as in `x**b`, the "multiple of 3" rule was applied to the `*` in `c*`, which only closes the inner `*c`. The condition is now `openerCanClose && delimTotal - rLength < lLength`, so the rule applies only when the closer isn't fully consumed by pending inner openers.

## Fix
Branch crew/case-010-20261222213249, commit 98642a22e1944184c78b5182f80008fcf140ab71.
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

I couldn't break the fix. I ran about 35 new inputs through `new Marked({silent:true}).parse` and compared each result with the `commonmark` reference parser. The probe is `.crew/probe/a.mjs`.

The inputs covered:
- nested em/strong variants, such as `***a** b*`, `***a* b**` and `x***b***`
- mixed `_` and `__` delimiters
- an unclosed `**a *b* `
- CJK text and punctuation-adjacent delimiters
- inputs with links, code spans or `~~` around the emphasis

The two differences are not regressions:
- `**a *b* ` with a trailing space gives `<p>**a <em>b</em> </p>`. The only difference from the reference is the trailing space, which the HTML comparison ignores.
- `~~x **b *c* d**~~` produces `<del>`. That is GFM strikethrough, which the reference parser doesn't implement.

The spec suite and unit tests also pass: 2061 passed, 0 failed.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 84 s.
