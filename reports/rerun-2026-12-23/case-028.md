# Report: case-028

Run: case-028-20261222215904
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
expected: "<blockquote>\n<p>foo\n</span></p>\n</blockquote>\n<blockquote>\n<p>foo\n<a href=\"bar\">\nbaz</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>foo\n</em></p>\n</blockquote>\n</blockquote>\n<blockquote>\n<p>foo</p>\n</blockquote>\n<div>\n</div>\n"
actual:   "<blockquote>\n<p>foo</p>\n</span></blockquote>\n<blockquote>\n<p>foo</p>\n<a href=\"bar\">\nbaz</blockquote>\n<blockquote>\n<blockquote>\n<p>foo</p>\n</em></blockquote>\n</blockquote>\n<blockquote>\n<p>foo</p>\n</blockquote>\n<div>\n</div>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is fa70b90c7b; older ones cannot be built).

## Cause
Fixed. `.crew/repro.mjs` now passes, and the spec tests (1997) and unit tests (243) all pass. I didn't run lint or the type checks.

**Cause:** When a blockquote line was followed by an unmarked (lazy) line, `Tokenizer.blockquote` lexed that line as a new block. A line like `</span>` or `<a href="bar">` was read as a type-7 HTML block instead of paragraph text. The HTML block then swallowed the following `> baz` line, which is why the output split into `<p>foo</p>` plus raw HTML.

**Fix:** In `src/Tokenizer.ts`, `blockquote` now handles lazy lines before it lexes the next chunk. If the last token is an open paragraph and the next lines have no `>` marker, it appends those lines to the paragraph's `raw` and `text`. It also updates the pending inline source for that paragraph. Any `>`-marked lines after them are lexed as before and merge into the same paragraph. I also made it skip adding to `raw` and `text` when no marked lines remain.

The standalone run of `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the build, spec tests and unit tests pass. The earlier pass counts, 1997 spec tests and 243 unit tests, came from the run before this one. I didn't run lint or the type checks.

## Fix
Branch crew/case-028-20261222215904, commit deb39f601922eae22e0e59ecd94e8927e3642218.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 5ddd4eb4..42cc3a21 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -232,6 +232,22 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         }
         lines = lines.slice(i);
 
+        // Leading lines without a marker lazily continue an open paragraph, so they
+        // are paragraph text and must not start a block (e.g. an html block of type 7).
+        const openParagraph = tokens.at(-1);
+        if (openParagraph?.type === 'paragraph' && currentLines.length > 0 && !this.rules.other.blockquoteStart.test(currentLines[0])) {
+          let n = 0;
+          while (n < currentLines.length && !this.rules.other.blockquoteStart.test(currentLines[n])) {
+            n++;
+          }
+          const lazy = currentLines.splice(0, n).join('\n');
+          openParagraph.raw += (openParagraph.raw.endsWith('\n') ? '' : '\n') + lazy;
+          openParagraph.text += '\n' + lazy;
+          this.lexer.inlineQueue.at(-1)!.src = openParagraph.text;
+          raw += '\n' + lazy;
+          text += '\n' + lazy;
+        }
+
         const currentRaw = currentLines.join('\n');
         const currentText = currentRaw
           // a tab right after the block quote marker runs to the next tab stop, and
@@ -244,8 +260,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')
           .replace(this.rules.other.blockquoteSetextReplace2, '');
-        raw = raw ? `${raw}\n${currentRaw}` : currentRaw;
-        text = text ? `${text}\n${currentText}` : currentText;
+        if (currentLines.length > 0) {
+          raw = raw ? `${raw}\n${currentRaw}` : currentRaw;
+          text = text ? `${text}\n${currentText}` : currentText;
+        }
 
         // parse blockquote lines as top level tokens
         // merge paragraphs if this is a continuation

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected output.

I rebuilt with `npm run build:esbuild`. Then `npm run test:specs` and `npm run test:unit` both exited 0, and the unit run showed 1997 pass and 0 fail.

New inputs I probed, all with `{silent:true}`; the ones marked "no `gfm:false` run" went through the second probe script, which did not set `gfm:false`:
- **Closing tags that can't interrupt a paragraph:** `</span>`, `</pre>` and `</script>` after a quoted line stay inside the blockquote paragraph. This also holds after `> bar` continuations and inside nested `> >`. The first four are CommonMark type 7 (a closing tag on its own line, which can't interrupt a paragraph); `</pre>` and `</script>` are not in the type 6 list, so they are type 7 as well.
- **Openers that can't interrupt a paragraph:** `<a href>`, `<br>` and `<custom-el>` after a quoted line also stay inline in the paragraph.
- **Closing tags that can interrupt a paragraph:** `</div>`, `</p>`, `</table>` and `</li>` correctly end the blockquote and are emitted as raw HTML.
- **Block openers:** `<div>`, `<p>`, `<pre>`, `<script>`, `<!-- -->`, `<?php` and `<![CDATA[` correctly end the blockquote and start an HTML block (the last three with `gfm:false` only).
- **Other quoted-block cases:** `> # h` followed by `</span>` and an indented `    </span>` in a quote behave correctly.
- **Non-quote cases:** the plain paragraph `foo\n</span>` and the list `- a\n</span>\n- b` are unchanged.

I only added scripts under `.crew/probe/` (`a.mjs` and `b.mjs`). The build rewrote the git-ignored `lib/` bundles, which is normal for a build.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 85 s.
