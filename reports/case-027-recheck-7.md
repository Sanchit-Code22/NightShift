# Report: case-027

Run: case-027-20261223151721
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
The combined check still fails, but only at the lint step, and not because of my change.

- **Passing:** `npm run build:esbuild`, the spec tests (1999 pass) and the unit tests (243 pass) all succeed. `.crew/repro.mjs` also passes.
- **Failing:** `npm run test:lint` reports one error, `27:8 Unexpected space before function parentheses`, in `.crew/repro.mjs`.
- **Why I left it:** That file is the provided repro harness, and git ignores it. I didn't edit it, and the task says not to change test files.
- **Lint on everything else:** `npx eslint --ignore-pattern ".crew/**" .` exits 0, so `src/rules.ts`, `src/Tokenizer.ts` and the rest of the repo are clean.

**The fix itself:** A lazy line such as `not in the list` was being swallowed into a list item that ended in an empty nested list or blockquote. In `src/Tokenizer.ts`, the lazy-line check now ends the item when what follows the nested markers is blank or an indented code block. `src/rules.ts` has the supporting regex changes.

To get a fully green `npm run test:lint`, you would need to fix or exclude `.crew/repro.mjs`. That is your decision, not something I changed.

## Fix
Branch crew/case-027-20261223151721, commit 97c559373c8f4445e3c5b07955c0d45d76e3d1cc.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 6db8c9be..4c7c7471 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -488,7 +488,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 // the item indent is. A nested list item or blockquote on it, as in `- # heading` or `> ---`, holds
                 // a block that a lazy line cannot continue either, so check what follows those markers too.
                 const lastBlockLine = line.replace(this.rules.other.nestedContainerMarkers, '');
-                if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
+                // An empty nested list item or blockquote has no paragraph for a lazy line to continue
+                if ((lastBlockLine !== line && !lastBlockLine.trim()) || this.rules.other.indentedCodeStart.test(lastBlockLine) || this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
                   break;
                 }
               }
diff --git a/src/rules.ts b/src/rules.ts
index 45e21992..624a4f6a 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -112,7 +112,8 @@ export const other = {
   htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
   // list item and blockquote markers that open nested blocks at the start of a line, as in `- > # heading`
-  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
+  indentedCodeStart: /^(?: {4}|\t)\S/,
+  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)|>[ \t]?))+/,
 };
 
 /**

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Full input from the task:** the output matches the expected HTML. Each "not in the list" is a separate `<p>` after its list, and the last item stays `item\nin the nested item`.
- **Variants I tried:**
  - `1) -`
  - `- + *`
  - `- - foo\nbar` (the lazy line continues the nested item)
  - `- > a\nlazy` (the lazy line stays inside the quote)
  - `- a\n- -\nlazy`
  - `- -\n\nfoo`
  - `- -\n  foo` (an indented line stays in the outer item)
  - `- - \n  - a\nfoo`
  - `- a\n  -\nlazy` (a setext heading, which is correct)
  - a fenced code block opened inside a nested item
- **Test suites:** `npm run test:specs` exited 0. `npm run test:unit` exited 0 and reported 1999 tests, 1999 pass, 0 fail.

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`, plus the output file `.crew/probe/b.out`. `npm run build:esbuild` rewrote the git-ignored files in `lib/`, as expected.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 109 s.
