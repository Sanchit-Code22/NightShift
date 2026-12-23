# Report: case-027

Run: case-027-20261223081734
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
**Cause:** In `Tokenizer.list`, a lazy continuation line, meaning a line not indented enough to belong to the item, was appended to the item's paragraph. That happened even when the item's last line opened a nested block that can't be continued lazily. The existing check only caught fences, headings and hrs after nested markers. It missed empty nested items (`- -`, `1. -`, `- 1.`), empty blockquotes (`- >`) and nested indented code (`- -     code`). The "not in the list" line was therefore swallowed into the outer item.

**Fix:**
- **`src/rules.ts`:** `nestedContainerMarkers` now matches a marker followed by one space or by end of line. It used to need one or more spaces after the marker, so a bare `-` or `1.` didn't match. The new pattern also leaves any extra indentation in place, so indented code can be detected.
- **`src/Tokenizer.ts`:** after stripping the markers, the lazy-continuation check now breaks the item if the remainder is empty or starts with four spaces (indented code).

**Checks:** `.crew/repro.mjs` passes. All 1999 spec tests and 243 unit tests pass. I didn't run lint or the type check.

The build, spec tests and unit tests all pass now. I ran them as one unpiped command, `npm run build:esbuild && npm run test:specs && npm run test:unit`, and it exited 0. The earlier run's `.crew/repro.mjs` pass still stands. I didn't run lint or the type check.

## Fix
Branch crew/case-027-20261223081734, commit e89c0482016a1d4f60ae25fa6a10fafaec989250.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 6db8c9be..4735fec5 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -488,6 +488,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 // the item indent is. A nested list item or blockquote on it, as in `- # heading` or `> ---`, holds
                 // a block that a lazy line cannot continue either, so check what follows those markers too.
                 const lastBlockLine = line.replace(this.rules.other.nestedContainerMarkers, '');
+                // an empty nested item/blockquote or one holding indented code cannot be continued lazily
+                if (lastBlockLine !== line && (!lastBlockLine.trim() || lastBlockLine.startsWith('    '))) {
+                  break;
+                }
                 if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
                   break;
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

I couldn't break the fix. After `npm run build:esbuild`, the nine inputs from the report all match the expected output, including the `1. - ` and `- 1.` cases.

I also ran 19 new probes (`.crew/probe/a.mjs`). The ones that matter:
- **Empty nested items followed by a plain line:** `- - \n- b`, `- -\n- -\nfoo`, `* *\nfoo`, `1. 1.\nfoo`, `> - -\nfoo`, `- #\nfoo`, `- ```\nfoo`, `- >\nfoo` and `- \nfoo` all behave correctly. Each ends the list and puts `foo` in a paragraph after it.
- **Cases that used to work:** `- - - a\nlazy` and `- - a\n  - b\nlazy` still treat `lazy` as a lazy continuation. `- foo\nbar` and `- foo\n- bar\nbaz` are unchanged.
- **Indented continuation of an empty nested item:** `- -\n  indented` and `- -\n\n  para` put the paragraph in the outer item, which is correct.
- **Other results:** `- - -\nfoo` gives an `<hr>` followed by a paragraph. `-\n  foo` gives a single item containing `foo`.

I changed nothing apart from the probe script. I didn't run the repo's own test suite, and `git diff` showed no uncommitted changes under `src/`, so I assumed the fix is already committed.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 71 s.
