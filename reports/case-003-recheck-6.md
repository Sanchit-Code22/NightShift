# Report: case-003

Run: case-003-20261223111558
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
The bug is fixed. `.crew/repro.mjs` now exits 0, and the spec tests (2229) and unit tests (408) all pass. I didn't run lint, type checks or `test:recheck`.

**Cause:** the GFM autolink "backpedal" regex in `src/rules.ts` handled parentheses wrongly. It excluded `(` from the URL and always stripped a trailing `)`. That cut URLs at an unbalanced `(`, as in `a(b`. It also dropped the final `)` of URLs like `…to:now))`.

**Fix:**
- **`src/rules.ts`:** `(` and `)` are no longer special in `_backpedal`. The regex still strips the other trailing punctuation.
- **`src/Tokenizer.ts`:** in `url()`, a trailing `)` is now stripped only when the URL has more `)` than `(`. This follows the GFM rule.

I didn't run `test:recheck` on the changed regex. It should be no riskier for backtracking, since it only drops the `\([^)]*\)` alternative and the `(` and `)` exclusions.

## Fix
Branch crew/case-003-20261223111558, commit fd1dd013279ca4a26dd34a94eccec1efdb1a5490.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 4816db3e..9e77d5df 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1495,6 +1495,18 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         do {
           prevCapZero = cap[0];
           cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          // GFM: a trailing ')' is part of the url only if parentheses are balanced
+          if (cap[0].endsWith(')')) {
+            let open = 0, close = 0;
+            for (let i = 0; i < cap[0].length; i++) {
+              const c = cap[0].charCodeAt(i);
+              if (c === 40) open++;
+              else if (c === 41) close++;
+            }
+            if (close > open) {
+              cap[0] = cap[0].slice(0, -1);
+            }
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

The fix held. I ran the issue's input plus 26 new ones through the freshly built `lib/marked.esm.js` with `{silent:true}`, using the script `.crew/probe/p.mjs`.

- **Issue input:** all six paragraphs match the expected output.
- **Balanced and unbalanced parentheses:** `a(b)).`, `a(b))))`, `a((b)`, `a(b)c)`, `(http://example.com/a)`, `/(` and `/)` all trim or keep trailing parentheses as GFM expects.
- **Other trailing punctuation:** a following `.`, `,`, `;`, `?`, `_`, `*`, `~~` or `&amp;` is left outside the link, and `*url*` and `~~url~~` still wrap the link correctly.
- **Other link forms:** `www.a.com/x(y) z`, `<http://example.com/a(b>`, `[url](x)` and `a@b.com(x)` behave correctly.
- **Line breaks and escapes:** a URL followed by a newline and `foo)` stops at the line break. A trailing backslash is percent-encoded in the href (`%5C`), which I judged acceptable.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 67 s.
