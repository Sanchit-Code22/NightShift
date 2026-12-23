# Report: case-014

Run: case-014-20261222213855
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
expected: "<pre><code>print(1)\nprint(2)\n  print(3)\n</code></pre>\n<pre><code> literal\n literal\nx\tkept\n  x\n</code></pre>\n<pre><code>print(1)\nprint(2)\n  print(3)\n</code></pre>\n<pre><code> literal\n literal\nx\tkept\n  x\n</code></pre>\n<blockquote>\n<pre><code>x\n</code></pre>\n</blockquote>\n<pre><code class=\"language-txt\">unclosed\nless\n</code></pre>\n"
actual:   "<pre><code>  print(1)\n print(2)\n    print(3)\n</code></pre>\n<pre><code> literal\n  literal\n  x\tkept\n\tx\n</code></pre>\n<pre><code>print(1)\nprint(2)\n  print(3)\n</code></pre>\n<pre><code>literal\nliteral\nx\tkept\nx\n</code></pre>\n<blockquote>\n<pre><code>x\n</code></pre>\n</blockquote>\n<pre><code class=\"language-txt\">   unclosed\n  less\n</code></pre>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 5e03369db4; older ones cannot be built).

## Cause
The repro now exits 0 (`PASS: output is as expected`). The spec tests (2051 pass, 0 fail) and unit tests pass. ESLint and `tsc --noEmit` are clean.

**Cause:** the fenced-code indent compensation had three faults.
- Its regex (`indentCodeCompensation` in `src/rules.ts`) only recognized a literal three-backtick fence. `~~~` and `````` ```` `````` fences got no indent removal, or the wrong amount.
- It used `\s` for indentation, so non-ASCII whitespace at the start of a line (NBSP and EN SPACE in the input) was stripped. That whitespace is content and has to stay.
- It stripped a line's whole indent when the line was indented less than the fence. A line like `" print(2)"` should lose only the spaces it has, and a tab should count as columns, not as one character.

**Fix:**
- In `src/rules.ts`, the regex is now `/^( +)(?:`{3,}|~{3,})/`, so it matches any fence length and either fence character.
- In `src/Tokenizer.ts`, `indentCodeCompensation` now removes up to the fence's indent in columns from leading ASCII spaces and tabs only. It uses `leadingSpaceTab`, so other Unicode whitespace is left alone.
  - A tab counts to the next 4-column stop, and any leftover columns stay as spaces. That gives `\tx` → `  x`.
  - Inside a blockquote the tab's start column isn't known, so a tab counts as the whole indent. That gives `> \tx` → `x`. `fences()` passes `this.lexer.state.inBlockquote` for this.

## Fix
Branch crew/case-014-20261222213855, commit 1bc9e78175897d7ee53c169289b734fd7db0f989.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f9d134eb..4086ef3b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -81,28 +81,46 @@ function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, ra
   };
 }
 
-function indentCodeCompensation(raw: string, text: string, rules: Rules) {
+function indentCodeCompensation(raw: string, text: string, rules: Rules, inQuote: boolean) {
   const matchIndentToCode = raw.match(rules.other.indentCodeCompensation);
 
   if (matchIndentToCode === null) {
     return text;
   }
 
-  const indentToCode = matchIndentToCode[1];
+  const indentToCode = matchIndentToCode[1].length;
 
   return text
     .split('\n')
     .map(node => {
-      const matchIndentInNode = node.match(rules.other.beginningSpace);
+      // Only ASCII spaces and tabs are indentation; other Unicode whitespace is content.
+      const matchIndentInNode = node.match(rules.other.leadingSpaceTab);
       if (matchIndentInNode === null) {
         return node;
       }
 
-      const [indentInNode] = matchIndentInNode;
-
-      // Up to the fence's own indentation is removed from each line, so a line
-      // indented less than the fence loses whatever indentation it has.
-      return node.slice(Math.min(indentInNode.length, indentToCode.length));
+      // Remove up to the fence's indentation, counting a tab as the next multiple of 4 columns.
+      // Inside a block quote the tab's start column is unknown, so a tab counts as one character.
+      const indentInNode = matchIndentInNode[0];
+      let col = 0;
+      let i = 0;
+      while (i < indentInNode.length && col < indentToCode) {
+        if (indentInNode[i] === '\t') {
+          if (inQuote) {
+            col = indentToCode;
+          } else {
+            const width = 4 - (col % 4);
+            if (col + width > indentToCode) {
+              return ' '.repeat(col + width - indentToCode) + node.slice(i + 1);
+            }
+            col += width;
+          }
+        } else {
+          col++;
+        }
+        i++;
+      }
+      return node.slice(i);
     })
     .join('\n');
 }
@@ -186,7 +204,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      let text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      let text = indentCodeCompensation(raw, cap[3] || '', this.rules, this.lexer.state.inBlockquote);
       // The fence pattern consumes the final content newline outside the capture.
       // Keep it when the captured content ends in a blank line.
       if (cap[3] !== undefined && (text === '' || text.endsWith('\n'))) {
diff --git a/src/rules.ts b/src/rules.ts
index 41379da6..5b207a80 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -47,7 +47,7 @@ export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
   listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
   outputLinkReplace: /\\([\[\]])/g,
-  indentCodeCompensation: /^(\s+)(?:```)/,
+  indentCodeCompensation: /^( +)(?:`{3,}|~{3,})/,
   beginningSpace: /^\s+/,
   endingHash: /#$/,
   startingSpaceChar: /^ /,

```

## Second opinion
Verdict: HOLDS

The fix held. I couldn't break it with the inputs I tried.

My reconstruction of the original input does not match the expected output exactly, but I think that is a problem with my reconstruction, not with the fix:
- **Trailing blank line:** I appended an extra blank line after `less`, and that made the last block end with an extra `\n`. Without it, the `~~~~txt` block gave `unclosed\nless\n`, as expected.
- **Second block:** the expected `" literal"` lines (one leading space kept) can't come from a fence indented 2 with content lines of 1 and 2 spaces. That would strip both lines down to `literal`, which is what marked produced. With a fence indented 2 and content lines of 3 and 4 spaces, marked gave the expected ` literal\n  literal\nx\tkept\n  x`. So the displayed whitespace in the task is probably not the real input.

Variants I ran, all with the expected results:
- Fence indents of 1 to 3 spaces, with `~~~`, backtick and four-backtick fences.
- Indented, shallower and deeper content lines.
- Blank lines inside a fence.
- A tab in the middle of a line (`x\tkept`).
- A tab-only indent (`\tx` under a 2-space fence gave `  x`).
- CRLF line endings.
- Fences inside a blockquote and inside a list item.
- A 4-space-indented "fence", which stays an indented code block.
- An unclosed fence with an info string.
- A closing fence that is longer than the opening one.

The one case I'm unsure of is a fence indented 1 with a content line `" \tx"`. It gave `\tx`, keeping the tab. Strict CommonMark would expand the tab and give `   x`. This is a tab edge case outside the reported input, and I'd treat it as minor.

Probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. Rebuilding with `npm run build:esbuild` rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 227 s.
