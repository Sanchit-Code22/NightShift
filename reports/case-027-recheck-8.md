# Report: case-027

Run: case-027-20261223164901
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
The check still fails, but not because of my changes.

- **What I did:** I fixed the bug in `src/rules.ts` and `src/Tokenizer.ts`. A lazy continuation line is no longer pulled into a list item when the item's last line opens an empty nested list, an empty blockquote or an indented code block.
- **Checks:**
  - `npm run build:esbuild` passes.
  - `npm run test:specs` passes (1999 tests).
  - `npm run test:unit` passes (243 tests).
  - `.crew/repro.mjs` exits 0.
  - `npx eslint src` is clean.
- **What fails:** `npm run test:lint` exits 1 with one error. It is `Unexpected space before function parentheses` at line 27, col 8 of `.crew/repro.mjs`. That is the provided repro file, not a source file. I stashed my changes and re-ran lint, and it fails the same way, so the error was there before this turn.
- **Why I left it:** The rules say not to change test files, and fixing a lint error in the repro file isn't part of the bug. The user would need to fix or exclude `.crew/repro.mjs` in the lint config for `npm run test:lint` to pass.

`npm run test:lint` still fails, and my changes don't cause it. I didn't change anything this turn, so the state is the same as in my last report.

- **Task:** The bug is fixed in `src/rules.ts` and `src/Tokenizer.ts`. `.crew/repro.mjs` exits 0. The spec tests (1999) and unit tests (243) pass, and `npx eslint src` is clean.
- **Failure:** `npm run test:lint` reports one error: `Unexpected space before function parentheses` at line 27, col 8 of `.crew/repro.mjs`. That is the provided repro file. With my changes stashed, lint failed the same way, so the error was there before this turn.
- **Why I left it:** The rules forbid changing test files, and the file isn't part of the bug. The fix is on your side: correct the spacing in `.crew/repro.mjs` or exclude `.crew/` in `eslint.config.js`. Either way `npm run test:lint` should then pass.

## Fix
Branch crew/case-027-20261223164901, commit 1384d50e87dcab51917407b748ec32ffcdce8cf4.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 6db8c9be..cdcddc0c 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -488,7 +488,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 // the item indent is. A nested list item or blockquote on it, as in `- # heading` or `> ---`, holds
                 // a block that a lazy line cannot continue either, so check what follows those markers too.
                 const lastBlockLine = line.replace(this.rules.other.nestedContainerMarkers, '');
-                if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
+                if ((lastBlockLine !== line && (!lastBlockLine.trim() || lastBlockLine.startsWith('    '))) || this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
                   break;
                 }
               }
diff --git a/src/rules.ts b/src/rules.ts
index 45e21992..f1bb28df 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -112,7 +112,7 @@ export const other = {
   htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
   // list item and blockquote markers that open nested blocks at the start of a line, as in `- > # heading`
-  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
+  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)|>[ \t]?))+/,
 };
 
 /**

```

## Second opinion
Verdict: HOLDS

The fix held against about 40 new inputs, so I couldn't break it. I built with `npm run build:esbuild` and ran the probes in `.crew/probe/a.mjs` and `b.mjs`. I did not run the full test suite.

- **Original input:** each of the nine cases gives the expected structure, with "not in the list" outside the list. I probed the nine as separate cases rather than as one document.
- **Empty markers:** `- -`, `1. -`, `- 1.`, `- 1)`, `- >`, `- > >` and `- - -` all behave correctly. `- - -` gives an `<hr>`, which is right.
- **Lazy continuation:** `- - a\nlazy` and `- > a\nlazy` still fold `lazy` into the paragraph. The same holds for `- > a\n  > b\nc`.
- **Empty items:**
  - `-\nfoo`, `1.\nfoo`, `- a\n-\nb`, `- -\n- b` and `- a\n  - b\n  -\nlazy` still end the list at the non-indented line.
  - `- -\n  foo` and `- - \n\n  x` keep the indented text in the outer item.
  - `- >\n  x` keeps `x` in the item after the empty blockquote.
- **Setext:** `- foo\n  -` still gives an h2, as CommonMark does.
- **Not a list marker:** `- a\n  1.\nfoo` still treats `1.` as paragraph text.

One output looks wrong, but I think it was already wrong before this fix. `> -\nfoo` and `> - \nfoo` put `foo` as a paragraph inside the blockquote, after the empty list. CommonMark would put `foo` outside the blockquote. I didn't check this against the previous build because I'm not allowed to change files. The bug's inputs don't touch it.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 98 s.
