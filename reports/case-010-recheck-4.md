# Report: case-010

Run: case-010-20261223090355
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
expected: "<p>x<strong>b <em>c</em> d</strong></p>\n<p>这是<strong>加粗 <em>斜体</em> 文本</strong>。</p>\n<p>x<em>a <strong>b</strong> c</em></p>\n<p>x<strong>a <em>b</em> c*d</strong></p>\n<p>)*.<em>ab</em>*</p>\n<p>x**b <em>c</em></p>\n"
actual:   "<p>x*<em>b <em>c</em> d*</em></p>\n<p>这是*<em>加粗 <em>斜体</em> 文本*</em>。</p>\n<p>x*a <strong>b</strong> c*</p>\n<p>x**a <em>b</em> c*d**</p>\n<p>)*.<em>ab</em>*</p>\n<p>x**b <em>c</em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 59386ad0d4; older ones cannot be built).

## Cause
I fixed the bug in `src/Tokenizer.ts`. `node .crew/repro.mjs` now exits 0, and the spec tests (2061) and unit tests (288) all pass. I didn't run lint, type checks or `npm run test:recheck`.

**Cause:** In `emStrong`, the opener `**` in `x**b *c* d**` is flanked by alphanumerics on both sides, so the code treated it as able to close as well as open. That made CommonMark's "multiple of 3" rule (rules 9–10) apply to the single `*` that closes the inner `*c*`. The rule counted that closer against the outer opener (2 + 1 = 3) and skipped it. The outer `**` then never found enough closers, so the tokenizer fell back to treating the first `*` as literal text. That produced the `x*<em>…` output.

**Fix:** The rule now applies to a both-ways delimiter only when the closer can't pair with an inner opener that is still open. The condition is `openerCanClose && delimTotal - lLength < rLength`. The `)*.*ab**` case still gives the expected output.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one chain, and it exited 0. That means the build, spec tests, unit tests and repro all passed.

## Fix
Branch crew/case-010-20261223090355, commit f00098ff84e8edad2758fc26339f9ac8c5fc25a4.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 083abce0..2975d72a 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1104,7 +1104,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if (match[3] || match[4]) { // found another Left Delim
           delimTotal += rLength;
           continue;
-        } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
+        } else if (match[5] || match[6] || (openerCanClose && delimTotal - lLength < rLength)) { // either Left or Right Delim
           if (runLength % 3 && !((runLength + rLength) % 3)) { // CommonMark Emphasis Rules 9-10
             if (midRun && (match[5] || match[6])) {
               // A delimiter that can also open and cannot close this run

```

## Second opinion
Verdict: BROKEN

The fix handles all six cases from the report. I could not break it on mainstream inputs, but one edge case gives a wrong result.

I ran about 40 variants. Probes are in `.crew/probe/a.mjs` and `b.mjs`. These all came out correct:
- nested `**`/`*` with a letter or CJK character directly before the opener
- `***a***` and `***a** b*`
- `__`/`_` intraword cases
- code spans inside strong
- unmatched `**` and `*`
- multiple strong/em runs on one line

The failing input is `x**a* b*`:
- **Actual:** `<p>x**a* b*</p>`
- **CommonMark:** `<p>x<em><em>a</em> b</em></p>`
- **Inconsistency:** the same text without the `x` prefix, `**a* b*`, gives `<p><em><em>a</em> b</em></p>`.

The cause looks like a `**` opener preceded by a word character that has no `**` closer, which now stays literal even though `*` closers could still match it.

I did not check what the code did before the fix, so I can't say whether this case regressed.

VERDICT: BROKEN — `x**a* b*` gives `<p>x**a* b*</p>` instead of `<p>x<em><em>a</em> b</em></p>`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 79 s.
