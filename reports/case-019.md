# Report: case-019

Run: case-019-20261222182002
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
expected: "<p>a\nb|c\n-|-|-</p>\n<p>a\n|\n|---</p>\n<blockquote>\n<p>a\nb|c\n-|-|-</p>\n</blockquote>\n<p>a</p>\n<table>\n<thead>\n<tr>\n<th>b</th>\n<th>c</th>\n</tr>\n</thead>\n</table>\n"
actual:   "<p>a</p>\n<p>b|c\n-|-|-</p>\n<p>a</p>\n<p>|\n|---</p>\n<blockquote>\n<p>a</p>\n<p>b|c\n-|-|-</p>\n</blockquote>\n<p>a</p>\n<table>\n<thead>\n<tr>\n<th>b</th>\n<th>c</th>\n</tr>\n</thead>\n</table>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is e0311759cd; older ones cannot be built).

## Cause
The Markdown in your example now converts to the expected HTML.

**Cause:** in GFM mode, the paragraph rule in `src/rules.ts` ended a paragraph at anything shaped like a table header followed by a delimiter row. A regex can't check that both rows have the same number of columns, but the table tokenizer does. So `b|c` / `-|-|-` (2 columns against 3) was rejected as a table after it had already split the paragraph.

**Fix:** all the changes are in `src/Tokenizer.ts`. When a paragraph stops at a table-shaped pair of lines whose column counts differ, it now carries on past them. It still stops for headings, lists, HTML blocks and other interrupters. Delimiter rows without `|` or `:` behave as before, since they can be setext heading underlines. Valid tables still interrupt paragraphs.

**Checks:** after `npm run build:esbuild`, `.crew/repro.mjs` passes, as do the spec tests (2029), unit tests (251), `eslint src` and `tsc`. I didn't run `npm run test:types`, `test:umd`, `test:cjs` or the benchmarks. I didn't add a spec test because you asked me not to change test files.

## Fix
Branch crew/case-019-20261222182002, commit b537cbfcabe00caa0c63781fd86e62ebde3ed828.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f2707de6..d84edc24 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -10,7 +10,7 @@ import {
   cachedLastPossibleEmStrongCloserIndex,
   cachedLastPossibleDelCloserIndex,
 } from './helpers.ts';
-import type { Rules } from './rules.ts';
+import { block, type Rules } from './rules.ts';
 import type { _Lexer } from './Lexer.ts';
 import type { Links, Tokens, Token } from './Tokens.ts';
 import type { MarkedOptions } from './MarkedOptions.ts';
@@ -732,6 +732,41 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     }
   }
 
+  private tableAlignCells(delimiterRow: string) {
+    return delimiterRow.replace(this.rules.other.tableAlignChars, '').split('|');
+  }
+
+  /**
+   * The paragraph rule stops at anything shaped like a table, but a regex cannot
+   * compare column counts. Continue the paragraph past a header and delimiter
+   * row that do not form a table.
+   */
+  private extendParagraph(src: string, raw: string) {
+    // length of the paragraph if tables could not interrupt it
+    let limit: number | undefined;
+
+    while (src.charAt(raw.length) === '\n') {
+      const rest = src.slice(raw.length + 1);
+      const cap = this.rules.block.table.exec(rest);
+      // a delimiter row without | or : can be a setext underline, so leave it
+      if (!cap
+        || !this.rules.other.tableDelimiter.test(cap[2])
+        || splitCells(cap[1]).length === this.tableAlignCells(cap[2]).length) {
+        break;
+      }
+
+      limit ??= block.normal.paragraph.exec(src)![0].length;
+      // something other than a table also ends the paragraph here
+      if (raw.length >= limit) {
+        break;
+      }
+
+      raw += '\n' + this.rules.block.paragraph.exec(rest)![0];
+    }
+
+    return raw;
+  }
+
   table(src: string): Tokens.Table | undefined {
     const cap = this.rules.block.table.exec(src);
     if (!cap) {
@@ -744,7 +779,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     }
 
     const headers = splitCells(cap[1]);
-    const aligns = cap[2].replace(this.rules.other.tableAlignChars, '').split('|');
+    const aligns = this.tableAlignCells(cap[2]);
     const rows = cap[3]?.trim() ? cap[3].replace(this.rules.other.tableRowBlankLine, '').split('\n') : [];
 
     const item: Tokens.Table = {
@@ -812,12 +847,13 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
   paragraph(src: string): Tokens.Paragraph | undefined {
     const cap = this.rules.block.paragraph.exec(src);
     if (cap) {
-      const text = cap[1].charAt(cap[1].length - 1) === '\n'
-        ? cap[1].slice(0, -1)
-        : cap[1];
+      const raw = this.extendParagraph(src, cap[0]);
+      const text = raw.charAt(raw.length - 1) === '\n'
+        ? raw.slice(0, -1)
+        : raw;
       return {
         type: 'paragraph',
-        raw: cap[0],
+        raw,
         text,
         tokens: this.lexer.inline(text),
       };

```

## Second opinion
Verdict: BROKEN

The reported input now gives the expected output, but similar inputs still split the paragraph when a `---`, `--` or `-` line follows the mismatched rows.

**Still wrong** (none of these is a regression; the old code was wrong on them too):

| Input | Output now |
|---|---|
| `a\nb\|c\n-\|-\|-\n---` | `<p>a\nb\|c</p><p>-\|-\|-</p><hr>` |
| `a\nb\|c\n-\|-\|-\n--` (or ending in `-`) | `<p>a\nb\|c</p><p>-\|-\|-\n--</p>` |
| `a\n\|\n\|---\n---` | `<p>a\n\|</p><p>\|---</p><hr>` |
| the first input inside a `>` block quote | the same split inside the block quote |

- **Expected:** by the CommonMark/GFM setext heading rule, each of these should be a single `<h2>` holding all the lines above the underline. `gfm:false` does that. I had no GFM reference parser to confirm it.
- **Likely cause:** `-|-|-` followed by `---` looks like a table header and delimiter row to the paragraph regex, so the paragraph stops there. `extendParagraph` then gives up because `---` has no `|` or `:`.
- **Related:** `a\nb|c\n-|-|-\n===` now gives one paragraph containing `===`, where it should be an `<h1>`.

**What held**
- `.crew/repro.mjs` passes, and the spec tests (2029) and unit tests (251) pass.
- Random inputs compared with the pre-fix build: no exceptions, and no tables changed. The differences in other blocks that I sampled came from paragraphs no longer splitting, such as a bare `*` or `1.` no longer starting a list mid-paragraph.
- Block quotes, list items, `breaks`, `pedantic`, `gfm:false`, CRLF line endings and block extensions showed no new faults.
- Timing on long runs of mismatched rows was no worse than before at the larger sizes.

I only added scripts under `.crew/probe/` (including a bundle of the pre-fix source) and rebuilt `lib/`.

VERDICT: BROKEN — `a\nb|c\n-|-|-\n---`, `a\nb|c\n-|-|-\n--`, `a\nb|c\n-|-|-\n-`, `a\n|\n|---\n---`, `> a\n> b|c\n> -|-|-\n> ---`, `a\nb|c\n-|-|-\n===`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 179 s.
