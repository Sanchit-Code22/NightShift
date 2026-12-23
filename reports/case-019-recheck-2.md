# Report: case-019

Run: case-019-20261223065137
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
Fixed. `.crew/repro.mjs` now prints PASS. `npm run test:specs` shows no failures, and `npm run test:unit` passes 251 of 251. `npm run lint` is clean.

**Cause:** The GFM paragraph rule ends a paragraph at any line pair that looks like a table header plus delimiter row. It only checks the pattern, not whether the column counts match. `b|c` over `-|-|-` has 2 header columns and 3 delimiter columns, so it isn't a table. The paragraph still stopped early, which split `a` from `b|c…`.

**Fix:** I changed `Tokenizer.paragraph` in `src/Tokenizer.ts`. When the paragraph stops before something that matches the table pattern, it now calls `this.table()` on that text. If that returns nothing, the following lines are folded back into the same paragraph. Real tables still interrupt a paragraph, as in the last case of your input.

I did not run the full `npm test`.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit && npm run lint` ran as a single command with no pipe and exited 0.

## Fix
Branch crew/case-019-20261223065137, commit c68ba41a2bdb256dd2d1efff14b2294a7ca7ad5c.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f2707de6..0bcdadfe 100644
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
+      let body = cap[1];
+      // the paragraph rule stops before anything that looks like a table start;
+      // if it is not a valid table (e.g. column count mismatch) keep the lines in the paragraph
+      while (raw.charAt(raw.length - 1) !== '\n' && src.charAt(raw.length) === '\n') {
+        const next = src.slice(raw.length + 1);
+        if (!next || !this.rules.block.table.exec(next) || this.table(next)) {
+          break;
+        }
+        const more = this.rules.block.paragraph.exec(next);
+        if (!more) {
+          break;
+        }
+        raw += '\n' + more[0];
+        body += '\n' + more[1];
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

I couldn't break the fix. The failing input now gives the expected output.

- **Target input:** The paragraph, blockquote and trailing-table cases all match the expected HTML, including the blockquote's `b|c` / `-|-|-` staying in the paragraph.
- **Paragraph followed by other blocks:** Lines like `a\nb|c\n-|-|-` followed by `- x`, `# h` or `> q` keep the paragraph and then start the list, heading or blockquote.
- **Following line and CRLF:** A following plain line is absorbed into the paragraph, and the same holds with CRLF line endings.
- **Valid tables are untouched:** A valid table after a paragraph still renders, with the body row truncated to the header's column count.
- **Invalid then valid table:** An invalid table (`b|c`, `-|-|-`) followed by a valid one (`b|c`, `-|-`) gives a paragraph and then a table.
- **List items and setext headings:** Inside a list item, the invalid table stays as text. `a\nb\n---` still renders as an `h2`.
- **Test suites:** `npm run test:specs` exited 0 and the unit tests passed (2029 of 2029).

I only added `.crew/probe/p.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 104 s.
