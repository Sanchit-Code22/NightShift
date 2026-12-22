# Report: case-001

Run: case-001-20261222173058
Outcome: **solved** (fixed on attempt 2)
Confidence: **58 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 8 | 15 |
| second opinion could not break the fix | 0 | 15 |

## Evidence
Repro test before the fix:

```
blockquote>\n<p>A | B\n --\t| -\n\nmore</p>\n</blockquote>\n</li>\n</ul>\n<hr>\n<p>here\na\n--\t| -</p>\n<hr>\n<p>first\nA | B\n--\t| -</p>\n<hr>\n<ul>\n<li><ul>\n<li>foo\nA | B\n--\t| -</li>\n</ul>\n</li>\n</ul>\n<hr>\n<ul>\n<li>first\n# A | B\n-- | -</li>\n</ul>\n<hr>\n<ul>\n<li>first\n&gt; A | B\n-- | -</li>\n</ul>\n<hr>\n<ul>\n<li>first\n- A | B\n-- | -</li>\n</ul>\n<hr>\n<ul>\n<li>first\n<div></div> | B\n-- | -</li>\n</ul>\n<hr>\n<ul>\n<li>first\n~~~ A | B\n-- | -</li>\n</ul>\n<hr>\n<ol>\n<li><blockquote>\n<blockquote>\n<p>foo</p>\n<ol>\n<li><table>\n<thead>\n<tr>\n<th>A</th>\n<th>B</th>\n</tr>\n</thead>\n</table>\n</li>\n</ol>\n</blockquote>\n</blockquote>\n</li>\n</ol>\n<hr>\n<ol>\n<li><blockquote>\n<ol>\n<li>foo\nbar\nbaz</li>\n<li><table>\n<thead>\n<tr>\n<th>A</th>\n<th>B</th>\n</tr>\n</thead>\n</table>\n</li>\n</ol>\n</blockquote>\n</li>\n</ol>\n<hr>\n<ol>\n<li><blockquote>\n<blockquote>\n<p>foo\nbar\n==</p>\n<ol>\n<li><table>\n<thead>\n<tr>\n<th>A</th>\n<th>B</th>\n</tr>\n</thead>\n</table>\n</li>\n</ol>\n</blockquote>\n</blockquote>\n</li>\n</ol>\n<hr>\n<ol>\n<li><blockquote>\n<ol>\n<li>foo\n -- | -</li>\n<li>A | B\n   --\t| -</li>\n</ol>\n</blockquote>\n</li>\n</ol>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 9657f0bd41; older ones cannot be built).

## Cause
The tab-table bug is fixed: the repro passes with exact output, and all 2249 spec tests and 416 unit tests pass. The changes are in `src/Tokenizer.ts`, `src/Lexer.ts` and `src/rules.ts`, uncommitted on top of the previous attempt's commit.

**Cause:** table delimiter rows containing tabs weren't recognised, and rows that only continue a paragraph inside lists and blockquotes were handled wrongly. The previous commit fixed most of this.

**What this round fixes:**
- **Rows under nested lists:** indentation is now measured against the nested item, not the outer one.
- **Tabs in blockquotes:** the tab column now comes from the last quoted line containing a tab, not the first line.
- **Leading whitespace:** continuation lines in list item text now have their indentation stripped in GFM (non-pedantic) mode.

**Checks:**
- **Types:** `npm run test:types` now passes. The earlier failure happened because `lib/marked.d.ts` hadn't been built; running `npm run build:types` resolved it.
- **Lint:** `npm run test:lint` still fails because of errors in helper scripts under `.crew/`, which I left alone. With `.crew/` excluded, lint has no errors and one warning in `src/Tokens.ts`, a file I didn't change.
- **Not run:** benchmarks and the `recheck` regex backtracking scan.

## Fix
Branch crew/case-001-20261222173058, commit cfed2132402a0f71a79aa5ffdf68504ed4b67fba.
Changed files: src/Lexer.ts, src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index db71e90a..e9b309a9 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -25,6 +25,8 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
     top: boolean;
     /** lexing the content of a block quote, whose nested markers the outermost one has expanded */
     inBlockquote: boolean;
+    /** source column where the content being lexed starts, which sets the width of its tabs */
+    column: number;
     /** the last block token lexed in the current block run, so a tokenizer can check the token before it */
     lastToken?: Token;
   };
@@ -62,6 +64,7 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       linkParenPossible: true,
       top: true,
       inBlockquote: false,
+      column: 0,
     };
 
     const rules = {
@@ -214,7 +217,10 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
         // An indented code block cannot interrupt a paragraph.
         if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
           this.#appendRaw(lastToken, token.raw);
-          lastToken.text += '\n' + token.text;
+          // as paragraph text, the lines lose their indentation
+          lastToken.text += '\n' + (this.options.gfm && !this.options.pedantic
+            ? token.text.replace(other.leadingSpaceTabGlobal, '').replace(other.endingNewline, '')
+            : token.text);
           this.inlineQueue.at(-1)!.src = lastToken.text;
         } else {
           tokens.push(token);
@@ -342,7 +348,10 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
         const lastToken = tokens.at(-1);
         if (lastToken?.type === 'text') {
           this.#appendRaw(lastToken, token.raw);
-          lastToken.text += '\n' + token.text;
+          // as paragraph text, the lines lose their indentation
+          lastToken.text += '\n' + (this.options.gfm && !this.options.pedantic
+            ? token.text.replace(other.leadingSpaceTabGlobal, '')
+            : token.text);
           this.inlineQueue.pop();
           this.inlineQueue.at(-1)!.src = lastToken.text;
         } else {
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index b992cb9f..f93fdd57 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -147,6 +147,13 @@ function trackFence(fence: string, line: string, rules: Rules) {
   return rules.other.blockquoteFenceOpen.exec(line)?.[1] ?? '';
 }
 
+// Whether src opens with a table header and a delimiter row of as many cells
+function isTableStart(src: string, rules: Rules) {
+  const header = rules.other.tableHeader.exec(src);
+  return !!header && rules.other.tableDelimiter.test(header[2])
+    && splitCells(header[1]).length === header[2].replace(rules.other.tableAlignChars, '').split('|').length;
+}
+
 // Drop the list item and blockquote markers that open nested blocks at the start of a line
 function skipNestedMarkers(line: string, hr: RegExp, rules: Rules) {
   let block = line;
@@ -157,6 +164,28 @@ function skipNestedMarkers(line: string, hr: RegExp, rules: Rules) {
   return block;
 }
 
+// The width of the nested list item markers opening an item, and the fence its content leaves open
+function nestedItemContent(itemContents: string, hr: RegExp, rules: Rules) {
+  const lines = itemContents.split('\n');
+  let first = lines[0];
+  let width = 0;
+  let marker;
+  while (!hr.test(first) && (marker = rules.other.nestedItemMarker.exec(first))) {
+    width += marker[1].length + (marker[2].length > 4 ? 1 : marker[2].length);
+    first = first.slice(marker[0].length);
+  }
+  let fence = '';
+  if (width) {
+    fence = trackFence(fence, first, rules);
+    for (let i = 1; i < lines.length; i++) {
+      const indent = lines[i].search(rules.other.nonSpaceChar);
+      // a line indented less than the nested item's content has left it
+      fence = indent >= 0 && indent < width ? '' : trackFence(fence, lines[i].slice(width), rules);
+    }
+  }
+  return { width, fence };
+}
+
 function isLabelEndInsideToken(src: string, label: string, labelStart: number, rules: Rules) {
   if (!label.includes('<')) {
     return false;
@@ -223,6 +252,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     }
     const cap = this.rules.block.code.exec(src);
     if (cap) {
+      // An indented line continuing a paragraph can still be the header of a table
+      const lastType = this.lexer?.state.lastToken?.type;
+      if ((lastType === 'paragraph' || lastType === 'text') && this.options.gfm && !this.options.pedantic && isTableStart(src, this.rules)) {
+        return;
+      }
       const raw = this.options.pedantic
         ? cap[0]
         : trimTrailingBlankLines(cap[0]);
@@ -316,6 +350,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       const rawParts: string[] = [];
       const textParts: string[] = [];
       const tokens: Token[] = [];
+      const column = this.lexer.state.column;
 
       while (lineStart < lines.length) {
         let inBlockquote = false;
@@ -336,10 +371,21 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         lineStart = i;
 
         const currentRaw = currentLines.join('\n');
+        // marker widths can differ between lines, and the column only matters to tabs,
+        // so take it from the last quoted line that has one
+        let columnLine = currentLines[0];
+        for (const current of currentLines) {
+          if (current.includes('\t') && this.rules.other.blockquoteStart.test(current)) {
+            columnLine = current;
+          }
+        }
+        this.lexer.state.column = column + this.rules.other.blockquoteMarker.exec(columnLine)![0].length;
         // expandBlockquoteTabs needs the marker's column, which is unknown inside a list item
         // or a block quote, where the outermost block quote has already expanded the markers
         const expandColumns = this.lexer.state.top && !this.lexer.
```

