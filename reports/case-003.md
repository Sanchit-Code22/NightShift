# Report: case-003

Run: case-003-20261221192236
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
The repro now passes and the spec suite passes (2229 of 2229). The unit-test grep printed nothing, so the unit tests are unverified. I didn't run lint, the types check or `npm test`.

**Cause:** the GFM extended-autolink "backpedal" regex in `src/rules.ts` handled parentheses badly. It only allowed a `(...)` group with no nested parentheses inside, and it cut off an unmatched `(`. It also always stripped a trailing `)`, even when the parentheses were balanced. That is why `(time:(from:…,to:now))` lost its last `)` and `a(b` was cut to `a`.

**Fix:**
- **`src/rules.ts`:** `_backpedal` no longer treats `(` or `)` specially. It only trims trailing punctuation.
- **`src/Tokenizer.ts`:** in `url()`, after backpedaling, a trailing `)` is dropped only while the URL has more `)` than `(`.

**Not covered:** the trailing-`)` rule counts raw characters, so an unusual URL such as `a)b(c` with no trailing `)` is kept whole.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0, and the earlier repro run printed "PASS: output is as expected". I didn't run lint, the types check or `npm test`.

**Cause:** the `_backpedal` regex in `src/rules.ts`, which trims trailing characters from GFM extended autolinks, handled parentheses badly. It only allowed a `(...)` group with no nested parentheses, and it cut off an unmatched `(`. It also always stripped a trailing `)`, even when the parentheses were balanced.

**Fix:**
- **`src/rules.ts`:** `_backpedal` no longer treats `(` or `)` specially. It only trims trailing punctuation.
- **`src/Tokenizer.ts`:** in `url()`, after backpedaling, a trailing `)` is dropped only while the URL has more `)` than `(`.

## Fix
Branch crew/case-003-20261221192236, commit 997fbec2fabe95de44b8cd60a3931f248c58964c.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 4816db3e..9910f62c 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1495,6 +1495,17 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         do {
           prevCapZero = cap[0];
           cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          // trailing ')' is only part of the url if parentheses are balanced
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

I couldn't break the fix. After `npm run build:esbuild`, the reported input gives exactly the expected HTML for all six cases. I changed no files.

I also ran about 24 new inputs, and all of them gave sensible output:
- **Balanced and unbalanced parentheses:** `a(b)c)`, `a((b)`, `a(b)).`, `a(`, `a()`, `a())`, `x(y)z(w))` and `x)))` all trim only the unmatched trailing `)`.
- **Trailing punctuation:** `;`, `!`, `?` and `&amp;` after `)` are excluded from the link.
- **Other contexts:**
  - `www.` links work, including `www.a.com/x(y)z)`.
  - Links wrapped in `(...)` or `*...*` work.
  - Query strings with `(b)&c=(d))` work.
  - A mailto autolink before `(c)` works.
  - A `[a](url(y))` inline link followed by a bare link works.
- **Underscores:** `a_(b)_` and `Foo_(bar)` come out correct.

`npm run test:specs` and `npm run test:unit` both exited 0, and the unit run reported 2229 passed and 0 failed. I saw only the last 8 lines of the specs output.

The build rewrote the git-ignored `lib/` bundles, which is expected.

VERDICT: HOLDS

## Limits
Tirion runs: 2. Active time: 65 s.
