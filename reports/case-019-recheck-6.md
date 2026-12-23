# Report: case-019

Run: case-019-20261223132850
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
Fixed. The repro passes, and all spec tests (2029) and unit tests (251) pass. Lint is clean.

**Cause:** The GFM paragraph rule stops a paragraph before any line pair that looks like a table (a header line followed by a delimiter line). `Tokenizer.table()` then rejects the pair when the column counts differ, for example `b|c` against `-|-|-`. The leftover lines became a second paragraph instead of continuing the first.

**Fix:** In `src/Lexer.ts`, after a paragraph is tokenized, I check whether the remaining source starts with something matching the table rule. If it does, I set the existing `lastParagraphClipped` flag. If the table is then rejected, the next paragraph merges into the previous one. A real table still becomes a table token, because the flag only affects the paragraph branch.

I didn't run `test:types` or the other `npm test` scripts.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit && npm run lint` passed with exit 0, run on its own with no pipe. Earlier unpiped runs had failed, but only because of my first two attempts at the fix, which are now corrected. The repro (`node .crew/repro.mjs`) also passes. The spec and unit counts come from the earlier piped run (2029 and 251 passing, 0 failing); this last run was exit-code only.

**Cause:** the GFM paragraph rule ends a paragraph before any line pair that looks like a table. `table()` then rejected the pair when the header and delimiter column counts differed, so the leftover lines became a separate paragraph.

**Fix:** in `src/Lexer.ts`, after a paragraph is tokenized, the lexer checks whether the remaining source starts with something matching the table rule. If it does, the lexer sets `lastParagraphClipped`, so the next paragraph merges into the previous one if `table()` rejects the pair. A valid table still becomes a table token. I didn't run `test:types`.

## Fix
Branch crew/case-019-20261223132850, commit 9f1f548fddeb95598973a612d72895b2afca27b1.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 67767a4c..8d279d0a 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -288,6 +288,11 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
         }
         lastParagraphClipped = cutSrc.length !== src.length;
         src = src.substring(token.raw.length);
+        // the paragraph rule stops before anything that looks like a table; if the tokenizer
+        // rejects it (e.g. column count mismatch) it must continue this paragraph
+        if (!lastParagraphClipped && src && this.tokenizer.rules.block.table.exec(src.charCodeAt(0) === 10 ? src.substring(1) : src)) {
+          lastParagraphClipped = true;
+        }
         continue;
       }
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The given input produces the expected output. I ran it through `new Marked({silent:true})` after `npm run build:esbuild`.

I also tried these variants, and each gave the expected output:
- **Valid tables, with and without a leading paragraph:** `a`, then `b|c`, `-|-`, `1|2` gives a paragraph followed by a table with a body. The same holds with edge pipes (`|b|c|`) and with `:-:|-:` alignment.
- **Header and delimiter cell counts that differ:** `b|c` with `-|-|-` and `b|c|d` with `-|-` both stay paragraphs, as they should.
- **Trailing pipe on the delimiter row:** `b|c` with `-|-|` gives a table.
- **Single-column delimiter:** `a`, `|`, `|-|` stays a paragraph.
- **Tables inside lists:** a table inside a list item works.
- **A paragraph line directly above `x`, `|a|`, `|-|`, `|1|`:** this gives `<p>x</p>` followed by a table.
- **Lines without any pipe:** `a`, `b`, `-|-` stays a paragraph.

The only thing I could not check is whether `src/` changed. `git diff HEAD -- src` printed nothing, so the fix is either already committed or sits somewhere I didn't diff. The probe script is `.crew/probe/t.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 215 s.
