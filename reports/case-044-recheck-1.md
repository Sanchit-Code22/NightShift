# Report: case-044

Run: case-044-20261222233517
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
The repro now exits 0. The spec suite passes 1957 of 1957 tests and the unit tests pass 213 of 213.

**Cause:** the GFM `url` inline rule matched `www.` anywhere in a line. That turned `xwww.example.com`, `a.www.example.com` and `<www.example.com>` into links. GFM only allows an extended `www.` autolink at the start of a line or after whitespace, `*`, `_`, `~` or `(`.

**Fix:** in `src/Lexer.ts`, the inline loop now skips the `url` tokenizer when the text starts with `www.` and the preceding character is anything else. When no preceding text is tracked (line start, or just after an emphasis delimiter), the link is still allowed.

I ran `npm run build:esbuild` before testing, and I edited nothing in `lib/`.

The fix covers only `www.` links. A protocol URL glued to a preceding letter (for example `xhttp://…`) is untouched, because it wasn't part of this bug.

## Fix
Branch crew/case-044-20261222233517, commit 0a1eab880a214308319bf352836d0e05f77640f6.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index eda38679..45b78eeb 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -494,7 +494,7 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
 
       // url (gfm)
-      if (!this.state.inLink && (token = this.tokenizer.url(src))) {
+      if (!this.state.inLink && (!prevChar || !/^www\./i.test(src) || /[\s*_~(]/.test(prevChar)) && (token = this.tokenizer.url(src))) {
         src = src.substring(token.raw.length);
         tokens.push(token);
         continue;

```

## Second opinion
Verdict: BROKEN

The fix doesn't match the expected output on one line of the issue input: `<www.example.com>`.

- **Expected:** `<p>&amp;lt;www.example.com&gt;</p>`, which is the literal text `&lt;www.example.com>`.
- **Actual:** `<p>&lt;www.example.com&gt;</p>`, which is the text `<www.example.com>`.

Compared as HTML, the two differ in text. I ran the full issue input in `.crew/probe/b.mjs`. The other six paragraphs match the expected output:
- `xwww.example.com` and `a.www.example.com` are no longer linked.
- `visit www.example.com`, `*www.example.com*`, `(www.example.com)` and `_www.example.com_` are linked as expected.

The `&amp;lt;` in the expected output looks like a quirk of the reference behaviour, since the pre-fix "Actual" output also had `&amp;lt;`. The fix appears to have changed that escaping. I didn't confirm that, because `git diff` shows no changes in `src`.

The extra inputs I tried in `.crew/probe/a.mjs` gave no other wrong output. Two oddities that I didn't check against the unfixed code:
- `[www.example.com]` links to `http://www.example.com%5D`, with the closing bracket pulled into the URL.
- `"www.example.com"` (in quotes) is not linked, which matches the GFM rule for what may precede `www.`.

These cases also behave correctly:
- `~~…~~`, `**…**`, `>www…`, `x_www…` (unlinked), `x*www…` (linked), `-www`, `1www`, `.www`, `wwww` (unlinked), and two links in one line.
- Mixed content: `<b>www…</b>`, a hard break before `www`, an `https://` URL, and `foo@www.example.com` (mailto link).

I rebuilt with `npm run build:esbuild`. I changed nothing except the probe scripts.

VERDICT: BROKEN — `<www.example.com>` gives `<p>&lt;www.example.com&gt;</p>`, but the expected output is `<p>&amp;lt;www.example.com&gt;</p>`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
