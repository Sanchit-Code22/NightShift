# Report: case-019

Run: case-019-20261222214744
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
The repro now passes, and so do the spec tests (2029) and the unit tests (251).

**Cause:** A GFM table can interrupt a paragraph, and that check is a regex. It can't compare cell counts, so a header like `b|c` over a delimiter row `-|-|-` was treated as a table start. The paragraph stopped before `b|c`. The table tokenizer never checked that the header and delimiter row have the same number of cells, so it didn't reject the pair either. The text was then lexed as a separate paragraph, which split `a` from `b|c`.

**Fix:**
- `src/Tokenizer.ts`: `table()` now returns nothing when the header cell count differs from the delimiter cell count.
- `src/Lexer.ts`: a paragraph that directly follows another paragraph is now merged into it. This repairs the split when a failed table interruption cuts a paragraph in two. Before, it merged only if the paragraph had been clipped at an extension's block start.

I didn't run the lint or types checks.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own. An earlier run with `node .crew/repro.mjs` printed "PASS: output is as expected". I didn't re-run the repro after the final build.

**Cause:** A paragraph can be interrupted by a GFM table, and that test is a regex that can't compare cell counts. So `b|c` over `-|-|-` was taken as a table start and split the paragraph. The table tokenizer then accepted neither piece as a table, so the text became its own paragraph.

## Fix
Branch crew/case-019-20261222214744, commit 6fa5a58c70420dd40c5f3923bee0f863c94f1951.
Changed files: src/Lexer.ts, src/Tokenizer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 67767a4c..0348883f 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -278,7 +278,7 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
       if (this.state.top && (token = this.tokenizer.paragraph(cutSrc))) {
         const lastToken = tokens.at(-1);
-        if (lastParagraphClipped && lastToken?.type === 'paragraph') {
+        if (lastToken?.type === 'paragraph') {
           lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + token.raw;
           lastToken.text += '\n' + token.text;
           this.inlineQueue.pop();
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f2707de6..2f847900 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -745,6 +745,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
 
     const headers = splitCells(cap[1]);
     const aligns = cap[2].replace(this.rules.other.tableAlignChars, '').split('|');
+    if (headers.length !== aligns.length) {
+      // header and delimiter row must have the same number of cells
+      return;
+    }
     const rows = cap[3]?.trim() ? cap[3].replace(this.rules.other.tableRowBlankLine, '').split('\n') : [];
 
     const item: Tokens.Table = {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The input from the report now gives the expected HTML. I built with `npm run build:esbuild` and ran 18 inputs through `.crew/probe/p.mjs`.

Variants that still behave correctly:
- **Column-count mismatch:** `a\nb|c|d\n-|-` and `b|c\n-|-|-` stay paragraphs, and a mismatch inside a list item stays list text.
- **Valid tables after a paragraph line:** `a\nb|c\n-|-\n1|2`, the `:-:|-:` alignment case, the `> `-quoted version and the `a\n| b |\n| - |\n| c |` case all give `<p>a</p>` plus a table with its body rows.
- **Pipe-only line before a delimiter:** `a\n|\n|-|` stays one paragraph.
- **Leading and trailing pipes:** `a\n|b|c|\n|-|-|-|` (mismatch) stays a paragraph, and `a\n|b|c|\n|-|-|` (matching) gives a table.
- **Header with no body rows:** `a\nb|c\n-|-\n\nz` gives a table with no body, then `<p>z</p>`.
- **Plain tables:** `b|c\n-|-\n1|2` still renders as a table with no paragraph in front.

Two cases look odd but I think they are correct. `a\nb\n|-|` gives `<p>a</p>` plus a one-column table with header `b`, which matches GFM. `a\n|b|c|\n|-|-` (delimiter without a trailing pipe) gives a table, which I believe is also fine.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 78 s.
