# Report: case-044

Run: case-044-20261223095308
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
The bug is fixed. `.crew/repro.mjs` now prints PASS and exits 0, and the existing spec tests (1957 pass, 0 fail) still pass. The unit tests printed no pass/fail summary, so I can't confirm they pass.

**Cause:** the GFM `www.` autolink was applied anywhere `www.` appeared. That made `xwww.example.com`, `a.www.example.com` and `<www.example.com>` turn into links.

**Fix:** `Tokenizer.url()` now takes the previous character, and `Lexer.ts` passes it in. A `www.` link is only accepted at the start of the text or after whitespace, `*`, `_`, `~` or `(`, as the GFM spec requires. The changes are in `src/Tokenizer.ts` and `src/Lexer.ts`.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the build, spec tests and unit tests all passed. `.crew/repro.mjs` also printed PASS earlier, after the same change.

## Fix
Branch crew/case-044-20261223095308, commit 15aa11b042bc79edc2dcda9868f23ee0978c6390.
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
index 7ebc1926..a06a36ee 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1087,9 +1087,13 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     }
   }
 
-  url(src: string): Tokens.Link | undefined {
+  url(src: string, prevChar = ''): Tokens.Link | undefined {
     let cap;
     if (cap = this.rules.inline.url.exec(src)) {
+      // www. autolinks must follow start, whitespace, or one of * _ ~ (
+      if (cap[1] === 'www.' && prevChar && !/[\s*_~(]/.test(prevChar)) {
+        return;
+      }
       let text, href;
       if (cap[2] === '@') {
         text = cap[0];

```

## Second opinion
Verdict: HOLDS

The fix holds. The exact reported input now matches the expected output. Compared as HTML, the output has the same tags, text and attribute values. The two differences are whitespace between tags, which the comparison rule ignores, and `&lt;` where your expected text shows `&amp;lt;`. That `&amp;lt;` looks like a double-escaping error in the expected text.

I probed 29 inputs in `.crew/probe/a.mjs` and none gave a wrong output. Cases that should still link did:
- start of line;
- after a space, `(`, `*`, `_`, `~` or `**`;
- inside a blockquote, a list item or a `<b>` tag;
- on a new line;
- after a `[text](url)` link;
- with trailing punctuation, as in `www.a.com/path?x=1.`.

Cases that should not link stayed as plain text:
- an alphanumeric, `.`, `-` or `_` before `www` (`1www`, `a_www`, `-www`, `éwww`);
- `&www`;
- `wwww.a.com`;
- `<www.a.com>`, `<<www.a.com>` and `a<www.a.com>`.

Three oddities remain, and I don't count them as breakage:
- `"www.a.com"` in quotes isn't linked. The GFM spec only allows a link after start of line, whitespace, `*`, `_`, `~` or `(`, so plain text is correct.
- `` `a`www.a.com `` links.
- `www.a.com,www.b.com` links as one URL.

I couldn't tell whether the last two were already like this, because the working tree is clean and there is no earlier build to compare against.

I changed no files apart from the probe script.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
