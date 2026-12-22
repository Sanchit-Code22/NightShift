# Report: case-010

Run: case-010-20261222175816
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
I fixed the bug in `src/Tokenizer.ts`: `node .crew/repro.mjs` now passes, along with all 2061 spec tests, all 288 unit tests, ESLint on the changed file and `tsc`.

**Cause:** in `emStrong`, the CommonMark "rule of 3" (rules 9–10) was applied between the outer opener and every closer after it, including closers that belong to an inner span. In `x**b *c* d**`, the `*` after `c` should close the inner `*`. It was instead tested against the outer `**`, rejected because 2 + 1 = 3, and set aside. The inner opener then never closed, so the outer `**` couldn't match and was left as literal `*` characters.

**Fix:** `emStrong` now keeps count of the delimiters opened inside the current span that are still waiting to close. A closer that can only close, and is entirely used up by those inner openers, is no longer checked against the outer opener. A closer with characters left over is still checked, so `)*.*ab**` still gives `)*.<em>ab</em>*`.

I didn't add a spec test, since you asked me not to change test files.

## Fix
Branch crew/case-010-20261222175816, commit 9654e32bc6261ffbd51f6a967c90f740e601ad32.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 083abce0..814b94ea 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1077,6 +1077,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       // unicode Regex counts emoji as 1 char; spread into array for proper count (used multiple times below)
       const lLength = [...match[0]].length - 1;
       let rDelim, rLength, delimTotal = lLength, midDelimTotal = 0;
+      // Delimiters opened inside this span that are still waiting for a closer
+      let innerDelimTotal = 0;
 
       // Rules 9-10 count the whole run, and also apply when the opener could
       // close as well (`a*b**`, where `*` is both left- and right-flanking).
@@ -1103,8 +1105,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
 
         if (match[3] || match[4]) { // found another Left Delim
           delimTotal += rLength;
+          innerDelimTotal += rLength;
           continue;
-        } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
+        } else if (match[5] || match[6] || (openerCanClose && rLength > innerDelimTotal)) { // either Left or Right Delim
+          // A right-only delimiter used up by inner openers never reaches this
+          // one, so rules 9-10 do not apply to it (`x**b *c* d**`).
           if (runLength % 3 && !((runLength + rLength) % 3)) { // CommonMark Emphasis Rules 9-10
             if (midRun && (match[5] || match[6])) {
               // A delimiter that can also open and cannot close this run
@@ -1118,6 +1123,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         }
 
         delimTotal -= rLength;
+        innerDelimTotal = Math.max(0, innerDelimTotal - rLength);
 
         if (delimTotal > 0) continue; // Haven't found enough closing delimiters
 

```

## Second opinion
Verdict: COULD_NOT_CHECK

The second opinion could not check this fix, because the Tirion call failed. Nobody tried to break the fix with new inputs, so it gets 0 of 15 points for this part.

exit 1: error: non-interactive prompt requested permission; this permission needs an explicit non-interactive choice; --prompt-permission-mode allow-and-record allows this request once and records it, --prompt-permission-mode auto-approve-ask allows each request once without saving rules, and a matching Per

## Tirion permissions
- second-opinion (run 2): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 2. Active time: 168 s.
