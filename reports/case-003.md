# Report: case-003

Run: case-003-20261222131646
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
expected: "<p><a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now))\">https://example.com/app?_g=(time:(from:now-15m,to:now))</a></p>\n\n<p>(see <a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now))\">https://example.com/app?_g=(time:(from:now-15m,to:now))</a>)</p>\n\n<p><a href=\"http://example.com/a(b\">http://example.com/a(b</a></p>\n\n<p><a href=\"http://www.example.com/a(b\">www.example.com/a(b</a> c</p>\n\n<p><a href=\"http://example.com/a(b)\">http://example.com/a(b)</a>)</p>\n\n<p><a href=\"http://example.com/a)b(c\">http://example.com/a)b(c</a>)</p>\n"
actual:   "<p><a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now)\">https://example.com/app?_g=(time:(from:now-15m,to:now)</a>)</p>\n<p>(see <a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now)\">https://example.com/app?_g=(time:(from:now-15m,to:now)</a>))</p>\n<p><a href=\"http://example.com/a\">http://example.com/a</a>(b</p>\n<p><a href=\"http://www.example.com/a\">www.example.com/a</a>(b c</p>\n<p><a href=\"http://example.com/a(b)\">http://example.com/a(b)</a>)</p>\n<p><a href=\"http://example.com/a)b(c)\">http://example.com/a)b(c)</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 7b1842b368; older ones cannot be built).

## Cause
The bug is fixed: the repro passes, the 2229 spec tests and 408 unit tests pass, and `tsc` is clean. ESLint shows one warning in `src/Tokens.ts`, which I didn't edit.

**Cause:** the pattern that trims the end of bare URLs (`_backpedal` in `src/rules.ts`) only accepted parentheses as simple, non-nested `(...)` pairs.
- A nested `)` was left outside the link.
- An unmatched `(` cut the link off before it.
- An extra trailing `)` stayed in the link when it followed a matched pair or an earlier stray `)`.

**Fix:**
- **`src/rules.ts`:** the pattern now treats parentheses as ordinary characters and only trims trailing punctuation.
- **`src/Tokenizer.ts`:** `url()` counts the parentheses in the whole match. It removes a trailing `)` only while there are more `)` than `(`, which is the GitHub Flavored Markdown rule.

I also ran the backtracking check (`recheck`) on the changed pattern. It exited successfully but printed no verdict, so I don't count it as proof of safety. I didn't run the full `npm test` or benchmarks, and I added no tests because you asked me not to change test files.

## Fix
Branch crew/case-003-20261222131646, commit 4fa8094f015f82a60c30a71856a5564853d26958.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 4816db3e..84ffd1b7 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1491,10 +1491,24 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         href = 'mailto:' + text;
       } else {
         // do extended autolink path validation
+        // a trailing ) is excluded only while ) outnumber ( in the whole link
+        let unmatched = 0;
+        for (let i = 0; i < cap[0].length; i++) {
+          if (cap[0][i] === '(') {
+            unmatched--;
+          } else if (cap[0][i] === ')') {
+            unmatched++;
+          }
+        }
         let prevCapZero;
         do {
           prevCapZero = cap[0];
-          cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          if (unmatched > 0 && cap[0].endsWith(')')) {
+            cap[0] = cap[0].slice(0, -1);
+            unmatched--;
+          } else {
+            cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          }
         } while (prevCapZero !== cap[0]);
         text = cap[0];
         if (cap[1] === 'www.') {
diff --git a/src/rules.ts b/src/rules.ts
index 857c8bea..348e1b4c 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -684,7 +684,7 @@ const inlineGfm: Record<InlineKeys, RegExp> = {
     .replace('protocol', _caseInsensitiveProtocol)
     .replace('email', edit(_extendedEmail).replace('@', '(@)').getRegex())
     .getRegex(),
-  _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/,
+  _backpedal: /(?:[^?!.,:;*_'"~&]+|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~]+(?!$))+/,
   // Retained for Lexer.rules backwards compatibility; Tokenizer.del uses delLDelim/delRDelim.
   del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/,
   text: gfmText(true),

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix with new inputs, and I'm writing up the results now.

**What I ran**
- **Build and tests:** `build:esbuild` succeeded, the repro passes, spec tests pass (2229/2229) and unit tests pass (408/408).
- **Fuzzing:** 200,000 random inputs, compared with my own reference of the GFM trailing-punctuation and parenthesis rule (plus marked's trailing `'`, `"` and `;`), gave 0 mismatches. The alphabet had no spaces or `<`, and outputs with no link weren't compared.
- **Old vs new:** I compared hand-written edge cases against the pre-fix build.

**Behaviour changes (all follow the expected rule, none counted as bugs)**
- An unmatched `(` now stays in the link. For example, `*http://a.com/(*` links `http://a.com/(` inside `<em>`, and `www.a.com/)(` links the whole string.
- ``http://a.com/a(`code` `` used to give a link to `a` followed by a code span. The whole string is now one link. A URL without the `(` already swallowed backticks this way before the fix.

**Performance note**
- On very long runs of alternating `).` or `.)`, the new code is about 2.3× slower than the old: 3.7 s against 1.5 s for 40,000 repeats (about 80 KB). Both grow quadratically, so this weakness was there before the fix.
- Long runs of `)` alone got much faster (392 ms down to 1 ms).

My scripts are `.crew/probe/fuzz.mjs` and `.crew/probe/scale.mjs`; `fuzz.mjs` also writes a copy of the old build to `.crew/probe/old/`. The build rewrote the git-ignored files in `lib/`, and I changed no source or test files.

VERDICT: HOLDS

No check is needed. The only file added after the spec and unit tests passed is `.crew/probe/scale.mjs`, a timing script that no build or test reads. It ran to completion with exit code 0, and no source or test files changed.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 135 s.
