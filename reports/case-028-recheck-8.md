# Report: case-028

Run: case-028-20261223165039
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
The bug is fixed. `.crew/repro.mjs` now passes, along with all 1997 spec tests and 243 unit tests. I didn't run lint or the type check.

**Cause:** The blockquote regex correctly treats a line like `</span>` or `<a href="bar">` as a lazy continuation of the paragraph. `Tokenizer.blockquote` then split off that unmarked line and lexed it on its own as a new block. A closing tag or `<a ...>` alone on a line parses as a type-7 HTML block, so it ended the `<p>` early and landed outside it.

**Fix:** In `src/Tokenizer.ts`, `blockquote()` now checks whether the last token is an open paragraph and the next lines have no `>` marker. If so, it appends those lines straight to the paragraph's `raw` and `text`, updates the pending inline-lexing source, and doesn't re-lex them as blocks.

The fix holds. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0. Earlier, `.crew/repro.mjs` printed "PASS: output is as expected", and the spec and unit counts were 1997 and 243, all passing.

I haven't run lint or the type check (`npm run test:lint`, `npm run test:types`).

## Fix
Branch crew/case-028-20261223165039, commit 11001dba6d46b2298b3a579dde71f38905722be0.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 5ddd4eb4..cfbe1997 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -215,6 +215,22 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       const tokens: Token[] = [];
 
       while (lines.length > 0) {
+        // Lines the blockquote rule accepted without a '>' marker after an open
+        // paragraph are lazy continuation text, never new blocks (e.g. `</span>`).
+        const lazyParagraph = tokens.at(-1);
+        if (lazyParagraph?.type === 'paragraph' && !this.rules.other.blockquoteStart.test(lines[0])) {
+          let n = 0;
+          while (n < lines.length && !this.rules.other.blockquoteStart.test(lines[n])) n++;
+          const lazy = lines.slice(0, n).join('\n');
+          lines = lines.slice(n);
+          lazyParagraph.raw += '\n' + lazy;
+          lazyParagraph.text += '\n' + lazy;
+          this.lexer.inlineQueue.at(-1)!.src = lazyParagraph.text;
+          raw = `${raw}\n${lazy}`;
+          text = `${text}\n${lazy}`;
+          continue;
+        }
+
         let inBlockquote = false;
         const currentLines = [];
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran about 40 new inputs with `{"silent":true}`. The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. All outputs matched what I expect from CommonMark.

- **Reported input:** the output now matches the expected HTML.
- **Lazy continuation:** `</span>`, `<a>`, `<br>` and indented text after a quoted paragraph now stay inside the paragraph. This also held when:
  - the lazy line came before a following `> bar`;
  - it sat in a nested quote or in a quote inside a list item;
  - it used CRLF line endings;
  - it contained an unclosed `*em` that closes on the lazy line.
- **Interrupting blocks:** these still end the quote: `<div>`, `<pre>`, `<script>`, `<!-- -->`, `<?php ?>`, `<![CDATA[`, headings, lists, fences, `---` and `* * *`.
- **Lines that stay literal:** setext `===` stays literal paragraph text, a lazy `[ref]:` line is not parsed as a definition, and a table delimiter line after a quoted paragraph stays paragraph text.
- **Old behaviours:**
  - `> - a\nlazy` and `> > a\n> b\nc` still continue as before.
  - `> ```` followed by a non-`>` line still closes the quote.
  - `> # h\nlazy` still gives a separate paragraph.
  - `> foo\n> ---` still gives an h2.

**VERDICT: HOLDS**

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 83 s.
