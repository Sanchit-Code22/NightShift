# Report: case-044

Run: case-044-20261223110946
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
The fix is in and verified. The repro prints PASS and exits 0. All 1957 spec tests and 213 unit tests pass.

**Cause:** The GFM `www.` autolink was recognised anywhere in the text. In `xwww.example.com`, `a.www.example.com` and `<www.example.com>`, the preceding text got split off and the rest was linked. The GFM spec only allows a `www.` autolink at the start of a line or after whitespace or one of `*`, `_`, `~`, `(`.

**Fix:** In `src/Lexer.ts`, in the inline url step of `#tokenizeInlines`, a `www.` match is now tried only when it starts the inline run or the previous token's raw text ends in whitespace, `*`, `_`, `~` or `(`. `http(s)://`, `ftp://` and email autolinks are unchanged.

I haven't run the lint, type or recheck tasks. The one-line condition is dense, so `npm run lint` may want it reformatted.

## Fix
Branch crew/case-044-20261223110946, commit 0cc7e421090eb067de972f97004f0ce6dbe85643.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index eda38679..eecad822 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -494,7 +494,8 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
 
       // url (gfm)
-      if (!this.state.inLink && (token = this.tokenizer.url(src))) {
+      // www. autolinks must follow start of line, whitespace, or one of * _ ~ (
+      if (!this.state.inLink && (src.charCodeAt(0) !== 119 && src.charCodeAt(0) !== 87 || tokens.length === 0 || !/^www\./i.test(src) || /[\s*_~(]$/.test(tokens[tokens.length - 1].raw)) && (token = this.tokenizer.url(src))) {
         src = src.substring(token.raw.length);
         tokens.push(token);
         continue;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. After `npm run build:esbuild`, the reported input gives the expected output, and the spec tests pass (1957 of 1957, 0 failed). I didn't read the unit test counts. `test:unit` exited 0, but I only grepped its output and nothing matched.

- **Stray `<` in your expected output:** the `<www.example.com>` case renders `&lt;www.example.com&gt;` as plain text. Your expected output shows `&amp;lt;`, and the original actual output showed it too. That looks like a harness double-escape rather than a library difference.
- **Inputs that still link correctly:**
  - Plain `www.example.com`, and the start of a line.
  - After `*`, `_` or `(`; after `**`, `~~` or `#`; after `>` or a newline; inside `[www.a.com](http://b.com)`.
  - With `/a_b` in the path, and in a `www.a.com, www.b.com.` list.
- **Inputs that correctly stay plain text:**
  - A letter, digit, `.`, `-`, `!`, `&` or `\` immediately before `www`.
  - `é` before `www`.
  - `wwww.a.com`.
  - A double-quoted `"www.a.com"`.
- **Left as before, not caused by the fix:**
  - `x_www.a.com` links the `www` part.
  - `xhttp://a.com` links the `http://` part.
  - `_www.a.com` with no closing `_` links the `www` part.
  - The first two also link on the original code. I didn't run the third on the original code.

My probe script is `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
