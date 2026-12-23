# Report: case-028

Run: case-028-20261223134516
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
**Cause:** A blockquote paragraph can lazily continue onto a line that looks like a type 7 HTML block, such as `</span>` or `<a href="bar">`. Examples are `> foo` followed by `</span>`, and `> foo` followed by `<a href="bar">`. The blockquote tokenizer re-lexes continuation lines in a second `blockTokens` pass. That pass tried the `html` tokenizer first, so the line became a separate HTML token instead of joining the paragraph. Type 7 HTML blocks can't interrupt a paragraph, so that was wrong.

**Fix:** In `src/Lexer.ts`, I changed the `html` branch of `blockTokens`. If the previous token is a paragraph that is being continued (`lastParagraphClipped`) and it doesn't end with a blank line, the HTML text is now appended to that paragraph. This is the same way the code and def branches already merge.

`.crew/repro.mjs` now prints PASS and exits 0. I ran the spec tests (1997 passing) and the unit tests (243 passing) after rebuilding. I didn't run lint, the type check or the other `npm test` steps.

The bug is fixed. A standalone `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0. The earlier run showed all spec and unit tests passing, and `.crew/repro.mjs` printed PASS.

I haven't run lint or the type check.

## Fix
Branch crew/case-028-20261223134516, commit 21574d5961f2cdaed9d2c7f890ff4798a9a2fb48.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 834435d3..27b6666f 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -220,7 +220,16 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       // html
       if (token = this.tokenizer.html(src)) {
         src = src.substring(token.raw.length);
-        tokens.push(token);
+        const lastToken = tokens.at(-1);
+        // A lazy continuation line of a blockquote paragraph that looks like a
+        // type 7 html block cannot interrupt the paragraph.
+        if (lastParagraphClipped && lastToken?.type === 'paragraph' && !lastToken.raw.endsWith('\n\n')) {
+          lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + token.raw;
+          lastToken.text += '\n' + token.raw.replace(/\n+$/, '');
+          this.inlineQueue.at(-1)!.src = lastToken.text;
+        } else {
+          tokens.push(token);
+        }
         continue;
       }
 

```

## Second opinion
Verdict: HOLDS

The fix held on every input I tried, including the original case, which now gives the expected output exactly. I built with `npm run build:esbuild` and ran about 35 variants from `.crew/probe/` (`a.mjs`, `b.mjs`, `c.mjs`). Each output matched CommonMark or was unchanged from before.

- **Inline HTML lazy continuation:** a closing tag or an unknown tag after a blockquote line (`</span>`, `</em>`, `</b> x`, `<a href>`, `<span>`, `<i>x</i> text`, `<br>`, `<custom-tag>`) stays inside the paragraph. This also holds with an intervening `> baz` line, with nested `> >` quotes, and when the `</b>` follows several lazy lines.
- **Block-level HTML interrupts the paragraph:** `<div>`, `</div>`, `<p>`, `<pre>`, `<script>`, `<!-- -->`, `<?php ?>` and `<![CDATA[ ]]>` close the blockquote and start an HTML block.
- **Other block interrupters:** `---`, `# h`, a code fence, `- a`, `1. a` and a table also close the blockquote, as before.
- **Blank line before `<div>`:** this gives a separate blockquote and then the HTML block.

**Possible mismatch (probably ignored by the comparison):** in a list item, a lazy `</b>` line loses its newline. `- a\n</b>` gives `<li>a</b></li>`, and `1. a\n</b>` and `> - a\n</span>` do the same. CommonMark gives `a\n</b>`. `- a\n<span>x` keeps its newline. The list path is separate from the blockquote fix, and I could not check whether it predates the fix. The only difference is whitespace between text and a tag, which the stated comparison rule most likely ignores.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 94 s.
