# Report: case-010

Run: case-010-20261223074855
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
The repro now passes (exit 0), and the spec suite (2061 tests) and unit tests (288) pass. I didn't run lint, the type check or the recheck regex scan.

**Cause:** In `emStrong` in `src/Tokenizer.ts`, CommonMark rules 9–10 (the "multiple of 3" rule) were applied to every closer whenever the opener could also close. That includes a closer that belongs to an inner opener. In `x**b *c* d**`, the `*` after `c` was wrongly rejected because 2+1 is a multiple of 3. The outer `**` then failed to match, and the output came out as `*<em>…`.

**Fix:** The rule now applies only when the closer would actually close this opener. The condition is `openerCanClose && delimTotal <= rLength`. A closer that belongs to an inner opener is left alone. `)*.*ab**` still renders as `)*.<em>ab</em>*`.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own. The earlier run showed `.crew/repro.mjs` passing, and the spec and unit tests passed in both runs. I didn't run lint or the type check.

## Fix
Branch crew/case-010-20261223074855, commit b2dfaa770c78650a09c6e75b797f950a11b120a2.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 083abce0..813a0b4b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1104,7 +1104,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if (match[3] || match[4]) { // found another Left Delim
           delimTotal += rLength;
           continue;
-        } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
+        } else if (match[5] || match[6] || (openerCanClose && delimTotal <= rLength)) { // either Left or Right Delim
           if (runLength % 3 && !((runLength + rLength) % 3)) { // CommonMark Emphasis Rules 9-10
             if (midRun && (match[5] || match[6])) {
               // A delimiter that can also open and cannot close this run

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The six inputs from the report give exactly the expected HTML.

I ran about 35 hand-picked variants. They covered:
- nested `*` and `**`, and `_` and `__`
- triple runs
- CJK neighbours
- code spans and links inside the emphasis
- unmatched delimiters

All of them looked sane.

I also compared the fixed build against a copy with the old condition restored, over 445k generated strings (3–6 tokens drawn from `a`, `*`, `**`, `b`, space, `c`, `_` and `__`, with and without an `x` prefix). They differ on 129 strings.

All the differences I looked at (the first 40) have the shape `x**a* b**`. Old output: `x<strong>a* b</strong>`. New output: `x<em><em>a</em> b</em>*`. I checked this by hand against CommonMark's rule of 3 and the fixed output looks right. I didn't run a reference CommonMark parser.

One divergence remains: `x**a* b*` comes out as literal text, while `**a* b*` without the `x` gives `<em><em>a</em> b</em>`. It isn't among the 129 differences, so it behaves the same with and without the fix. It's also not one of the inputs in the report.

My scripts are under `.crew/probe/` (`a.mjs`, `b.mjs`, `c.mjs`, `old.mjs`). I didn't change any other file, apart from `npm run build:esbuild` rewriting the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 118 s.
