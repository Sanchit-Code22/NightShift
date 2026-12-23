# Report: case-044

Run: case-044-20261223141132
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
The repro now passes (exit 0), and 1957 spec tests and the unit tests pass. I didn't run `test:lint`, `test:types` or `test:recheck`.

**Cause:** The inline text rule stops just before any `www.`. The GFM `url` rule then ran at that spot with no check on the character before it. So `xwww.example.com`, `a.www.example.com` and `<www.example.com>` were all autolinked, even though GFM only allows a `www.` autolink after the start of a line, whitespace, or `*`, `_`, `~` or `(`.

**Fix:**
- `Tokenizer.url` in `src/Tokenizer.ts` now takes the previous character as an optional `prevChar` argument. It returns nothing for a `www.` match when that character is not one of those allowed ones.
- `Lexer.ts` passes its tracked `prevChar` into that call.

I only restricted `www.` matches. `http://` and email autolinks behave as before.

The fix is verified. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0 and the harness recorded a confirmed pass. `node .crew/repro.mjs` passed earlier with exit 0, and I didn't re-run it in this last command.

I still haven't run `test:lint`, `test:types` or `test:recheck`.

## Fix
Branch crew/case-044-20261223141132, commit db110d581a25af526cbb0fa26a0378133984b2c3.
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

The fix holds. I built with `npm run build:esbuild` and ran about 45 inputs through `new Marked({silent:true})`.

- **Reported input:** all 7 cases now match the expected output. That includes `xwww.example.com`, `a.www.example.com` and `<www.example.com>`, which are no longer linked.
- **`www.` links that should still work:**
  - plain: `www.example.com` on its own, after text, and after a newline;
  - paths: `www.example.com/path?a=b.` (the trailing `.` is left out of the link);
  - emphasis: `*…*`, `_…_`, `**…**` and `~~…~~`;
  - after punctuation: `(…)` and `~…~`;
  - other contexts: a blockquote, two links in one line, and a `[text](url)` link.
- **`www.` cases correctly left unlinked:**
  - `wwww.`, `1www.`, `éwww.` and `é.www.`;
  - after `-`, `!`, `"` or `'`;
  - inside backticks and inside an inline HTML anchor;
  - a leading tab, which becomes a code block.
- **Not a regression:** `xhttp://www.example.com` still links the `http://…` part after `x`. That is separate from `www.` handling, and I didn't check whether it behaved the same before the fix.
- **Edge cases I'd flag:**
  - `www.example.com>` links with `%3E` in the href.
  - `[www.example.com]` includes the `]` in the link.
  - Neither is in the reported input, and I didn't compare them against the pre-fix behaviour.

My probe script is `.crew/probe/a.mjs`. The rebuild rewrote the git-ignored `lib/` bundles. Otherwise I changed nothing.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 83 s.
