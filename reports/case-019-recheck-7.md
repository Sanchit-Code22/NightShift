# Report: case-019

Run: case-019-20261223150616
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
The repro now passes, and the spec tests (2029) and unit tests (251) all pass. `npm run lint` finished with no output.

**Cause:** In GFM mode, the paragraph regex stops before any line that looks like a table header followed by a delimiter row. The check is purely textual. `b|c` followed by `-|-|-` has 2 header columns and 3 delimiter columns. The paragraph still stopped there, then `table()` rejected the pair, and the text was split into separate paragraphs.

**Fix:** `Tokenizer.paragraph` in `src/Tokenizer.ts` now checks what follows the stopping point. If it matches the table regex but `table()` rejects it, the paragraph absorbs that line and continues. Valid tables still interrupt a paragraph, as in the last case of your input. Non-GFM modes are unaffected, because their table rule is a no-op.

I didn't add a spec test for this case, since you asked me not to change test files. I also didn't run the full `npm test`.

I fixed the bug, and `npm run build:esbuild && npm run test:specs && npm run test:unit && npm run lint` now exits 0. That run chains the build, the spec tests, the unit tests and lint.

The earlier spec failures came from my first version of the change. It called `.test` on the table rule, and when GFM is off that rule has no `.test` method. I switched it to `.exec`, and the failures stopped.

I ran `.crew/repro.mjs` after the `.exec` fix and it printed `PASS: output is as expected`. I didn't re-run it in this last chained run.

The fix is still the one in my earlier answer, in `Tokenizer.paragraph` in `src/Tokenizer.ts`.

## Fix
Branch crew/case-019-20261223150616, commit d67e86e0a27ec7f47b8f530eec8b62aef6b96ff8.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f2707de6..ffe5d1e9 100644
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
+      // the paragraph regex stops before anything that looks like a table;
+      // if it is not a valid table (e.g. column count mismatch) it continues the paragraph
+      while (src.charAt(raw.length) === '\n') {
+        const rest = src.substring(raw.length + 1);
+        if (!this.rules.block.table.exec(rest) || this.table(rest)) {
+          break;
+        }
+        const next = this.rules.block.paragraph.exec(rest);
+        if (!next) {
+          break;
+        }
+        raw += '\n' + next[0];
+        body += '\n' + next[1];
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

The fix holds. The reported input now gives the expected output, and I couldn't break it with new inputs. I checked the output of two probe scripts, `.crew/probe/p.mjs` and `.crew/probe/q.mjs`, after `npm run build:esbuild`.

- **Reported input:** it matches the expected HTML exactly. The two mismatched-column cases and the blockquote case stay as single paragraphs. The final `b|c / -|-` case gives `<p>a</p>` plus a header-only table.
- **Mismatched column counts:** `b|c` over `-|-|-` stays one paragraph, including when followed by row lines, plain text, a list or a heading. Followed by `1|2|3`, the whole block is one paragraph.
- **Matching tables after a paragraph line:** these still split into `<p>a</p>` plus a table, with or without rows. This covers `-|-`, `:-|-:` (alignments kept), the `|-|-|` and `|-|-` forms, and a trailing `|` on the delimiter row (`-|-|`).
- **Single-column tables:** `a\n|b|\n|-|` and `a\nb\n|-|` still give a paragraph plus a one-column table.
- **Inputs that used to work:** a multi-line paragraph before a table (`x\ny\nb|c\n-|-\n1|2`) still gives `<p>x\ny</p>` plus the table. A table inside a blockquote still works. A plain setext heading (`a\nb\n---`) still gives `<h2>`. `a\nb\n-|-` stays a paragraph. A standalone table preceded by a blank line is unchanged.
- **List item:** a table inside a list item renders as `<li>l\np<table>…`, with no newline before the table. It is the same HTML once whitespace between tags is ignored.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 120 s.
