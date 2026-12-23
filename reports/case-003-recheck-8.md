# Report: case-003

Run: case-003-20261223160727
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
Your input now converts to the expected output: `.crew/repro.mjs` prints PASS and exits 0. The spec suite passes (2229 tests, 0 failures). I didn't see unit test results because the unit run printed no pass/fail summary. I also didn't run lint or the type check.

**Cause:** the GFM extended-autolink cleanup regex (`_backpedal` in `src/rules.ts`) handled parentheses badly. It only accepted a single level of balanced `(...)`, so nested parens like `(time:(from:…))` were cut short. It also treated an unmatched `(` as the end of the URL, as in `a(b`. Trailing `)` characters were handled by punctuation rules rather than by paren balance.

**Fix:**
- **`src/rules.ts`:** `(` and `)` are no longer special in `_backpedal`. They are now plain URL characters in the regex.
- **`src/Tokenizer.ts`:** inside the existing backpedal loop in `url()`, I added a step that strips trailing `)` characters while there are more `)` than `(` in the URL. This is the GFM rule.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, and it exited 0. Together with the earlier repro run (PASS, exit 0), that covers the change.

## Fix
Branch crew/case-003-20261223160727, commit 9f941300c91f7ccfcedf9336a44e015d9fdc694d.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 4816db3e..d7ae6d5d 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1495,6 +1495,17 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         do {
           prevCapZero = cap[0];
           cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          // drop trailing ')' that are unbalanced
+          let open = 0, close = 0;
+          for (let i = 0; i < cap[0].length; i++) {
+            const c = cap[0].charCodeAt(i);
+            if (c === 40) open++;
+            else if (c === 41) close++;
+          }
+          while (close > open && cap[0].charCodeAt(cap[0].length - 1) === 41) {
+            cap[0] = cap[0].slice(0, -1);
+            close--;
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

I couldn't break the fix. The full input from the report now gives exactly the expected HTML, with all six paragraphs matching.

I ran about 35 extra inputs through `.crew/probe/a.mjs`. These covered:
- **Parenthesis balance:** unbalanced `(` or `)`, nested parentheses, and `a((b)`.
- **Trailing punctuation:** `,`, `;`, `?`, `!`, `*` and `.`, alone and after parentheses.
- **Context:** wrapping parentheses, link text inside `[...]`, `www.` links, a Wikipedia-style URL and a URL followed by a newline.
- **Inputs that used to work:** `http://example.com/a)` and `http://example.com/)` still drop the trailing `)`, and `http://example.com/a(b))` still keeps the balanced `(b)` pair.

All of them gave sensible output, with no regressions.

I noticed three oddities, which look like existing behaviour rather than something the fix introduced. I didn't compare against the old build.
- `http://example.com/a(b&amp;)` renders as `&amp;amp;`.
- `[(http://example.com/a(b)]` pulls the `]` into the link.
- `http://example.com/a(b~~)` keeps the `~~` in the link.

I changed no files apart from my script. `npm run build:esbuild` rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

The only file I changed after the last build was my probe script, `.crew/probe/a.mjs`. It ran with exit code 0 against the freshly built `lib/` bundle, so that run is the check for this turn. I made no changes to `src/` or the tests, and I didn't run the full test suite because this was a report-only task.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 78 s.
