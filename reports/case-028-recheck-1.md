# Report: case-028

Run: case-028-20261222231340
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
expected: "<blockquote>\n<p>foo\n</span></p>\n</blockquote>\n<blockquote>\n<p>foo\n<a href=\"bar\">\nbaz</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>foo\n</em></p>\n</blockquote>\n</blockquote>\n<blockquote>\n<p>foo</p>\n</blockquote>\n<div>\n</div>\n"
actual:   "<blockquote>\n<p>foo</p>\n</span></blockquote>\n<blockquote>\n<p>foo</p>\n<a href=\"bar\">\nbaz</blockquote>\n<blockquote>\n<blockquote>\n<p>foo</p>\n</em></blockquote>\n</blockquote>\n<blockquote>\n<p>foo</p>\n</blockquote>\n<div>\n</div>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is fa70b90c7b; older ones cannot be built).

## Cause
Fixed. The repro now passes, along with the 1997 spec tests and the unit tests. I didn't run lint or `test:types`, and I didn't check that the unit-test count was non-zero.

**Cause:** In `Tokenizer.blockquote`, lazy continuation lines (lines without a `>` marker) are split off and lexed again as a separate chunk. With `lastParagraphClipped` set, that chunk is meant to extend the previous paragraph. But `Lexer.blockTokens` tried the html rule first. A lone line such as `</span>` or `<a href="bar">` therefore matched as a type-7 HTML block, which can't interrupt a paragraph. That ended the paragraph and produced the broken output.

**Fix:** In `src/Lexer.ts`, `blockTokens` now skips the html tokenizer when it is lexing a lazy continuation. That means `lastParagraphClipped` is true and the last token is a paragraph whose raw doesn't end in a newline. The text then falls through to the paragraph merge.

`<div>` still interrupts the quote as before, because the blockquote regex already stops there.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` now exits 0 as a single command, with no pipe. That run covers all three steps: the build, the spec tests and the unit tests.

The repro printed `PASS` earlier, and I didn't re-run it separately after this check.

The fix is the same one as before: `src/Lexer.ts` no longer lets an HTML block interrupt a lazy paragraph continuation inside a blockquote. I didn't run lint or `test:types`.

## Fix
Branch crew/case-028-20261222231340, commit b402832c91786426c327bbb338541eb5c1cb4dc4.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 834435d3..abb7c6e1 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -218,7 +218,10 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
 
       // html
-      if (token = this.tokenizer.html(src)) {
+      // a clipped paragraph continues lazily, so html type 7 cannot interrupt it
+      const lazyLast = tokens.at(-1);
+      const lazyContinuation = lastParagraphClipped && lazyLast?.type === 'paragraph' && !lazyLast.raw.endsWith('\n');
+      if (!lazyContinuation && (token = this.tokenizer.html(src))) {
         src = src.substring(token.raw.length);
         tokens.push(token);
         continue;

```

## Second opinion
Verdict: HOLDS

I tried to break the fix with about 55 new inputs and couldn't. I'm finishing up now.

- **Reported input:** it now gives exactly the expected output.
- **Lazy continuation:** after a block quote paragraph, the following cases all continue the paragraph or break out as they should. I covered closing tags, unknown or custom tags, `<a>`, `<span>` and `<br>`. I also ran the same tag variants with `gfm:false` and `pedantic:true`.
- **Still interrupting:** HTML block types 1–6 (`<div>`, `<pre>`, `<!--`, `<script>`, `<table>`, `<p>`) still interrupt the paragraph, as before.
- **Other edge cases:** blank-line separation, nested quotes, CRLF, no trailing newline, hard breaks and block quotes inside list items all behave correctly. I also checked that headings, `---`, lists, fences and link definitions after the lazy line still break out correctly.
- **Possible side effect:** `- foo\n</span>` renders `<li>foo</span></li>` with no newline. That only differs in whitespace, and the comparison ignores it. I didn't check whether it already behaved this way before the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 84 s.
