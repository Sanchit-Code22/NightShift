# Report: case-027

Run: case-027-20261223134339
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
`npm run test:lint` still fails, but not because of my changes.

- **Cause of the failure:** the only error is in `.crew/repro.mjs` at line 27. It is a `space-before-function-paren` style error in the task's own repro script. I didn't write that file. It was already there, and git ignores the `.crew/` folder.
- **My changes:** `npx eslint src` exits 0, so `src/rules.ts` and `src/Tokenizer.ts` are lint-clean.
- **Why I left it:** the task says not to change test files, and fixing a style error in the repro script isn't part of the bug.
- **Fix and other checks:** the `list()` fix is unchanged from my earlier summary. `.crew/repro.mjs` exits 0, and the spec (1999) and unit (243) tests pass.

The combined check fails only at its last step, `npm run test:lint`. The failure isn't caused by my changes, so I haven't changed anything further.

- **Build, specs and unit tests:** `npm run build:esbuild`, `npm run test:specs` (1999 pass) and `npm run test:unit` (243 pass) all succeed.
- **Lint:** the only error is `space-before-function-paren` at `.crew/repro.mjs` line 27. That is the task's own repro script, which was there before my work and is ignored by git. The task forbids changing test files, and a style fix there has nothing to do with the bug, so I left it.
- **My files:** `npx eslint src` exits 0, so `src/rules.ts` and `src/Tokenizer.ts` are lint-clean.
- **Bug fix:** `.crew/repro.mjs` exits 0.

To get a fully green lint, someone would need to fix or exclude `.crew/repro.mjs`. I can't do that within the task rules.

## Fix
Branch crew/case-027-20261223134339, commit bdc6e84d19b75df88c7c693ab37b2ad9307cd358.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 6db8c9be..98306fad 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -488,7 +488,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 // the item indent is. A nested list item or blockquote on it, as in `- # heading` or `> ---`, holds
                 // a block that a lazy line cannot continue either, so check what follows those markers too.
                 const lastBlockLine = line.replace(this.rules.other.nestedContainerMarkers, '');
-                if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
+                if ((lastBlockLine !== line && (!lastBlockLine.trim() || this.rules.other.nestedIndentedCode.test(line))) || this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
                   break;
                 }
               }
diff --git a/src/rules.ts b/src/rules.ts
index 45e21992..ccdd7221 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -112,7 +112,8 @@ export const other = {
   htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
   // list item and blockquote markers that open nested blocks at the start of a line, as in `- > # heading`
-  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
+  nestedIndentedCode: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)]) {1,4}|> ?))* {0,3}(?:[*+-]|\d{1,9}[.)]|>) {5,}\S/,
+  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?:[ \t]+|$)|>[ \t]?))+/,
 };
 
 /**

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran about 20 new inputs through the built bundle, and every output matched what I expect from CommonMark. Spec tests passed (1999 tests, 0 failures). I did not read the `test:unit` output, because my grep filter printed nothing for it.

The new inputs covered:
- **Blank-line or lazy-line variants:** a nested empty list followed by a blank line, `- a\n-\nb`, `- a\n- -\nb`, and `-\nfoo`.
- **Interrupting a paragraph:** `text\n- -\nx` gives a paragraph then a list, and `text\n-\nx` gives an h2 (setext heading).
- **Nested ordered markers:** `- 2.\nx` gives `<ol start="2">`, and `1. 2. a\nlazy` keeps the lazy line inside the nested item.
- **Thematic break:** `- - -` gives `<hr>`.
- **Blockquote and indentation:** `> - -\nlazy` and `- -\n  - b` both come out right. In `- a\n  -\n  b`, the empty marker after `a` is read as a setext underline, which is correct.
- **Existing cases:** `- - item\nin the nested item` still treats the second line as lazy continuation inside the nested item.

I compared against the commit before the fix (`HEAD~1`), and the only differences are the intended ones. In the nested-empty-item cases, the trailing paragraph used to land inside the list item and now falls outside it.

To get that comparison I briefly checked out `HEAD~1`'s `src` and rebuilt. I then restored `src`, and `git status` is clean. The rebuild did rewrite the git-ignored `lib/` files, so they now hold the fixed build. My scripts and output files are in `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 97 s.
