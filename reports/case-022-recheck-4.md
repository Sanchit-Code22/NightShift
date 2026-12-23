# Report: case-022

Run: case-022-20261223092310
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
The repro now passes (`node .crew/repro.mjs` exits 0). The spec and unit suites also pass: the unit run showed 2021 passing and 0 failing. The spec run exited 0, and I only looked at its last lines. I didn't run lint or the type check.

**Cause:** `emStrong` in `src/Tokenizer.ts` has a "mid-run opener" guard. It applies when a `*` run fails to match as a whole and the lexer retries from the next star. The guard stopped a mid-run opener from closing against any ambiguous delimiter, which is one that can both open and close, such as the `*` in `a*a`. That blocked the legitimate retry in `***a*a`, where the third star should pair with the `*` after the first `a`. The first two stars should stay literal. The same thing happened in `***a**a` and `a***b*c`.

**Fix:** the guard now breaks only when CommonMark's rule of 3 would also reject the pair, meaning `runLength % 3` is nonzero and `(runLength + rLength) % 3` is zero. The change is one line, at line 1036.

The case the guard was written for, `**a*b*c`, still gives `**a<em>b</em>c`. `**a*a` stays literal, which is what CommonMark gives.

## Fix
Branch crew/case-022-20261223092310, commit 7d576a08eabd2db0072ac91f145750f07cd0930d.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..181dbef3 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1033,7 +1033,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           delimTotal += rLength;
           continue;
         } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
-          if (midRun && (match[5] || match[6])) {
+          if (midRun && (match[5] || match[6]) && runLength % 3 && !((runLength + rLength) % 3)) {
             // A mid-run opener cannot close against an ambiguous delimiter that
             // can also open; that delimiter opens its own emphasis span instead.
             break;

```

## Second opinion
Verdict: HOLDS

The fix holds. I couldn't find an input that worked before and breaks now.

- **Reported input:** all six paragraphs give the expected output. That covers `***a*a`, `***a**a`, `***a*a*`, `****a*a`, `-***[h]*"a` and `**a*a*`.
- **Similar inputs:** results matched CommonMark in my spot checks. These included `***a**`, `***a***`, `***a*a**`, `*a**`, `**a*`, `a***b*c` and `***[h](u)*a`. The `_` variants (`_**a_a`, `___a_a`) and `****a**a` also matched CommonMark, so the fix didn't change them.
- **Regression check:** I built the pre-fix `src` (HEAD~1) separately and compared it with the fixed build and the `commonmark` package. I ran about 200k random strings made of `*`, `**`, `***`, `_`, `a`, `b`, spaces, `"`, `[h]` and `` `c` ``.
  - 1375 inputs changed output.
  - 1362 of those now match CommonMark.
  - 0 went from matching CommonMark to not matching.
  - 13 changed but still differ from CommonMark. The old output was wrong for each of them too. Examples are `**[h]*b**a`, `***"*b**a` and `**_*a**aa`.
- **Other differences from CommonMark:** these are unrelated to the fix, and I didn't confirm each against the old build. Examples are `*a**ba**`, `*b**b**`, `_**_***` and `***a*a*b*`.

I only added scripts under `.crew/probe/`. I also rebuilt `lib/` with `npm run build:esbuild`, as the task instructed.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 106 s.
