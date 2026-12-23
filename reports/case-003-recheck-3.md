# Report: case-003

Run: case-003-20261223073629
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
Fixed. `.crew/repro.mjs` now prints PASS and exits 0.

**Cause:** the GFM autolink "backpedal" regex in `src/rules.ts` only accepted `(` when a matching `)` followed, so it cut the link at an unmatched `(`. It also always stripped a trailing `)`, even when that `)` closed a `(` inside the URL.

**Fix:**
- **`src/rules.ts`:** `_backpedal` now treats `(` and `)` as ordinary characters.
- **`src/Tokenizer.ts`:** in `url()`, a trailing `)` is stripped only while the URL has more `)` than `(`. This is the GFM rule for balanced parentheses.

Besides the repro, the spec suite and the unit tests (408 pass, 0 fail) pass. I did not run lint, `test:types` or the full `npm test`.

## Fix
Branch crew/case-003-20261223073629, commit 0a8fd59c67bc22fa9f70f6435cbae5408b676992.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 4816db3e..0df5e438 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1495,6 +1495,17 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         do {
           prevCapZero = cap[0];
           cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          // strip trailing unbalanced closing parentheses
+          while (cap[0].endsWith(')')) {
+            let open = 0, close = 0;
+            for (let i = 0; i < cap[0].length; i++) {
+              const c = cap[0].charCodeAt(i);
+              if (c === 40) open++;
+              else if (c === 41) close++;
+            }
+            if (close <= open) break;
+            cap[0] = cap[0].slice(0, -1);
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

I couldn't break the fix. After `npm run build:esbuild`, the reported input gives the expected HTML for all six cases.

I ran about 27 new inputs with `.crew/probe/p.mjs`. Every one came out sensible and consistent with GFM's rule for trailing parentheses:

- **Trailing `)`:** extra `)` is stripped only when the parentheses are unbalanced. `http://a.com/x)`, `http://a.com/x))`, `(http://a.com/x)` and `(http://a.com/x(y))` all end the link correctly.
- **Unmatched `(`:** it stays in the link in `http://a.com/(`, `http://a.com/((` and `http://a.com/(()`.
- **Mixed trailing punctuation:** it still works. `http://a.com/x(y)).`, `http://a.com/a(b)*`, `http://a.com/a(b)_`, `http://a.com/a_b_` and `http://a.com/a?b=c&d;` all trim correctly.
- **Other link forms:** `www.a.com/(a)`, a bracketed link followed by a bare URL with `(`, the `foo@bar.com` mailto case, `<...(b>` autolinks and `**url(b**` all behave normally.

I didn't compare the build against a baseline, so I can't say whether any case changed from before the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 56 s.
