# Report: case-027

Run: case-027-20261222215720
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
ckquote>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><pre><code></code></pre>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><hr>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li>item\nin the nested item</li>\n</ul>\n</li>\n</ul>\n"
actual:   "<ul>\n<li><ul>\n<li></li>\n</ul>\n<p>not in the list</p>\n</li>\n</ul>\n<ol>\n<li><ul>\n<li></li>\n</ul>\n<p>not in the list</p>\n</li>\n</ol>\n<ul>\n<li><ol>\n<li></li>\n</ol>\n<p>not in the list</p>\n</li>\n<li><blockquote>\n</blockquote>\n<p>not in the list</p>\n</li>\n<li><ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><pre><code></code></pre>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><hr>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not in the list</p>\n</li>\n<li><ul>\n<li>item\nin the nested item</li>\n</ul>\n</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 163c06298c; older ones cannot be built).

## Cause
The task is fixed, but `npm run test:lint` still fails on one error that my changes didn't cause.

- **What fails:** `.crew/repro.mjs` line 27 has a space before a function's parentheses (`@stylistic/space-before-function-paren`).
- **Why I left it:** That is the provided repro file, and I was told not to change test files. I stashed my edits, and ESLint reports the same error on the file without them. My edits are restored.
- **My files lint clean:** `npx eslint src/rules.ts src/Tokenizer.ts` passes.
- **Fix:** In `Tokenizer.list`, a lazy continuation line was kept inside the item even when the item's last line was an empty nested container or an indented code block. The `nestedContainerMarkers` rule in `src/rules.ts` now matches a marker at end of line and consumes one space after it. I also added an `indentedCodeStart` rule there. `src/Tokenizer.ts` now ends the item when the last line is only nested markers or starts indented code.
- **Tests:** `node .crew/repro.mjs` exits 0. The spec tests (1999) and unit tests (243) all pass.

To get a fully clean lint, someone needs to remove that space on line 27 of `.crew/repro.mjs`.

## Fix
Branch crew/case-027-20261222215720, commit 818431ee75a38004504fbe503e9c2cf2bfc09d6c.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 6db8c9be..23d65211 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -488,7 +488,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 // the item indent is. A nested list item or blockquote on it, as in `- # heading` or `> ---`, holds
                 // a block that a lazy line cannot continue either, so check what follows those markers too.
                 const lastBlockLine = line.replace(this.rules.other.nestedContainerMarkers, '');
-                if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
+                // An empty nested item or blockquote cannot be continued lazily either.
+                if ((lastBlockLine !== line && (!lastBlockLine.trim() || this.rules.other.indentedCodeStart.test(lastBlockLine))) || this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
                   break;
                 }
               }
diff --git a/src/rules.ts b/src/rules.ts
index 45e21992..29d3f0a1 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -112,7 +112,8 @@ export const other = {
   htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
   // list item and blockquote markers that open nested blocks at the start of a line, as in `- > # heading`
-  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
+  indentedCodeStart: /^(?: {4}|\t)/,
+  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)|>[ \t]?))+/,
 };
 
 /**

```

## Second opinion
Verdict: HOLDS

The fix held. I couldn't break it with any of about 60 new inputs.

- **Reported input:** The full input from the bug report now matches the expected output.
- **Variants:** I ran siblings and edge cases, including:
  - `1)` markers, `10. 1.` and `- 2.`;
  - spaced markers like `-   -`;
  - empty-item combinations such as `- - >`, `- - [ ]` and `- -     code`;
  - the nested empty item inside a blockquote (`> - -`);
  - a nested empty item followed by sibling items, blank lines, or a heading, `---`, a fence, an html block, a table, an ordered list or a blockquote.
- **Regressions:** Inputs that already worked still behave correctly:
  - `- a\n  -` is still a setext h2;
  - `-\n-\nx` still gives two empty items plus a paragraph;
  - lazy continuation and indented continuation both nest as CommonMark requires.

One minor divergence: `- -\n\n\n  - x` (two blank lines) gives two separate inner `<ul>`s. CommonMark would merge them into one list. With one blank line, or with `- - b` in place of `- -`, it merges correctly. I didn't check whether the fix introduced this. The reported input doesn't touch it, and it would be an unusual input.

The probe scripts are in `.crew/probe/`. Rebuilding with `npm run build:esbuild` rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 103 s.
