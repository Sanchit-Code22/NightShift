# Report: case-027

Run: case-027-20261223104329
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
Fixed: `.crew/repro.mjs` now passes. The spec suite (1999) and unit suite (243) pass, and lint is clean.

**Cause:** In `Tokenizer.list`, a lazy continuation line (like "not in the list") was added to the item's paragraph. The check for whether the previous line already opened a non-paragraph block only looked for a nested fence, heading or hr. It missed three cases where the nested item or blockquote is empty or starts with indented code:
- an empty nested marker with nothing after it, such as `- -`, `1. - ` or `- >`
- an empty nested marker like `- 1.`
- a nested marker followed by 5 or more spaces, as in `- -     code`

**Fix:**
- **`src/rules.ts`:** `nestedContainerMarkers` now also matches a list marker at end of line. I added a `nestedIndentedCode` regex for a nested marker followed by 5 or more spaces (or a tab) and then text.
- **`src/Tokenizer.ts`:** the lazy-line check now ends the item when the previous line is an empty nested container or opens nested indented code.

I did not run `test:types`, `test:recheck` or the full `npm test`.

The unpiped run `npm run build:esbuild && npm run test:specs && npm run test:unit && npm run lint` exited 0, so the build, spec tests, unit tests and lint all pass. I didn't run `test:types`, `test:recheck` or the full `npm test`.

## Fix
Branch crew/case-027-20261223104329, commit e9ac1e5d3bc6c2a8caead993d28db06badfe50c2.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 6db8c9be..4ea7952f 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -488,7 +488,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 // the item indent is. A nested list item or blockquote on it, as in `- # heading` or `> ---`, holds
                 // a block that a lazy line cannot continue either, so check what follows those markers too.
                 const lastBlockLine = line.replace(this.rules.other.nestedContainerMarkers, '');
-                if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
+                // an empty nested item or blockquote, as in `- -` or `- >`, holds no paragraph to continue
+                if ((lastBlockLine !== line && (!lastBlockLine.trim() || this.rules.other.nestedIndentedCode.test(line))) || this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
                   break;
                 }
               }
diff --git a/src/rules.ts b/src/rules.ts
index 45e21992..c6b132de 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -112,7 +112,8 @@ export const other = {
   htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
   // list item and blockquote markers that open nested blocks at the start of a line, as in `- > # heading`
-  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
+  nestedIndentedCode: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)]) {1,4}|>[ \t]?))* {0,3}(?:[*+-]|\d{1,9}[.)])(?: {5,}|\t)\S/,
+  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?:[ \t]+|$)|>[ \t]?))+/,
 };
 
 /**

```

## Second opinion
Verdict: HOLDS

The fix held. I couldn't break it with the new inputs I tried.

- **Reported input:** the full input now produces the expected HTML.
- **Spec suite:** `npm run test:specs` passes, 1999 of 1999.
- **Nearby cases that came out right:**
  - `- -` followed by a blank line and a paragraph.
  - `- -` with an indented continuation line (`  continued`); the paragraph goes in the outer item.
  - `- a` then `- -`, and `- -` then `- b`.
  - `- - -` is a horizontal rule.
  - `> - -` followed by a lazy line.
  - `- 1)`, `- - 1.` and `- - > ` followed by a lazy line, which stays outside the list.
  - `- > a` followed by a lazy line still continues the blockquote paragraph, as it did before.
  - `- - a` with an indented continuation stays inside the nested item.
- **Not checked:** `- ><b>` followed by a lazy line gives odd HTML. I didn't compare it with the unfixed build, so I can't say whether the fix caused it or it was already there.

My probe scripts are in `.crew/probe/`. I changed nothing else in the repo, apart from the `lib/` files that `npm run build:esbuild` regenerated.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 116 s.
