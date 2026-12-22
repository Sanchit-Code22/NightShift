# Report: case-027

Run: case-027-20261222183718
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
ckquote>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><pre><code></code></pre>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><hr>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li>item\nin the nested item</li>\n</ul>\n</li>\n</ul>\n"
actual:   "<ul>\n<li><ul>\n<li></li>\n</ul>\n<p>not in the list</p>\n</li>\n</ul>\n<ol>\n<li><ul>\n<li></li>\n</ul>\n<p>not in the list</p>\n</li>\n</ol>\n<ul>\n<li><ol>\n<li></li>\n</ol>\n<p>not in the list</p>\n</li>\n<li><blockquote>\n</blockquote>\n<p>not in the list</p>\n</li>\n<li><ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><pre><code></code></pre>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><hr>\n</li>\n</ul>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li><ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not in the list</p>\n</li>\n<li><ul>\n<li>item\nin the nested item</li>\n</ul>\n</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 163c06298c; older ones cannot be built).

## Cause
I fixed the bug: "not in the list" now falls outside the list in all the failing cases, and `- - item` still joins its following line to the nested item.

**Cause:** an unindented line after a list item can only continue it if the item ends in an open paragraph (a "lazy continuation"). The check in `Tokenizer.list` looked past nested list and blockquote markers, such as `- -` or `- >`, but missed three cases where no paragraph is open:
- A bare marker at the end of the line (`- -`, `- 1.`) wasn't recognised as a marker.
- Nothing left after the markers (`1. - `, `- > `) didn't end the item.
- Indented code after a marker (`- -     code`) looked like ordinary text, because the pattern swallowed all the spaces.

**Fix:**
- **`src/rules.ts`:** `nestedContainerMarkers` now matches bare markers. It also leaves the spaces in place when more than 4 follow a marker, so the indented code is still visible.
- **`src/Tokenizer.ts`:** the item now ends when what follows the markers is empty or indented code. One exception: a bare list marker in the middle of a paragraph is still treated as text, since an empty item can't interrupt a paragraph.

**Checks:** after `build:esbuild`, `.crew/repro.mjs` passes, all 1999 spec tests and 243 unit tests pass, and lint and `tsc --noEmit` reported no errors. I also spot-checked a few nearby inputs with a temporary script, which I removed. I didn't change any test files or add new ones.

The full chain (`build:esbuild`, spec tests, unit tests, lint and `tsc --noEmit`), run on its own this time, exited 0, so the fix is verified.

## Fix
Branch crew/case-027-20261222183718, commit a643b451678e20730f9f8b2d99de363d38119b98.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 6db8c9be..5e2fd0da 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -413,6 +413,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
 
           // A lazy line continues a paragraph, so it is not checked for the start of a block
           let lineIsLazy = false;
+          let prevLine = '';
 
           // Check if following lines should be included in List Item
           while (src) {
@@ -488,7 +489,14 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 // the item indent is. A nested list item or blockquote on it, as in `- # heading` or `> ---`, holds
                 // a block that a lazy line cannot continue either, so check what follows those markers too.
                 const lastBlockLine = line.replace(this.rules.other.nestedContainerMarkers, '');
-                if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)) {
+                if (this.rules.block.fences.test(lastBlockLine) || this.rules.block.heading.test(lastBlockLine) || this.rules.block.hr.test(lastBlockLine)
+                  || this.rules.block.code.test(lastBlockLine)) {
+                  break;
+                }
+                // Nor is there a paragraph to continue after markers with nothing behind them. A list marker
+                // like that cannot interrupt a paragraph though, so there it is only text
+                if (!lastBlockLine.trim()
+                  && (line.includes('>') || !prevLine.replace(this.rules.other.nestedContainerMarkers, '').trim())) {
                   break;
                 }
               }
@@ -508,6 +516,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
             blankLine = !nextLine.trim();
 
             src = src.substring(rawLine.length + 1);
+            prevLine = line;
             line = nextLineWithoutTabs.slice(indent);
           }
         }
diff --git a/src/rules.ts b/src/rules.ts
index 45e21992..f58d1c15 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -112,7 +112,8 @@ export const other = {
   htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
   // list item and blockquote markers that open nested blocks at the start of a line, as in `- > # heading`
-  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
+  // A marker followed by more than 4 spaces takes only one, leaving an indented code block
+  nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?:[ \t]{1,4}(?![ \t])|[ \t]|$)|>[ \t]?))+/,
 };
 
 /**

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input (`.crew/repro.mjs` passes, and the spec tests (1999) and unit tests (243) pass), but it introduces a regression.

**Regression: an indented line in a quoted paragraph now ends the list**

Input `- > a\n  >     b\nfoo\n`:

- **Before the fix:** `foo` stays inside the blockquote paragraph, as the `commonmark` reference parser does.
- **After the fix:** `<ul><li><blockquote><p>a\n    b</p></blockquote></li></ul><p>foo</p>`

The new `block.code.test(lastBlockLine)` check in `src/Tokenizer.ts` strips the `>` marker, sees 4 or more spaces, and treats the line as indented code. Indented code can't interrupt a paragraph, so `b` is still paragraph text and `foo` should continue it. A fix would apply that check only when no paragraph is already open inside the container.

The same happens with `1. > a\n   >     b\nfoo\n` and `- > some text\n  >     indented continuation\nlazy line\n`.

**Still wrong, same as before the fix**

These are close to the reported bug: an empty bullet after content still pulls the next unindented line into the outer item. `commonmark` puts `foo` outside the list.

- `- - a\n  -\nfoo\n`
- `- - a\n  - \nfoo\n`
- `- # h\n  -\nfoo\n`

The new empty-marker check looks only at whether the previous line was blank after its markers, so it misses these.

Inputs such as `- a\n  > -\n  foo\n` also crash inside `marked` (`Cannot read properties of undefined (reading 'raw')`, returned as an error message because of `silent`). The old build does this too, so the fix didn't cause it.

**How I tested:** I compared the new build, a build of `HEAD~1` and `commonmark` on 4825 generated inputs. 1524 were newly correct and 29 went from correct to wrong; the regressions I inspected have the indented-quote shape above. My scripts are in `.crew/probe/`, along with the old build and results. `npm run build:esbuild` also rewrote the git-ignored files in `lib/`. I changed no source or test files.

VERDICT: BROKEN `- > a\n  >     b\nfoo\n`, `

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 123 s.
