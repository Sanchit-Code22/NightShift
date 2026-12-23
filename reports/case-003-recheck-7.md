# Report: case-003

Run: case-003-20261223143514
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
The repro now passes. All 2229 spec tests pass too. I didn't read the unit-test result, because the final grep printed nothing. I also didn't run lint, types or recheck.

**Cause:** The GFM URL cleanup regex, `_backpedal` in `src/rules.ts`, only recognised one level of balanced parentheses. It also treated a bare `(` as a character that ends the URL. That cut `a(b` down to `a`. It also dropped the final `)` of nested URLs like `(time:(from:…))`.

**Fix:**
- **`src/rules.ts`:** `_backpedal` no longer special-cases parentheses.
- **`src/Tokenizer.ts`:** the `url` loop now strips trailing `)` characters only while closing parentheses outnumber opening ones. This matches the GFM extended-autolink rule.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 as a single command, so the spec and unit suites both pass. The repro (`node .crew/repro.mjs`) passed earlier on the same code. I didn't run lint, types or recheck.

## Fix
Branch crew/case-003-20261223143514, commit 6bb37449bd954ed05b7348ef9ded7739e13bd1d4.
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

I couldn't break the fix. I built it with `npm run build:esbuild` and ran 32 inputs through `new Marked({silent:true}).parse()`.

- **Reported input:** all six paragraphs now match the expected output.
- **Extra inputs checked** (all gave sensible output):
  - Balanced and unbalanced parentheses, for example `a_(b)`, `a(b)c)`, `a((b)` and `a(`.
  - Trailing punctuation after a link, for example `a(b).`, `a(b);`, `a(b)?` and `a(b)*`.
  - Wikipedia-style `Foo_(bar)` URLs, bare and wrapped in parentheses.
  - `[x](http://example.com/a(b))`, `<http://example.com/a(b>`, `**…**` around a link, and `a@b.com)`.
  - Runs of closing parentheses, for example `/)))` and `a(b))))`.
- **Existing tests:** `npm run test:specs` and `npm run test:unit` both pass (2229 unit tests, 0 failures).

My only file changes were the probe script `.crew/probe/p.mjs` and the rebuilt `lib/` bundles, which git ignores.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 73 s.
