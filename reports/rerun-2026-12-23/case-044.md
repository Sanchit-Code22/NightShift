# Report: case-044

Run: case-044-20261222222034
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
Fixed. The repro passes, and the spec tests and unit tests pass (1957 tests, no failures).

**Cause:** The GFM `www.` autolink was matched wherever `www.` appeared. That included the middle of a word, such as `xwww.example.com` and `a.www.example.com`, and straight after `<`.

**Fix:** `Tokenizer.url` now takes the previous character from the lexer, which passes in `prevChar` (`src/Lexer.ts`). A `www.` autolink only matches at the start of the text or after whitespace, `*`, `_`, `~` or `(`, as the GFM spec requires. Protocol URLs and emails are unaffected.

The edits are in `src/Tokenizer.ts` and `src/Lexer.ts`.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0. The build, spec tests, unit tests and `.crew/repro.mjs` all passed. The output was long enough to be cut off, so I'm relying on the exit status rather than reading every test line.

## Fix
Branch crew/case-044-20261222222034, commit 57b2502dd55921df5b5cd5d842ab38b11dd0e7c5.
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

I couldn't break the fix. The reported input now gives the expected output, and the spec and unit suites pass.

- **Reported input:** all seven paragraphs match the expected HTML. That includes `xwww…` and `a.www…` staying plain text, and `<www.example.com>` rendering as `&lt;www.example.com&gt;` with no link.
- **Test suites:** `npm run test:specs` and `npm run test:unit` both exited 0. The unit run had 1957 passes and 0 failures. One sandbox refusal showed up (a macOS Launch Services lookup), which I take to be unrelated to the parser.
- **New inputs checked:**
  - **Plain text, as intended:** `1www.`, `-www.`, `wwww.`, `éwww.`, `a_www.`, `foo<www.a.com>bar`, a bare `<www.a.com`, `\www.a.com` and a bare `www.`.
  - **Still linked:** `**`, `~~`, `_` and `*` wrappers; `(…)`; the start of a line; after a newline or a `>` blockquote marker; two links in a row; trailing `.`; and `www.a.com/a_b_c`.
  - **Unchanged:** `http(s)://`, `<http://a.com>`, email autolinks, `[www.a.com](…)` and code spans.
- **Not regressions (my reading):**
  - `"www.a.com"` in quotes is no longer linked, which fits the GFM rule that a `www.` link must follow whitespace or `*`, `_`, `~` or `(`.
  - `xhttp://a.com` still links the `http://…` part after the `x`, the same as before, and it is outside this bug.
  - `www.example.com>` and `[www.a.com]` still pull the trailing `>` or `]` into the link, again unrelated to this fix.

I only added `.crew/probe/a.mjs`, and `npm run build:esbuild` rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
