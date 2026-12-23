# Report: case-003

Run: case-003-20261223095939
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
Fixed. The repro now passes, and the spec tests (2229 passed, 0 failed) and unit tests also pass. I didn't read the unit test summary line separately.

**Cause:** The GFM URL "backpedal" regex in `src/rules.ts` treated `(` as trailing punctuation and only kept `(...)` pairs that closed on the same level. That broke URLs with nested parentheses, such as `(time:(from:now-15m,to:now))`. It also cut URLs like `a(b` at the unmatched `(`.

**Fix:**
- In `src/rules.ts`, the regex no longer excludes `(` and no longer has the `\([^)]*\)` alternative. It still strips a trailing `)`.
- In `src/Tokenizer.ts`, `url()` now puts trailing `)` characters back while the kept text has more `(` than `)`. This is the GFM balanced-parenthesis rule.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own, with no pipe. The earlier `node .crew/repro.mjs` run also printed "PASS: output is as expected".

## Fix
Branch crew/case-003-20261223095939, commit a21a3f6d37adc98954ce2adc0cdb4a7b1f9a1721.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 4816db3e..fe14d9e3 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1494,7 +1494,20 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         let prevCapZero;
         do {
           prevCapZero = cap[0];
-          cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          const full = cap[0];
+          let trimmed = this.rules.inline._backpedal.exec(full)?.[0] ?? '';
+          // restore trailing ')' that balance an unclosed '('
+          let open = 0;
+          for (let i = 0; i < trimmed.length; i++) {
+            const c = trimmed.charCodeAt(i);
+            if (c === 40) open++;
+            else if (c === 41) open--;
+          }
+          while (open > 0 && full.charCodeAt(trimmed.length) === 41) {
+            trimmed += ')';
+            open--;
+          }
+          cap[0] = trimmed;
         } while (prevCapZero !== cap[0]);
         text = cap[0];
         if (cap[1] === 'www.') {
diff --git a/src/rules.ts b/src/rules.ts
index 857c8bea..e05ec60c 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -684,7 +684,7 @@ const inlineGfm: Record<InlineKeys, RegExp> = {
     .replace('protocol', _caseInsensitiveProtocol)
     .replace('email', edit(_extendedEmail).replace('@', '(@)').getRegex())
     .getRegex(),
-  _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/,
+  _backpedal: /(?:[^?!.,:;*_'"~)&]+|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/,
   // Retained for Lexer.rules backwards compatibility; Tokenizer.del uses delLDelim/delRDelim.
   del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/,
   text: gfmText(true),

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected output, and none of my other inputs produced a wrong result.

- **Reported input:** all six paragraphs match the expected HTML.
- **Extra inputs:** I ran about 30 more cases, and each came out as I'd expect under GFM's extended-autolink rules:
  - Unbalanced `)` is trimmed. This covers `x)`, `x))` and `x)))`, a leading `(` with a trailing `)`, and `(…).`.
  - Balanced and nested parens are kept: `x(y).`, `(a(b)))`, `a(b)(c))` and `a_(b)`.
  - An unclosed `(` stays in the link: `x(`, `x((`, `?q=(a)&b=(c` and `www.a.com/(x`.
  - Trailing punctuation is still excluded: `_`, `*`, `;`, `:` and `&amp;`.
  - Emphasis wrappers (`*…*`, `**…**`), `<…>` autolinks and email autolinks are unchanged.
- **Regression checks:** `npm run test:specs` and `npm run test:unit` both exited 0. The unit run reported 2229 tests, all passing; I didn't read the spec output, only the exit code. The sandbox logged one Launch Services refusal during the run, which didn't affect the results.

My only file is `.crew/probe/p.mjs`. The build also rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 75 s.
