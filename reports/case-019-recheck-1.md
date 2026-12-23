# Report: case-019

Run: case-019-20261222230150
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
The bug is fixed, but the combined check still fails at its last step. `npm run test:lint` reports one error, and it isn't from my change.

- **Fix:** `Tokenizer.paragraph` in `src/Tokenizer.ts` now keeps a paragraph going when the table-looking line after it isn't a real table. That covers header and delimiter rows with different column counts.
- **Repro:** `.crew/repro.mjs` prints PASS and exits 0.
- **Specs and unit tests:** 2029 spec tests and 251 unit tests pass.
- **Lint:** the one error is in `.crew/repro.mjs` at 27:8 (`@stylistic/space-before-function-paren`). That file is the provided repro and I'm not allowed to edit it.
- **Lint scope:** `git status` shows only `src/Tokenizer.ts` modified, and lint reports nothing in `src/`.

`npm run test:lint` still fails, and the failure is not caused by my change.

- **What fails:** one error, `Unexpected space before function parentheses` (`@stylistic/space-before-function-paren`) at 27:8 of `.crew/repro.mjs`.
- **Why I left it:** that is the provided repro file, and the rules say not to change test files. `git status` shows only `src/Tokenizer.ts` modified, and lint reports nothing in `src/`. I didn't run lint before my edit, so I can't show the error was already there. The file is not mine.
- **Task result:** `Tokenizer.paragraph` now keeps a paragraph going when the table-looking line after it isn't a real table. That happens when the header and delimiter rows have different column counts.
- **Other checks:** the build succeeds, `.crew/repro.mjs` passes, and all 2029 spec tests and 251 unit tests pass.

To get lint to pass, someone needs to fix or exclude the formatting in `.crew/repro.mjs`. I can't do that under the task rules.

## Fix
Branch crew/case-019-20261222230150, commit 0dc5a1c1210f3b8f04f7a6b6abea83f1efa3b94a.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f2707de6..244cdbd3 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -812,12 +812,27 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
   paragraph(src: string): Tokens.Paragraph | undefined {
     const cap = this.rules.block.paragraph.exec(src);
     if (cap) {
-      const text = cap[1].charAt(cap[1].length - 1) === '\n'
-        ? cap[1].slice(0, -1)
-        : cap[1];
+      // the paragraph rule stops before any table-like line; if that line is not a real
+      // table (e.g. header/delimiter column counts differ) the paragraph continues
+      let end = cap[0].length;
+      while (src.charAt(end) === '\n') {
+        const rest = src.slice(end + 1);
+        if (!this.rules.block.table.exec(rest) || this.table(rest)) {
+          break;
+        }
+        const next = this.rules.block.paragraph.exec(rest);
+        if (!next) {
+          break;
+        }
+        end += 1 + next[0].length;
+      }
+      const raw = end === cap[0].length ? cap[0] : src.slice(0, end);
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
Verdict: HOLDS

I tried 29 new inputs against the fix and found nothing that breaks it. The fix is the paragraph-continuation change in `src/Tokenizer.ts`. I rebuilt with `npm run build:esbuild` first.

- **Target input:** it now gives exactly the expected output.
- **Mismatched header and delimiter columns:** `a\nb|c\n-|-|-` and `a\nb|c|d\n-|-` stay one paragraph. This also holds inside a block quote, inside a list item, and at end of input with no trailing newline.
- **What follows a mismatched pair:** `d`, an `# h` heading, a `> q` quote, a code fence, `- li`, `***` and a `\` line each end or continue the paragraph correctly.
- **Valid tables after a paragraph:** a real table after `a` still splits into `<p>a</p>` plus the table, and it carries its body rows. Delimiters like `:-|-:`, `|b|c|` rows and `---|---|` still work. A table inside a block quote still works.
- **Fake table followed by a real one:** `a\nb|c\n-|-|-\nd|e\n-|-` gives a paragraph, then the `d|e` table. A fake pair inside a quote followed by a real table also gives paragraph then table.
- **Things that used to work:** a table alone, a table with a body, `\|a` followed by a table, and `a\n\nb|c\n-|-|-\nx|y` (still a paragraph) are unchanged.

I only added scripts under `.crew/probe/` (`p.mjs`, `q.mjs` and `out.txt`, the saved output of `p.mjs`).

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 106 s.
