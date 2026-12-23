# Report: case-044

Run: case-044-20261223084343
Outcome: **solved** (fixed on attempt 1)
Confidence: **65 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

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
Repro passes, and the spec tests pass (1957 of 1957). I did not see the unit-test output. The `grep` for `# pass|fail` matched nothing, and it filtered out any failure lines.

**Cause:** the GFM `url` tokenizer matched `www.` anywhere in the text. The `text` rule stops before every `www.`, so `xwww.example.com`, `a.www.example.com` and `<www.example.com>` were wrongly linked.

**Fix:** `Tokenizer.url` now takes the previous character as a second argument, `prevChar`. `Lexer.#tokenizeInlines` already tracked that character, so it now passes it in. A `www.` autolink is only recognised at the start of the run or after whitespace, `*`, `_`, `~` or `(`. The change is in `src/Tokenizer.ts` and `src/Lexer.ts`.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. The repro also printed "PASS: output is as expected" in the earlier run.

## Fix
Branch crew/case-044-20261223084343, commit e9e5e16c73b7ae3a4ae7b4820f27de1051a2fdbf.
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
index 7ebc1926..71fe5fd7 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1087,10 +1087,13 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     }
   }
 
-  url(src: string): Tokens.Link | undefined {
+  url(src: string, prevChar = ''): Tokens.Link | undefined {
     let cap;
     if (cap = this.rules.inline.url.exec(src)) {
       let text, href;
+      if (cap[1] === 'www.' && prevChar && !/[\s*_~(]/.test(prevChar)) {
+        return;
+      }
       if (cap[2] === '@') {
         text = cap[0];
         href = 'mailto:' + text;

```

## Second opinion
Verdict: BROKEN

The fix does not produce the expected output for the reported input.

I ran the exact input with `{"silent":true}` after `npm run build:esbuild`. Six of the seven paragraphs match. The failing one is `<www.example.com>`:

- **Expected:** `<p>&amp;lt;www.example.com&gt;</p>`
- **Got:** `<p>&lt;www.example.com&gt;</p>`

These are different as HTML. Expected shows the literal text `&lt;www.example.com>`, with `&lt;` double-escaped. The fix renders the text `<www.example.com>`. The link wrapping is gone, but the `<` is escaped once instead of twice. The broken output had the same double-escaped `&amp;lt;`, so the expected output keeps that quirk. The fix removed it.

Probe script is `.crew/probe/a.mjs`.

Other inputs I tried, which look fine:
- `x@www.a.com` still becomes a mailto link.
- `x_www.a.com`, `1www.a.com`, `wwww.a.com` and `éwww.a.com` are left as plain text.
- `(www.a.com)`, `**www.a.com**`, `~~www.a.com~~` and lists and blockquotes containing `www.a.com` are linked correctly.
- With `gfm:false`, none of the `www.` inputs are linkified.

One oddity I didn't check against the original: `xhttp://www.a.com` still gives `x<a href="http://www.a.com">http://www.a.com</a>`. The task's expected output doesn't cover `http://` links.

VERDICT: BROKEN — the reported input still gives `<p>&lt;www.example.com&gt;</p>` instead of the expected `<p>&amp;lt;www.example.com&gt;</p>`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 57 s.
