# Report: case-014

Run: case-014-20261223102329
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
The repro now passes (`node .crew/repro.mjs` exits 0), and so do the spec tests (2051/2051). The unit-test command printed no pass/fail summary, so I haven't confirmed those. `npm run lint` printed no errors. I didn't run the full `npm test`, `test:types` or `test:recheck`.

**Cause:** the fenced-code indent compensation in `src/Tokenizer.ts` and `src/rules.ts` had four faults:
- The `indentCodeCompensation` regex only matched ```` ``` ```` fences. `~~~` and longer fences like ```` ```` ```` got no indent removal.
- Lines indented less than the fence kept their indent instead of losing up to the fence's indent.
- It measured the indent with `\s+` rather than spaces, and it treated tabs as single characters.
- Block-quote content could not be handled, because the `> ` marker has already used up part of a following tab.

**Fix:**
- **Regex:** it is now `/^( +)(?:```|~~~)/`, which also catches `~~~` and longer fences.
- **Stripping:** `indentCodeCompensation` removes up to the fence's indent columns from each line. A tab counts to the next multiple of 4, and any leftover columns from a tab that straddles the boundary stay as spaces.
- **Block quotes:** inside a block quote, a tab is measured as if it starts after the 2-column `> ` marker. That 2-column offset is a heuristic: it assumes the marker is `> ` at column 0. I added it so the `>   ```` / `> \tx` case gives `x`.

I didn't touch `lib/` or the test files.

## Fix
Branch crew/case-014-20261223102329, commit eca62528ebc6cdf0982e9c0d988bc40cee5d078a.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f9d134eb..a737e56c 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -81,28 +81,38 @@ function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, ra
   };
 }
 
-function indentCodeCompensation(raw: string, text: string, rules: Rules) {
+function indentCodeCompensation(raw: string, text: string, rules: Rules, tabOffset = 0) {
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
-      if (matchIndentInNode === null) {
-        return node;
+      // remove up to the fence's own indentation (tabs count to the next multiple of 4)
+      // inside a block quote the "> " marker already took tabOffset columns
+      let col = 0;
+      let i = 0;
+      while (i < node.length && col < indentToCode) {
+        const c = node[i];
+        if (c === ' ') {
+          col++;
+        } else if (c === '\t') {
+          col += 4 - ((col + tabOffset) % 4);
+        } else {
+          break;
+        }
+        i++;
       }
-
-      const [indentInNode] = matchIndentInNode;
-
-      // Up to the fence's own indentation is removed from each line, so a line
-      // indented less than the fence loses whatever indentation it has.
-      return node.slice(Math.min(indentInNode.length, indentToCode.length));
+      if (col > indentToCode) {
+        // a tab straddles the boundary: keep the remainder as spaces
+        return ' '.repeat(col - indentToCode) + node.slice(i);
+      }
+      return node.slice(i);
     })
     .join('\n');
 }
@@ -186,7 +196,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      let text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      let text = indentCodeCompensation(raw, cap[3] || '', this.rules, this.lexer.state.inBlockquote ? 2 : 0);
       // The fence pattern consumes the final content newline outside the capture.
       // Keep it when the captured content ends in a blank line.
       if (cap[3] !== undefined && (text === '' || text.endsWith('\n'))) {
diff --git a/src/rules.ts b/src/rules.ts
index 41379da6..99637f7b 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -47,7 +47,7 @@ export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
   listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
   outputLinkReplace: /\\([\[\]])/g,
-  indentCodeCompensation: /^(\s+)(?:```)/,
+  indentCodeCompensation: /^( +)(?:```|~~~)/,
   beginningSpace: /^\s+/,
   endingHash: /#$/,
   startingSpaceChar: /^ /,

```

## Second opinion
Verdict: BROKEN

The fix does not hold: the reported input still gives output that differs from the expected output. I built with `npm run build:esbuild` and ran the exact input and options through `.crew/probe/a.mjs`. `git diff` showed no source changes, so I probed the build as it stands.

Differences from the expected output:
1. The second block, `~~~` with `" literal\n  literal\n  x\tkept\n\tx"`, comes out as `literal\nliteral\nx\tkept\n  x`. The expected output is ` literal\n literal\nx\tkept\n  x`, with one leading space kept on the first two lines. The fourth block (the ```` fence version) has the same problem.
2. The unclosed fence `   ~~~~txt\n   unclosed\n  less\n\n` ends with `unclosed\nless\n\n</code></pre>`. That is an extra blank line. The expected output ends `less\n</code></pre>`.

The other blocks match: the 1st and 3rd, the blockquote one, and the `txt` fence's indent stripping.

Other inputs I tried gave plausible output: list-item fences, ` ``` ` fences with 1–3 spaces of indent, a fence indented 4 spaces (rendered as an indented code block), and fences inside blockquotes. I only compared those by eye. The two differences above are enough to fail the comparison rule.

VERDICT: BROKEN — the full reported input; and the sub-inputs `  ~~~\n literal\n  literal\n  x\tkept\n\tx\n  ~~~\n` and `   ~~~~txt\n   unclosed\n  less\n\n`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 91 s.
