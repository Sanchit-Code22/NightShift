# Report: case-003

Run: case-003-20261223085011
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
Repro passes and the existing tests pass (2229 pass, 0 fail in the final run). I didn't run the lint or type-check scripts.

**Cause:** the GFM extended-autolink trimming regex, `_backpedal` in `src/rules.ts`, treated `(` as a stop character. It only accepted `(...)` groups that contained no `)`. That broke nested parentheses like `(time:(from:…))`, which lost their final `)`. It also cut the URL at an unmatched `(`, as in `a(b`. Its trailing-punctuation rule stripped every trailing `)`, even ones that balance an earlier `(`.

**Fix:**
- In `src/rules.ts`, `_backpedal` no longer special-cases parentheses. `(` and `)` are now ordinary characters in the middle of a URL, and they are no longer stripped as trailing punctuation.
- In `src/Tokenizer.ts`, `url()` drops a trailing `)` only when the URL has more `)` than `(`. This runs inside the existing backpedal loop, so punctuation after the parenthesis, such as `).`, is still trimmed.

For `http://example.com/a)b(c)`, the expected output drops the final `)`. The URL has two `)` and one `(`, so the count rule trims it.

The bug is fixed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one chain, and it exited 0. That covers the build, the spec tests, the unit tests and `.crew/repro.mjs`. I didn't run the lint or type-check scripts.

## Fix
Branch crew/case-003-20261223085011, commit 89f1677d3815c2a8386fb2bf0ad7fefa051829e5.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 4816db3e..de9bd1c6 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1495,6 +1495,18 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         do {
           prevCapZero = cap[0];
           cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          // drop trailing unbalanced parentheses
+          if (cap[0].endsWith(')')) {
+            let balance = 0;
+            for (let i = 0; i < cap[0].length; i++) {
+              const c = cap[0].charCodeAt(i);
+              if (c === 40) balance++;
+              else if (c === 41) balance--;
+            }
+            if (balance < 0) {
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

The fix holds. I ran the full original input, and every paragraph matched the expected output. I also ran 26 new inputs through `new Marked({silent:true}).parse(...)` after `npm run build:esbuild`. The script is `.crew/probe/a.mjs`. I didn't change any other file.

The new inputs behaved as follows:
- **Unbalanced parens at the end:** `a(b)).`, `a(b))))`, `a(b)c)`, `x(y))` and `(http://…/a)` each trim only the extra closing parens. `www.a.com/x(y))` is the same.
- **Wrappers and trailing punctuation:** `*…a(b)*`, `_…a(b_`, `a(b?`, `a(b;`, `a(b)*`, `a(b)_` and `a(b).` all keep the parens balanced in the link and leave the punctuation outside it.
- **Unbalanced opening paren:** `a(b`, `a((b)`, `a(b)(c`, `/(` and `a)b(c))` all link as GFM expects.
- **Nesting:** `x.com/(a(b)c)d)` keeps `(a(b)c)d` in the link and leaves the last `)` outside.
- **Other link forms:** `[x](…a(b))`, `<…a(b>`, an email followed by `(x)`, and a URL broken across a newline all behave normally.
- **Unchanged bare-URL cases:** `…/a)` and `…/)` still drop the stray `)` as before.

One oddity: `http://example.com/a(&amp;)` renders the href as `a(&amp;amp;)`. It involves an entity, not paren balancing, and I didn't compare it against the pre-fix build. It looks pre-existing and unrelated.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 65 s.
