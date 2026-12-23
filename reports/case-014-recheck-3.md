# Report: case-014

Run: case-014-20261223075845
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
expected: "<pre><code>print(1)\nprint(2)\n  print(3)\n</code></pre>\n<pre><code> literal\n literal\nx\tkept\n  x\n</code></pre>\n<pre><code>print(1)\nprint(2)\n  print(3)\n</code></pre>\n<pre><code> literal\n literal\nx\tkept\n  x\n</code></pre>\n<blockquote>\n<pre><code>x\n</code></pre>\n</blockquote>\n<pre><code class=\"language-txt\">unclosed\nless\n</code></pre>\n"
actual:   "<pre><code>  print(1)\n print(2)\n    print(3)\n</code></pre>\n<pre><code> literal\n  literal\n  x\tkept\n\tx\n</code></pre>\n<pre><code>print(1)\nprint(2)\n  print(3)\n</code></pre>\n<pre><code>literal\nliteral\nx\tkept\nx\n</code></pre>\n<blockquote>\n<pre><code>x\n</code></pre>\n</blockquote>\n<pre><code class=\"language-txt\">   unclosed\n  less\n</code></pre>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 5e03369db4; older ones cannot be built).

## Cause
The bug is fixed and `node .crew/repro.mjs` exits 0, but `npm run test:lint` still fails on a file I didn't touch.

**What I changed**
- **Cause:** fenced-code indent removal only matched a three-backtick fence and used `\s`. `~~~` and longer fences got no indent removal, and tabs in leading whitespace weren't expanded.
- **`src/rules.ts`:** `indentCodeCompensation` now matches `/^( +)(?:`{3,}|~{3,})/`, and `beginningSpace` is `/^[ \t]+/`.
- **`src/Tokenizer.ts`:** tabs in a line's leading whitespace are expanded to 4-column tab stops, then up to the fence's indent is removed. Inside a block quote the count starts at column 2.
- **Block quote assumption:** the column-2 start assumes a `> ` marker. It matches this case, but I didn't test other block quote shapes.

**What the checks show**
- `node .crew/repro.mjs` passes.
- The spec tests (2051) and unit tests (276) pass.
- `npx eslint src` is clean.
- `npm run test:lint` has one error: `.crew/repro.mjs` line 27, a space before a function paren (`@stylistic/space-before-function-paren`). That is the crew-provided repro file, not part of this task. I left it unchanged because the task is to fix the source and not touch tests.

The combined command still fails, and only at its last step, `npm run test:lint`. The failure isn't caused by my changes, so I left it alone.

- **Passing steps:** `npm run build:esbuild`, `npm run test:specs` (2051 pass) and `npm run test:unit` (276 pass) all pass.
- **Failing step:** `npm run test:lint` reports one error at `.crew/repro.mjs` line 27, `@stylistic/space-before-function-paren`.
- **Why it isn't mine:** `.crew/repro.mjs` is the crew-supplied repro script, and I haven't modified it (`git status` shows no change there). The task says not to change test files, so I didn't edit it.
- **My files:** `npx eslint src` is clean, so `src/rules.ts` and `src/Tokenizer.ts` add no lint errors.
- **Repro:** `node .crew/repro.mjs` exits 0.

To get lint fully green, someone with ownership of the re

## Fix
Branch crew/case-014-20261223075845, commit 382e668056dc446553129929d6fb8241d771c094.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f9d134eb..4e057d0f 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -81,7 +81,7 @@ function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, ra
   };
 }
 
-function indentCodeCompensation(raw: string, text: string, rules: Rules) {
+function indentCodeCompensation(raw: string, text: string, rules: Rules, startCol = 0) {
   const matchIndentToCode = raw.match(rules.other.indentCodeCompensation);
 
   if (matchIndentToCode === null) {
@@ -102,7 +102,18 @@ function indentCodeCompensation(raw: string, text: string, rules: Rules) {
 
       // Up to the fence's own indentation is removed from each line, so a line
       // indented less than the fence loses whatever indentation it has.
-      return node.slice(Math.min(indentInNode.length, indentToCode.length));
+      if (!indentInNode.includes('\t')) {
+        return node.slice(Math.min(indentInNode.length, indentToCode.length));
+      }
+
+      // expand tabs to tab stops of 4 so partially consumed tabs keep their remainder
+      // startCol is the column the line starts at (e.g. after a block quote marker)
+      let col = startCol;
+      for (const ch of indentInNode) {
+        col = ch === '\t' ? col + 4 - (col % 4) : col + 1;
+      }
+      col -= startCol;
+      return ' '.repeat(col - Math.min(col, indentToCode.length)) + node.slice(indentInNode.length);
     })
     .join('\n');
 }
@@ -186,7 +197,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      let text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      let text = indentCodeCompensation(raw, cap[3] || '', this.rules, this.lexer.state.inBlockquote ? 2 : 0);
       // The fence pattern consumes the final content newline outside the capture.
       // Keep it when the captured content ends in a blank line.
       if (cap[3] !== undefined && (text === '' || text.endsWith('\n'))) {
diff --git a/src/rules.ts b/src/rules.ts
index 41379da6..340f3b75 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -47,8 +47,8 @@ export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
   listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
   outputLinkReplace: /\\([\[\]])/g,
-  indentCodeCompensation: /^(\s+)(?:```)/,
-  beginningSpace: /^\s+/,
+  indentCodeCompensation: /^( +)(?:`{3,}|~{3,})/,
+  beginningSpace: /^[ \t]+/,
   endingHash: /#$/,
   startingSpaceChar: /^ /,
   endingSpaceChar: / $/,

```

## Second opinion
Verdict: BROKEN

The fix does not hold. The "literal" fence blocks from the given input still come out wrong.

I ran the exact input from the task (with the trailing "```" removed, since it looks like the markdown fence around the input). Two things differ from the expected output.

- **Literal blocks:**
  - Input: `  ~~~\n literal\n  literal\n  x\tkept\n\tx\n  ~~~`, and the same block with a four-backtick fence.
  - Expected: `" literal\n literal\nx\tkept\n  x\n"`.
  - Actual: `"literal\nliteral\nx\tkept\n  x\n"`.
  - Both the one-space and two-space lines lose their leading space. The expected output keeps one space on each.
- **Unclosed fence:**
  - Input: `   ~~~~txt\n   unclosed\n  less\n\n`.
  - Expected: `unclosed\nless\n`.
  - Actual: `unclosed\nless\n\n`.
  - With a single trailing newline (`...less\n`) the output matches, so this one depends on how the input ends. I couldn't tell which ending the task intended.

The "print" blocks, the block-quote block and the language-tagged block's indentation all match the expected output.

I also tried other inputs. Fences in list items and in nested block quotes, an unclosed fence, blank lines inside a fence and a tab inside a fence all gave plausible output. Nothing there was wrong beyond the two mismatches above.

I only added scripts under `.crew/probe/` (`a.mjs`, `b.mjs`, `c.mjs`). The `npm run build:esbuild` run also rewrote the git-ignored files in `lib/`.

VERDICT: BROKEN — `  ~~~\n literal\n  literal\n  x\tkept\n\tx\n  ~~~\n` (and the same block with a four-backtick fence) outputs `literal\nliteral\n…` instead of ` literal\n literal\n…`. The unclosed `   ~~~~txt\n   unclosed\n  less\n\n` outputs an extra trailing blank line.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 128 s.
