# Report: case-022

Run: case-022-20261223151018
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
**Cause:** In `emStrong` (`src/Tokenizer.ts`), a mid-run opener is one left over after an earlier star in the same run was emitted as text. It always gave up (`break`) when its closer could also open, such as the `*` in `a*a`. That rule exists so `**a*b*c` gives `**a<em>b</em>c`. It also fired when nothing later could take over, so inputs like `***a*a` and `***a**a` stayed plain text.

**Fix:** The `break` now applies only when two things hold. The ambiguous closer would fully close the opener, and another delimiter of the same character appears later in the source. Otherwise matching continues.

**Checks:**
- `node .crew/repro.mjs` prints PASS and exits 0.
- All 2021 spec tests and 244 unit tests pass.
- I did not run lint, type checks or `test:recheck`.

## Fix
Branch crew/case-022-20261223151018, commit 86fa3623592b2f006ab2c38ae7a7b96aaff302f4.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..29adb18f 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1033,7 +1033,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           delimTotal += rLength;
           continue;
         } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
-          if (midRun && (match[5] || match[6])) {
+          if (midRun && (match[5] || match[6])
+            && delimTotal - rLength <= 0
+            && maskedSrc.indexOf(delimChar, match.index + match[0].length) !== -1) {
             // A mid-run opener cannot close against an ambiguous delimiter that
             // can also open; that delimiter opens its own emphasis span instead.
             break;

```

## Second opinion
Verdict: HOLDS

The fix held. I couldn't break it with new inputs.

- **Reported input:** all six paragraphs now match the expected output.
- **New inputs:** I ran 32 variants and compared each to the `commonmark` reference parser, which is in `node_modules`. They covered `***` and `****` runs, closers of different lengths, `_` mixed with `*`, runs next to links and code spans, and cases that used to work such as `***a***` and `**a *b***`. All 32 matched, with no differences.
- **Existing tests:** `npm run test:specs` and `npm run test:unit` both exited 0. The unit run reported 2021 pass and 0 fail. I only read the tail of the spec output.
- **Files:** the only file I added is `.crew/probe/a.mjs`.
- **Build:** `npm run build:esbuild` rewrote the git-ignored `lib/` bundles.
- **Git:** `git status` was clean before the build. The fix is already committed as `86fa3623 crew attempt 1`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 76 s.
