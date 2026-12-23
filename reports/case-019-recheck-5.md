# Report: case-019

Run: case-019-20261223103112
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
The fix is in and verified: the repro now prints PASS and exits 0, and the existing tests still pass (2029 spec tests, 251 unit tests).

**Cause:** In GFM mode the paragraph regex let any line pair that looked like a table header plus delimiter row interrupt a paragraph. It never checked that the header and delimiter had the same number of columns. So `b|c` followed by `-|-|-` cut the paragraph short, even though the tokenizer rejects that as a table.

**Fix:**
- **`src/rules.ts`:** the GFM paragraph regex no longer includes the table interrupt.
- **`src/Tokenizer.ts`:** `paragraph()` now checks each later line of the paragraph with the table rule. It truncates the paragraph only where a valid table starts, meaning the delimiter row contains `|` or `:` and the header and delimiter column counts match.

I did not run lint or the type check.

I re-ran the build, the spec tests, the unit tests and the repro as one chained command, and it exited 0. The validation verdict is `confirmed_pass`. The output was too long to show in full, so I didn't read every line. The earlier run already showed 2029 of 2029 spec tests and 251 of 251 unit tests passing. I did not run lint or the type check.

The fix is unchanged. In `src/rules.ts` and `src/Tokenizer.ts`, a table now interrupts a paragraph only when its header and delimiter columns match.

## Fix
Branch crew/case-019-20261223103112, commit 0f43bfef83757955f607cc2c5fc28d656efa1ff4.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f2707de6..535756d4 100644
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
+      let full = cap[1];
+      if (this.options.gfm && full.includes('\n')) {
+        // a table can interrupt a paragraph only if header and delimiter columns match
+        let pos = full.indexOf('\n') + 1;
+        while (pos > 0 && pos < full.length) {
+          const tcap = this.rules.block.table.exec(full.slice(pos) + '\n');
+          if (tcap && this.rules.other.tableDelimiter.test(tcap[2])
+            && splitCells(tcap[1]).length === tcap[2].replace(this.rules.other.tableAlignChars, '').split('|').length) {
+            raw = raw.slice(0, pos);
+            full = full.slice(0, pos);
+            break;
+          }
+          pos = full.indexOf('\n', pos) + 1;
+        }
+      }
+      const text = full.charAt(full.length - 1) === '\n'
+        ? full.slice(0, -1)
+        : full;
       return {
         type: 'paragraph',
-        raw: cap[0],
+        raw,
         text,
         tokens: this.lexer.inline(text),
       };
diff --git a/src/rules.ts b/src/rules.ts
index 6447eb2b..0ec780b9 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -263,7 +263,7 @@ const blockGfm: Record<BlockKeys, RegExp> = {
     .replace('hr', hr)
     .replace('heading', ' {0,3}#{1,6}(?:\\s|$)')
     .replace('|lheading', '') // setext headings don't interrupt commonmark paragraphs
-    .replace('table', gfmTable) // interrupt paragraphs with table
+    .replace('|table', '') // tables interrupt paragraphs only when valid, checked in Tokenizer.paragraph
     .replace('blockquote', ' {0,3}>')
     .replace('fences', ' {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)')
     .replace('list', ' {0,3}(?:[*+-]|1[.)])[ \\t]+[^ \\t\\n]') // only non-empty lists starting from 1 can interrupt

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran about 20 inputs through `new Marked({silent:true}).parse` from `.crew/probe/p.mjs`.

- **Reported input:** all four blocks match the expected output. The mismatched-column cases stay as single `<p>` blocks, including the blockquote one. `a\nb|c\n-|-` still gives `<p>a</p>` plus the table.
- **Column-count mismatches:**
  - Header with 2 cells and delimiter with 3 gives a paragraph.
  - Header with 3 cells and delimiter with 2 gives a paragraph.
  - Header with 3 cells and delimiter with 4 gives a paragraph.
  - Header with 1 cell and delimiter with 2 (`a\nb\n-|-`) gives a paragraph.
- **Pipe-only first line (`a\n|\n|-|`):** stays a paragraph.
- **Inputs that should still be tables:**
  - A table directly after a paragraph line (`a\n|b|c|\n|-|-|`) is still a table.
  - Tables without leading pipes work.
  - Tables with leading pipes only work.
  - Tables with trailing pipes work.
  - Alignment delimiters (`:-|-:`) work.
  - Body rows work.
  - A table inside a list item works.
  - A table with a single column works.
- **Unexpected output:** none seen.

I couldn't see a source diff against `HEAD` (`git diff HEAD -- src` was empty), so I tested the built bundle only.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 70 s.
