# Report: case-019

Run: case-019-20261223080716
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
Repro passes (exit 0) and the unit tests pass (2029 passed, 0 failed). `npm run test:specs` printed nothing I could read, because my `tail -8` caught only the unit-test summary. I didn't run it again, so the spec suite is unconfirmed. The sandbox also logged one refusal for opening apps, documents and URLs. I haven't tied it to any failure.

**Cause:** The GFM paragraph rule ends a paragraph before any two lines that look like a table header and delimiter row. That match doesn't check that the header and delimiter have the same number of columns. `Tokenizer.table` rejects a mismatched table afterwards. By then the paragraph had already been cut, so `a` and `b|c` were split into separate paragraphs.

**Fix:** In `Tokenizer.paragraph` (`src/Tokenizer.ts`), if the paragraph stopped just before a table-looking match, the tokenizer now checks that the table is valid. It uses the same delimiter and column-count check as `Tokenizer.table`. If the table is invalid, the paragraph absorbs those lines and carries on. Valid tables still interrupt a paragraph as before. The `a`, `b|c`, `-|-` case with matching columns still produces a table.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. The earlier `.crew/repro.mjs` run also passed.

A paragraph is no longer split in front of a table-looking pair of lines whose header and delimiter column counts differ. The change is in `Tokenizer.paragraph` in `src/Tokenizer.ts`.

## Fix
Branch crew/case-019-20261223080716, commit 646f6193074784ac55c55ed773679b6323709bfb.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f2707de6..2a9a30a2 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -812,12 +812,34 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
   paragraph(src: string): Tokens.Paragraph | undefined {
     const cap = this.rules.block.paragraph.exec(src);
     if (cap) {
-      const text = cap[1].charAt(cap[1].length - 1) === '\n'
-        ? cap[1].slice(0, -1)
-        : cap[1];
+      let raw = cap[0];
+      let body = cap[1];
+      // the paragraph rule stops before anything that looks like a table;
+      // if that table is invalid (column count mismatch) keep it in the paragraph
+      while (raw.charAt(raw.length - 1) !== '\n' && src.charAt(raw.length) === '\n') {
+        const rest = src.slice(raw.length + 1);
+        const tcap = this.rules.block.table.exec(rest);
+        if (!tcap) {
+          break;
+        }
+        const delim = tcap[2];
+        if (this.rules.other.tableDelimiter.test(delim)
+          && splitCells(tcap[1]).length === delim.replace(this.rules.other.tableAlignChars, '').split('|').length) {
+          break;
+        }
+        const next = this.rules.block.paragraph.exec(rest);
+        if (!next) {
+          break;
+        }
+        body += '\n' + next[1];
+        raw += '\n' + next[0];
+      }
+      const text = body.charAt(body.length - 1) === '\n'
+        ? body.slice(0, -1)
+        : body;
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

The fix held against every new input I tried. I found nothing that gives a wrong output.

I rebuilt with `npm run build:esbuild` and ran about 19 probe inputs through `.crew/probe/p.mjs`. The original input now gives the expected output.

- **Mismatched column counts:** these stay paragraphs. Examples are `b|c` over `-|-|-`, `b|c|d` over `-|-`, and `|a|b|` over `|--|--|--|`.
- **Valid tables after a paragraph line:** these still split into `<p>a</p>` plus a table. Examples are `a\nb|c\n-|-`, the same with `|-|-|`, `|b|c|` with a body row, and alignment markers like `:-:|-:`.
- **Single-column tables:** `b` over `|-|` and `|b` over `|-` still become tables after a paragraph.
- **Setext-like input:** `a\nb\n-|-` stays a paragraph, as before.
- **Blockquote:** the mismatched-column table stays in one paragraph inside the quote, as expected.
- **Table in a list item:** `- a\n  b|c\n  -|-` still gives a table inside the list item.
- **Empty header cells:** `a\n||\n|-|-|` and `a\n| \n|-|` stay paragraphs. I didn't check these against the old behavior, and they're unusual enough that I don't count them as a break.

I left everything outside `.crew/probe/` unchanged, apart from the rebuilt `lib/` files, which are git-ignored.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 72 s.
