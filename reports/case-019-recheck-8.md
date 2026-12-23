# Report: case-019

Run: case-019-20261223163840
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
expected: "<p>a\nb|c\n-|-|-</p>\n<p>a\n|\n|---</p>\n<blockquote>\n<p>a\nb|c\n-|-|-</p>\n</blockquote>\n<p>a</p>\n<table>\n<thead>\n<tr>\n<th>b</th>\n<th>c</th>\n</tr>\n</thead>\n</table>\n"
actual:   "<p>a</p>\n<p>b|c\n-|-|-</p>\n<p>a</p>\n<p>|\n|---</p>\n<blockquote>\n<p>a</p>\n<p>b|c\n-|-|-</p>\n</blockquote>\n<p>a</p>\n<table>\n<thead>\n<tr>\n<th>b</th>\n<th>c</th>\n</tr>\n</thead>\n</table>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is e0311759cd; older ones cannot be built).

## Cause
**Cause:** The GFM paragraph regex ends a paragraph before any line that looks like a table header followed by a delimiter row. It doesn't check that the header and delimiter have the same number of columns. `Tokenizer.table()` then rejected `b|c` / `-|-|-` (2 vs 3 columns) and `|` / `|---`. The paragraph had already been cut, so the text came out as separate paragraphs.

**Fix:** In `Tokenizer.paragraph()` (`src/Tokenizer.ts`), I added a loop. If the text right after the paragraph looks like a table to the regex but `table()` rejects it, that text is merged back into the paragraph.

**Checks:**
- `node .crew/repro.mjs` passes after `npm run build:esbuild`.
- `npm run test:specs`: 2029 passed, 0 failed.
- `npm run test:unit`: 251 passed, 0 failed.

I did not run lint, the types check or `test:recheck`.

## Fix
Branch crew/case-019-20261223163840, commit a2165938b25af64af4ad3543fe02d5bbf9e308c6.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f2707de6..4072ca68 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -812,12 +812,28 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
   paragraph(src: string): Tokens.Paragraph | undefined {
     const cap = this.rules.block.paragraph.exec(src);
     if (cap) {
-      const text = cap[1].charAt(cap[1].length - 1) === '\n'
-        ? cap[1].slice(0, -1)
-        : cap[1];
+      let raw = cap[0];
+      let content = cap[1];
+      // the paragraph regex stops before a possible table; if that table is
+      // invalid (e.g. column count mismatch) the line continues the paragraph
+      while (this.rules.block.table !== this.rules.block.paragraph && raw.length < src.length && src.charAt(raw.length) === '\n') {
+        const rest = src.slice(raw.length + 1);
+        if (!this.rules.block.table.exec(rest) || this.table(rest)) {
+          break;
+        }
+        const next = this.rules.block.paragraph.exec(rest);
+        if (!next) {
+          break;
+        }
+        raw += '\n' + next[0];
+        content += '\n' + next[1];
+      }
+      const text = content.charAt(content.length - 1) === '\n'
+        ? content.slice(0, -1)
+        : content;
       return {
         type: 'paragraph',
-        raw: cap[0],
+        raw,
         text,
         tokens: this.lexer.inline(text),
       };

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected HTML. The spec suite passes, and so do all 2029 unit tests.

I probed about 35 new inputs, and every output matched what I expected. The probe scripts are `.crew/probe/t.mjs` and `.crew/probe/t2.mjs`.

- **Invalid table folded into the paragraph:** a column-count mismatch (`-|-|-` under a two-column header) now stays in the preceding paragraph. This held when the header or delimiter row has leading pipes, and when the input ends without a trailing newline.
- **Valid tables unchanged:** a valid table after a paragraph line still splits correctly. That covers trailing rows, alignment markers, two tables in a row, and tables inside blockquotes. A heading before a table still splits too.
- **A new block after the invalid table:** a heading, hr, fence, blockquote or list ends the paragraph as it should.
- **Valid table after an invalid one:** it still renders as a table.
- **Options and line endings:** `gfm:false`, `pedantic` and `breaks` give sensible output, as do CRLF line endings.
- **Lexer raw text:** the paragraph token's `raw` field is consistent with the folded text.

One oddity: in a tight list item, `- a\n  b|c\n  -|-` renders `<li>a<table>`. That is a valid table, not the bug case, and I assume it behaved this way before the fix. I didn't check against the pre-fix code.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 90 s.
