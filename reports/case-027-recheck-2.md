# Report: case-027

Run: case-027-20261223070215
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
Fixed. The repro prints PASS and exits 0. I didn't run the lint or type checks.

**Cause:** `Tokenizer.list` treats a following under-indented line as a lazy paragraph continuation. It skips that only when the previous line ends in a block a lazy line can't continue, such as a fence, heading or hr, checked after stripping nested `-`, `1.` and `>` markers. The stripping regex needed whitespace after each marker. So a nested marker with nothing after it (`- -`, `1. -`, `- 1.`, `- >`) wasn't stripped, and neither was one followed by indented code (`- -     code`). The "not in the list" line then got pulled into the item.

**Fix:**
- **`src/rules.ts`:** `nestedContainerMarkers` now also matches a marker at end of line. I added a `nestedIndentedCode` rule for a marker followed by indented code.
- **`src/Tokenizer.ts`:** the lazy-continuation check now also stops when nothing is left after the markers (an empty nested item or blockquote), or when the line is a marker followed by indented code.

The spec suite passes, and the unit tests pass (1999 of 1999).

One sandbox refusal showed up (a macOS LaunchServices lookup). It didn't affect these results.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the build, spec suite and unit tests all pass. Lint and the type checks weren't run.

## Fix
Branch crew/case-027-20261223070215, commit fede973d4a74b6b5415464b1075dbe6d89090696.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 6db8c9be..9a67c312 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -488,7 +488,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 // the item indent is. A nested list item or blockquote on it, as in `- # heading` or `> ---`, holds
                 // a block that a lazy line cannot continue either, so check what follows those markers too.
                 const lastBlockLine = line.replace(this.rules.other.nestedContainerMarkers, '');
-                if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
+                if (lastBlockLine === '' || this.rules.other.nestedIndentedCode.test(line) || this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
                   break;
                 }
               }
diff --git a/src/rules.ts b/src/rules.ts
index 45e21992..9da0d942 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -112,7 +112,9 @@ export const other = {
   htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
   // list item and blockquote markers that open nested blocks at the start of a line, as in `- > # heading`
-  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
+  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?:[ \t]+|$)|>[ \t]?))+/,
+  // a nested container marker followed by an indented code block, as in `- -     code`
+  nestedIndentedCode: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]|>[ \t]?))*(?: {0,3}(?:[*+-]|\d{1,9}[.)])[ \t]{5,}|>[ \t]{4,})\S/,
 };
 
 /**

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. Tests pass, and every new input I tried gave sensible output.

- **Reported input:** the full document matches the expected HTML, and so does each case on its own.
- **Spec tests:** `npm run test:specs` exited 0. The `exit_code=1` on my second command came from the `grep` filter, which matched nothing, not from the tests.
- **Variants I tried:**
  - Empty markers: `-\nfoo`, `- \nfoo`, `+ +`, `- #`, ``- ```, `- >`.
  - Deeper nesting: `- 1. -`, `> - -`, `- - -a`, `* * a`, `- - - a` followed by a lazy line.
  - Lazy continuation: `- a\nlazy` and `- a\n- b\nlazy`.
  - Indented follow-on lines: `- - \n  foo` and `- -\n  foo` put `foo` as a paragraph in the outer item, which is correct.
  - Other: `- - -\nfoo` is a `<hr>` plus a paragraph, and `- - a\n\n  b` keeps `b` in the outer item.

I did not compare any of these against the CommonMark reference, only judged them by eye.

I changed nothing apart from my probe scripts `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 78 s.
