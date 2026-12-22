# Report: case-014

Run: case-014-20261222180913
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
The bug is fixed. `node .crew/repro.mjs` passes, as do the spec tests (2051), the unit tests (276), ESLint and `tsc`.

**Cause**
- Fence indentation was only removed for backtick fences, so indented `~~~` fences kept it.
- The patterns used `\s`, so non-breaking and em spaces at the start of code lines were stripped as if they were indentation. They are content.

**Fix**
- **`src/rules.ts`:** the indentation pattern now matches both `` ``` `` and `~~~`, and counts only ordinary spaces. I removed the `beginningSpace` rule, which was no longer used.
- **`src/Tokenizer.ts`:** only spaces and tabs are removed, up to the fence's indentation. A partly removed tab leaves the remaining columns as spaces.
- **`src/helpers.ts`:** the tab fix exposed a related problem in block quotes, where `> \tx` in an indented fence became `  x` instead of `x`. The block quote code now measures that tab from its real column in the line.

**Limitation:** the block quote code still doesn't track tab columns when the quote is inside a list item, or after a list item within the quote. A tab in an indented fence there could come out with the wrong number of spaces.

I didn't add a spec test, since you asked me not to change test files. `lib/` was rebuilt for testing, and only the three `src/` files show as changed. Nothing is committed.

The full chain (`npm run build:esbuild && npm run test:specs && npm run test:unit && npx eslint src && npx tsc`) exited 0 when run on its own, which confirms the results reported above.

## Fix
Branch crew/case-014-20261222180913, commit 3f27743a567d0777d9a18e90b1571eda31e0722f.
Changed files: src/Tokenizer.ts, src/helpers.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f9d134eb..1d9030d0 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -88,21 +88,21 @@ function indentCodeCompensation(raw: string, text: string, rules: Rules) {
     return text;
   }
 
-  const indentToCode = matchIndentToCode[1];
+  const fenceIndent = matchIndentToCode[1].length;
 
   return text
     .split('\n')
     .map(node => {
-      const matchIndentInNode = node.match(rules.other.beginningSpace);
-      if (matchIndentInNode === null) {
-        return node;
-      }
-
-      const [indentInNode] = matchIndentInNode;
-
       // Up to the fence's own indentation is removed from each line, so a line
       // indented less than the fence loses whatever indentation it has.
-      return node.slice(Math.min(indentInNode.length, indentToCode.length));
+      // Only spaces and tabs count, and a partly removed tab leaves spaces.
+      let i = 0;
+      let col = 0;
+      while (col < fenceIndent && (node[i] === ' ' || node[i] === '\t')) {
+        col += node[i] === '\t' ? 4 - (col % 4) : 1;
+        i++;
+      }
+      return ' '.repeat(Math.max(col - fenceIndent, 0)) + node.slice(i);
     })
     .join('\n');
 }
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..c3a43322 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -334,13 +334,13 @@ export function expandTabs(line: string, indent = 0) {
  * the item's columns and the fences inside it are not tracked here.
  */
 export function expandBlockquoteTabs(lines: string[]) {
-  let fence: { marker: string, depth: number } | undefined;
+  let fence: { marker: string, depth: number, indent: number } | undefined;
   let inListItem = false;
   return lines.map((line) => {
     if (inListItem) {
       return line;
     }
-    const { depth, expanded, keptIndent, content } = splitBlockquoteLine(line, fence?.depth ?? Infinity);
+    const { depth, expanded, keptIndent, content } = splitBlockquoteLine(line, fence?.depth ?? Infinity, fence?.indent);
     if (fence?.depth !== depth) {
       fence = undefined;
     }
@@ -356,9 +356,9 @@ export function expandBlockquoteTabs(lines: string[]) {
     if (inListItem) {
       return line;
     }
-    const open = other.blockquoteFenceOpen.exec(content)?.[1];
+    const open = other.blockquoteFenceOpen.exec(content);
     if (open) {
-      fence = { marker: open, depth };
+      fence = { marker: open[1], depth, indent: open[0].length - open[1].length };
     }
     return expanded;
   }).join('\n');
@@ -366,10 +366,11 @@ export function expandBlockquoteTabs(lines: string[]) {
 
 /**
  * Reads the `>` markers at the start of a line. `expanded` has the tabs in them and in the
- * content's first four columns of indentation expanded, `keptIndent` only the tab that the
- * optional space after the last marker cuts into, and `content` is what follows the markers.
+ * content's first four columns of indentation expanded, `keptIndent` only the tabs that the
+ * optional space after the last marker or the fence's own indentation cuts into, and
+ * `content` is what follows the markers.
  */
-function splitBlockquoteLine(line: string, maxDepth: number) {
+function splitBlockquoteLine(line: string, maxDepth: number, fenceIndent = 0) {
   let i = 0;
   let col = 0;
   let depth = 0;
@@ -402,7 +403,7 @@ function splitBlockquoteLine(line: string, maxDepth: number) {
   while ((line[i] === ' ' || line[i] === '\t') && col < contentCol + 4) {
     const added = tabWidth(line[i], col);
     indent += ' '.repeat(added);
-    keptIndent += col < contentCol && added > 1 ? ' '.repeat(added) : line[i];
+    keptIndent += col < contentCol + fenceIndent && added > 1 ? ' '.repeat(added) : line[i];
     col += added;
     i++;
   }
diff --git a/src/rules.ts b/src/rules.ts
index 41379da6..0d82c5c0 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -47,8 +47,7 @@ export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
   listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
   outputLinkReplace: /\\([\[\]])/g,
-  indentCodeCompensation: /^(\s+)(?:```)/,
-  beginningSpace: /^\s+/,
+  indentCodeCompensation: /^( {1,3})(?:```|~~~)/,
   endingHash: /#$/,
   startingSpaceChar: /^ /,
   endingSpaceChar: / $/,

```

## Second opinion
Verdict: BROKEN

I've finished probing the fix with a comparison fuzzer and minimal repros, and here is the report: it breaks on tabs inside fenced code in blockquotes.

**What holds:** the original repro passes, as do the spec tests (2051/2051) and unit tests (276/276).

**Regression:** the inputs below were correct before commit `3f27743a` and are wrong now. Each needs an indented fence inside a `>` quote, and a content line where a tab happens to be one column wide.

| Input | Expected code content | Before the fix | Now |
|---|---|---|---|
| `">   ```\n>  \ta\n>   ```"` | `a\n` | `a\n` | `"  a\n"` |
| `">    ```\n>  \ta\n>    ```"` | `a\n` | `a\n` | `" a\n"` |
| `">   ```\n>  \t a"` | `" a\n"` | `" a\n"` | `"   a\n"` |
| `">   ```\n>  \t \t y"` (also with `>` and no space after it) | `" \t y\n"` | `" \t y\n"` | `"   \t y\n"` |

**Likely cause, from reading the code:**
- In `splitBlockquoteLine` (`src/helpers.ts`), a tab is turned into spaces only when `added > 1`. A one-column tab therefore stays a literal `\t`.
- Once the `>` prefix is stripped, that tab is measured from a new column and becomes wider (3 columns in the first row).
- The new loop in `indentCodeCompensation` then turns the leftover width into extra spaces. The old code just sliced off characters, which hid the problem.
- A likely fix is to expand any tab that starts inside the fence's indentation, including one-column tabs. I haven't tried it.

**Other mismatches:** the fuzzer compared the new build, the pre-fix build and `commonmark` on random fence inputs in quotes and lists. Its other mismatches were either unchanged from before or wrong both before and after. I only looked at the shortest example of each group, so this doesn't rule out more regressions there.

I changed no source or test files. My scripts are `.crew/probe/fuzz.mjs` and `.crew/probe/min.mjs`. The fuzzer also writes a copy of the pre-fix source to `.crew/probe/old/` and builds it to `.crew/probe/old.mjs`. Building rewrote the ignored files in `

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 155 s.
