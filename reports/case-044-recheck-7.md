# Report: case-044

Run: case-044-20261223154358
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
expected: "<p>xwww.example.com</p>\n\n<p>a.www.example.com</p>\n\n<p>&lt;www.example.com&gt;</p>\n\n<p>visit <a href=\"http://www.example.com\">www.example.com</a></p>\n\n<p><em><a href=\"http://www.example.com\">www.example.com</a></em></p>\n\n<p>(<a href=\"http://www.example.com\">www.example.com</a>)</p>\n\n<p><em><a href=\"http://www.example.com\">www.example.com</a></em></p>\n"
actual:   "<p>x<a href=\"http://www.example.com\">www.example.com</a></p>\n<p>a.<a href=\"http://www.example.com\">www.example.com</a></p>\n<p>&lt;<a href=\"http://www.example.com%3E\">www.example.com&gt;</a></p>\n<p>visit <a href=\"http://www.example.com\">www.example.com</a></p>\n<p><em><a href=\"http://www.example.com\">www.example.com</a></em></p>\n<p>(<a href=\"http://www.example.com\">www.example.com</a>)</p>\n<p><em><a href=\"http://www.example.com\">www.example.com</a></em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is ee6b45fa00; older ones cannot be built).

## Cause
The bug is fixed. `.crew/repro.mjs` now prints "PASS: output is as expected" and exits 0. The spec suite passes with 1957 tests, 0 failures. The unit-test run printed no pass/fail summary, so I can't confirm it passed. I didn't run the lint, type or full `npm test` checks.

**Cause:** The GFM inline text rule stops at any `www.`, even in the middle of a word. The url tokenizer then autolinked it with no check on the preceding character. That is how `xwww.example.com`, `a.www.example.com` and `<www.example.com>` got linked.

**Fix:** `Lexer.ts` now passes `prevChar` to `Tokenizer.url`. `url` rejects a `www.` autolink when a previous character exists and isn't whitespace, `*`, `_`, `~` or `(`. These are the characters GFM allows before an extended `www.` autolink.

The build, spec suite and unit tests now pass together. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, and it exited 0. That covers the unit run that printed no summary earlier. I didn't re-run `.crew/repro.mjs` in this last command, but it passed after the same fix. I still haven't run the lint, type or full `npm test` checks.

## Fix
Branch crew/case-044-20261223154358, commit b2bbb8f722d92760275b5c9fa6b67af8767e3516.
Changed files: src/Lexer.ts, src/Tokenizer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index eda38679..11c175b6 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -494,7 +494,7 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
 
       // url (gfm)
-      if (!this.state.inLink && (token = this.tokenizer.url(src))) {
+      if (!this.state.inLink && (token = this.tokenizer.url(src, prevChar))) {
         src = src.substring(token.raw.length);
         tokens.push(token);
         continue;
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7ebc1926..a1b93956 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1087,9 +1087,13 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     }
   }
 
-  url(src: string): Tokens.Link | undefined {
+  url(src: string, prevChar = ''): Tokens.Link | undefined {
     let cap;
     if (cap = this.rules.inline.url.exec(src)) {
+      // extended www autolinks must follow start, whitespace, or one of * _ ~ (
+      if (cap[1] === 'www.' && prevChar && !/[\s*_~(]/.test(prevChar)) {
+        return;
+      }
       let text, href;
       if (cap[2] === '@') {
         text = cap[0];

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. After building with `npm run build:esbuild`, I ran about 55 inputs through `new Marked({silent:true})`, and none gave a wrong result.

- **Target input:** all seven paragraphs match the expected output. `xwww.example.com` and `a.www.example.com` stay plain, `<www.example.com>` gives `&lt;www.example.com&gt;`, and the other four are linked.
- **Still linked:** `www.` at the start of the text, after a space, a tab or a newline, or after `(`, `*`, `_` or `~`. It also links inside `**…**`, `~~…~~` and `<b>…</b>`, and straight after a closing `*a*`, `**a**` or `[a](url)`.
- **Other link types:** `https://…` and `http://…` URLs and `a@b.com` emails still link.
- **No link, as expected:** `1www`, `-www`, `a_www`, `a/www`, `a:www`, `a-www`, `äwww`, `wwww.`, `www..a.com`, a bare `www` or `www.`, and `www.` inside backticks. `!www`, `"www`, `\www` and `WWW.` are also left unlinked.
- **One oddity:** `xhttp://a.com` still links the URL after the `x`. It isn't in the bug report, and it may have behaved this way before the fix.
- **Not covered:** `www.a.com>` gives `href="http://www.a.com%3E"`. This is the same trailing `>` problem as in the report's "Actual output", but only the `<www.example.com>` form was in scope, and I didn't check whether it behaved this way before the fix.

My scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. I changed nothing else, though the build rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
