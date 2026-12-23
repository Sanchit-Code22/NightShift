# Report: case-027

Run: case-027-20261222231225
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
The bug is fixed, but `npm run test:types` still fails. It fails the same way with my changes stashed, so my edits didn't cause it.

**Fix:** The repro now exits 0. With my changes in place, `build:esbuild`, `test:specs` (1999 pass), `test:unit` (243 pass) and `lint` all succeed.

**Cause:** A lazy continuation line (`not in the list`) was being folded into a list item whose last line was an empty nested list item or blockquote. It was also folded in when that line was a nested marker followed by indented code. The check in `src/Tokenizer.ts` missed both cases.

**Changes:**
- **`src/rules.ts`:** `nestedContainerMarkers` now accepts a marker at the end of a line and consumes only one whitespace character after it. I added an `indentedCodeStart` regex.
- **`src/Tokenizer.ts`:** the lazy-continuation check now also breaks the item for those two cases.

**Why `test:types` fails:** `tsc` reports `TS7016` in `test/types/walk-tokens.ts`, because it finds no type declaration for `lib/marked.esm.js`. The full `npm run build` creates `lib/marked.d.ts`, but `build:esbuild` doesn't, so this check can't pass after only the fast build. I didn't run the full build, so I haven't confirmed that explanation.

## Fix
Branch crew/case-027-20261222231225, commit 2d73618d89f2d00b5c10df39c936e86e194b2ed1.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 6db8c9be..4dcdef81 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -488,7 +488,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 // the item indent is. A nested list item or blockquote on it, as in `- # heading` or `> ---`, holds
                 // a block that a lazy line cannot continue either, so check what follows those markers too.
                 const lastBlockLine = line.replace(this.rules.other.nestedContainerMarkers, '');
-                if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
+                if ((!lastBlockLine.trim() && line.trim()) || (lastBlockLine !== line && this.rules.other.indentedCodeStart.test(lastBlockLine)) || this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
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

The fix holds on the nine inputs from the report and on about 30 variants I tried. There is one deviation from CommonMark, in blockquote handling rather than list handling.

I ran `npm run build:esbuild` and then the probe scripts `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. All nine reported inputs match the expected output.

The variants that came out correct:
- **Unindented line after an empty-nested item:** `- a\n- -\nb`, `* - -\nlazy` and `- - >\nz` put the line outside the list.
- **Unindented line after an unclosed fence:** `- ```\nz` closes the fence and puts `z` in a paragraph after the list.
- **Indented continuation:** `- -\n  cont`, `- 1.\n  x` and `- -\n\n  para` put the text in a paragraph inside the outer item.
- **Lazy continuation after real text:** `- - item\n  lazy`, `- a\nb` and `> - a\nlazy` still continue the item.
- **Other list shapes:** `- - -\nx` is still an hr then a paragraph, `1. 1.\nx` and `- -\n- x` behave correctly, and two separate `- -` lists each end at their own following paragraph.

One deviation: `> -\nlazy` and `> - -\nlazy` put `<p>lazy</p>` inside the blockquote. CommonMark puts it outside, because no paragraph is open to continue. This is blockquote lazy-continuation handling, not the list fix. I did not confirm whether it predates the fix, and it isn't in the reported cases.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 75 s.
