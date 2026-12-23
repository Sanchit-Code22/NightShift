# Report: case-014

Run: case-014-20261223162817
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
The repro now passes (exit 0). The spec suite (2051 tests) and the unit tests (276) pass, and lint is clean.

**Cause:** the fence indent-stripping code in `src/Tokenizer.ts` had three faults:
- **Tilde fences:** the opening-indent regex `indentCodeCompensation` in `src/rules.ts` only matched backtick fences, so `~~~` fences never had their indent removed.
- **Non-ASCII whitespace:** the regex used `\s`, which also counts characters like NBSP and EM SPACE as indentation. Only spaces and tabs are indentation, so those characters were stripped when they should have stayed.
- **Tabs:** a leading tab counted as one character instead of advancing to the next 4-column tab stop.

**Fix:**
- `src/rules.ts`: the regex now matches `` ``` `` or `~~~` after plain spaces (`^( +)(?:```|~~~)`).
- `src/Tokenizer.ts`: `indentCodeCompensation` now strips up to the fence's indent in columns, counting only spaces and tabs. A tab that straddles the limit leaves the remaining columns as spaces, so `\tx` under a 2-space fence becomes `  x`.
- Inside a blockquote the column count starts at 2, because `> ` takes the first two columns. That keeps the existing `> \tx` case rendering as `x`.

I changed no test files and did not edit `lib/`.

## Fix
Branch crew/case-014-20261223162817, commit ecae1dae9d6679642123453679352c223a310c54.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index f9d134eb..49e669d7 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -81,28 +81,36 @@ function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, ra
   };
 }
 
-function indentCodeCompensation(raw: string, text: string, rules: Rules) {
+function indentCodeCompensation(raw: string, text: string, rules: Rules, startColumn = 0) {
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
+      // Only spaces and tabs are indentation; other whitespace is content.
+      let i = 0;
+      let column = startColumn;
+      while (column - startColumn < indentToCode && i < node.length) {
+        const ch = node[i];
+        if (ch === ' ') {
+          column++;
+        } else if (ch === '\t') {
+          column += 4 - (column % 4);
+        } else {
+          break;
+        }
+        i++;
       }
 
-      const [indentInNode] = matchIndentInNode;
-
-      // Up to the fence's own indentation is removed from each line, so a line
-      // indented less than the fence loses whatever indentation it has.
-      return node.slice(Math.min(indentInNode.length, indentToCode.length));
+      // A tab straddling the limit leaves its remaining columns as spaces.
+      const overshoot = column - startColumn - indentToCode;
+      return (overshoot > 0 ? ' '.repeat(overshoot) : '') + node.slice(i);
     })
     .join('\n');
 }
@@ -186,7 +194,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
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
Verdict: HOLDS

The fix holds. I couldn't break it, and the spec suite (`npm run test:specs`) and unit tests (`npm run test:unit`) pass. The unit run shows 2051 tests, all passing.

I built with `npm run build:esbuild`. I read the expected output as ending at `unclosed\nless\n`, so I treated the trailing `` ``` `` in the input as the report's code-fence delimiter. The input including that line gives `unclosed\nless\n\n```\n` inside the code block. That is correct, because a `~~~~` fence is never closed by a backtick fence.

With the reported input minus that line, the output is character-for-character equal to the expected output. The probes also covered these new inputs:
- **Indentation:** fences indented 0 to 3 spaces, with content lines indented less than, equal to and more than the fence.
- **Tabs:** tab-indented content at several columns.
- **Blockquotes:** fences inside single and nested blockquotes, with and without an extra space after `>`.
- **Lists:** fences inside bullet and ordered list items.
- **Fence forms:** fences with an info string, unclosed fences at end of input, and fences with blank lines inside.
- **Line endings and spaces:** CRLF line endings and a non-breaking space in the content.
- **Options:** `gfm:false` and `pedantic:true`. With `gfm:false` the output was unchanged. With `pedantic:true` the fence is not parsed as a code block, as before.

One output looks odd: `-   ```\n    a\n   b\n    ```` gives `a\n   b`. It involves list-item indentation, not the code-fence indent stripping the fix touches. I didn't compare it with the original code, so I can't say whether it was already like that.

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. I changed no other files. The rebuild rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 282 s.