## Second opinion
Verdict: BROKEN

I broke the fix. The original input now matches exactly, and the existing tests pass (2249 spec, 416 unit), but new inputs show regressions. "Base" below is the pre-fix source (`HEAD~2`).

**1. `   \t` leaks into code blocks or is no longer dedented**

| Input | Fixed build, code content | Expected |
|---|---|---|
| `"1. ```\n   \t\|--\|\n   ```\n"` | `   \t\|--\|` | `\t\|--\|` |
| `"10. ```\n    x\n   \t\|:-\|\n    ```\n"` | `x\n   \t\|:-\|` | `x\n\|:-\|` (base gives this) |
| `"1. ~~~\n   \t:-:\n   ~~~\n"` | `   \t:-:` | `\t:-:` |
| `"> - ```\n>   x\n  \|--\|\n"` | `x\n   \t\|--\|` | no inserted `   \t` (base gives `x\n\|--\|`) |

The expected values for the first and third rows follow markdown-it; base is also wrong there, in a different way. In the last row, markdown-it puts `|--|` outside the list and quote.

**2. A real table after a paragraph is now plain text**
- `"foo\n| - | - |\n|---|---|\n"`
- `"foo\n-|-\n-|-\n"`

Both gave `<p>foo</p>` plus a table with headers `-`, `-` in base and markdown-it. They now give a single paragraph. The cause is the new `(?![|: \t]*-…)` guard on paragraph interruption in `src/rules.ts`, which also fires when no table was rejected earlier.

**3. Quadratic slowdowns**

| Input | Fixed build | Base |
|---|---|---|
| `"> a\n" + " "×32000 + "\|-x\n"` | 1.6 s | 1 ms |
| `"- a\n" + "  b\n"×32000 + "\|-\|\n"×32000` | 60 s | 3.7 s |

- **First input:** the likely cause is `[ \t]*` overlapping the following character class in `blockquoteDelimiterReplace`.
- **Second input:** the likely cause is `nestedItemContent` re-splitting the whole item for every lazy delimiter row.

I didn't run a regex backtracking scan or the benchmarks.

My scripts are in `.crew/probe/`, including a build of the base source for comparison. I edited no source or test files; `npm run build:esbuild` and the test runs rebuilt the ignored files in `lib/`.

VERDICT: BROKEN: `"1. ```\n   \t|--|\n   ```\n"`, `"10. ```\n    x\n   \t|:-|\n    ```\n"`, `"1. ~~~\n   \t:-:

## Tirion permissions
- treat (run 1): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 3. Active time: 646 s.
