# Report: case-028

Run: case-028-20261223081845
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
Fixed. `.crew/repro.mjs` now exits 0 with "PASS". The spec suite passes (1997 tests) and so do the unit tests (243). I didn't run lint or the type check.

**Cause:** In `Tokenizer.blockquote`, lazy continuation lines (lines inside a blockquote that have no `>`) were re-lexed as separate top-level input after the first `>` line. Lines like `</span>` and `<a href="bar">` matched the type-7 HTML block rule. That rule can't interrupt a paragraph, so the blockquote regex had already counted them as part of it. They became `html` tokens instead of paragraph text, and the blockquote then stopped at the HTML token.

**Fix:** In `src/Tokenizer.ts`, the loop now has a branch for when the last token in the blockquote is a paragraph. It appends the following non-`>` lines to that paragraph's `raw` and `text`, updates the queued inline source, and extends the blockquote's `raw` and `text`. The paragraph is then parsed inline as one block.

The clean rerun passed: `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 with no pipe, which confirms the earlier result. The fix is unchanged: lazy continuation lines in a blockquote now append to the open paragraph in `src/Tokenizer.ts`.

## Fix
Branch crew/case-028-20261223081845, commit 3735e0197a0abca384abba7c717749851fee20a6.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 5ddd4eb4..887daac1 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -261,6 +261,27 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
 
         const lastToken = tokens.at(-1);
 
+        if (lastToken?.type === 'paragraph' && !this.rules.other.blockquoteStart.test(lines[0])) {
+          // lazy continuation lines are paragraph text, even if they look like
+          // a type 7 html block (which cannot interrupt a paragraph)
+          let n = 0;
+          while (n < lines.length && !this.rules.other.blockquoteStart.test(lines[n])) {
+            n++;
+          }
+          const lazy = lines.slice(0, n).join('\n');
+          const para = lastToken as Tokens.Paragraph;
+          para.raw += '\n' + lazy;
+          para.text += '\n' + lazy;
+          const queued = this.lexer.inlineQueue.at(-1);
+          if (queued) {
+            queued.src = para.text;
+          }
+          raw = `${raw}\n${lazy}`;
+          text = `${text}\n${lazy}`;
+          lines = lines.slice(n);
+          continue;
+        }
+
         if (lastToken?.type === 'code' || lastToken?.type === 'heading' || lastToken?.type === 'hr' || lastToken?.type === 'html' || lastToken?.type === 'table') {
           // blockquote continuation cannot be preceded by a code block, heading, hr, html block or table
           break;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran the reported input and about 20 variants against the rebuilt `lib/` bundle. Every output matched CommonMark. I didn't diff the source, since `git diff src` showed no changes. The probe script is `.crew/probe/a.mjs`.

- **Reported input:** it now gives the expected output. The inline-only tags (`</span>`, `<a href>`, `</em>`) stay inside the paragraph via lazy continuation. The `<div>` line still ends the blockquote.
- **HTML blocks that must still interrupt a paragraph:** all still end the blockquote and render as HTML blocks. I checked `<div>`, `</div>`, `<!-- -->`, `<pre>`, `<script>`, `<p>`, `<table>` and `<hr>`.
- **Other block starts after `> foo`:** a heading, `---`, a list item and a fenced code block still interrupt.
- **Lazy inline tags:** `<span>x</span>`, `<br>` and `<custom-el>` stay in the paragraph.
- **Plain lazy lines:** `    code` indented after `> foo` stays in the paragraph.
- **Lines starting with `>`:** `</span>` followed by `> bar` stays in one paragraph.
- **Lists:** `- a` followed by `</span>`, with or without the `>` prefix, gives `<li>a</span></li>`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 79 s.
