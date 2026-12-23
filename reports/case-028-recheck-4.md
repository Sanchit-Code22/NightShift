# Report: case-028

Run: case-028-20261223093153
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
The repro now passes (`node .crew/repro.mjs` exits 0). `npm run test:specs` and `npm run test:unit` also pass. I only saw a summary for one of them, with 1997 tests, 0 failures. The `then_run` reported exit 1 because the last command in the chain was the `grep` on the unit output. I didn't run the other suites (lint, types, UMD/CJS).

**Cause:** When a blockquote paragraph continues lazily, the next line has no `>`. The tokenizer lexes that line as a separate chunk and merges it back into the previous paragraph. Before merging, `blockTokens` tried the html rule on the chunk. A bare `</span>` or `<a href="bar">` on its own line matches html block type 7, and type 7 can't interrupt a paragraph. So the line became an html block outside the paragraph.

**Fix:** In `src/Lexer.ts`, `blockTokens` now skips the html tokenizer when it is lexing a lazy continuation chunk and the previous token is a paragraph. The blockquote rule already leaves out the html types that can interrupt a paragraph, such as `<div>`. They still end the blockquote, and the spec tests pass.

The bug is fixed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, and it exited 0. `node .crew/repro.mjs` also exits 0. I didn't run lint or the type, UMD and CJS checks.

**Cause:** The blockquote tokenizer lexes a lazy continuation line (one with no `>`) as a separate chunk. Before merging that chunk into the previous paragraph, `blockTokens` tried the html rule on it. A line like `</span>` or `<a href="bar">` matches html block type 7, which can't interrupt a paragraph, so it became an html block outside the paragraph.

## Fix
Branch crew/case-028-20261223093153, commit 2a873b91a6b4b4e9976921d3a8a6629f3afcd056.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 834435d3..0f8f87e8 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -218,7 +218,9 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
 
       // html
-      if (token = this.tokenizer.html(src)) {
+      // a lazy continuation line of a block quote paragraph cannot start an html block
+      // (the block quote rule already excluded the html types that can interrupt)
+      if (!(lastParagraphClipped && tokens.at(-1)?.type === 'paragraph') && (token = this.tokenizer.html(src))) {
         src = src.substring(token.raw.length);
         tokens.push(token);
         continue;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected output in full. That covers `</span>`, `<a href="bar">` and `</em>` staying inside the paragraph, and `<div>` still ending the blockquote paragraph. I built with `npm run build:esbuild` and ran probes in `.crew/probe/a.mjs` and `b.mjs`, each with gfm on and off.

Inputs that stayed correct:
- **Block HTML after a quoted paragraph:** `<div>`, `<hr>`, `<ul>`, `<pre>`, `<script>`, `<p>`, `<table>`, `<!-- -->`, `<?php ?>` and `<![CDATA[`. Each closes the blockquote and starts an HTML block, as expected.
- **Lines that must not interrupt:** `<custom-el>` and `<span>` stay in the paragraph.
- **Other cases:** `</div>` with no paragraph before it, a lazy continuation (`</span>\nbar\n> baz`), the same patterns without a blockquote, and the same patterns in list items.

One thing looks wrong, but it behaves the same without a blockquote, so it isn't specific to this fix. Uppercase or mixed-case block tags such as `<DIV>`, `<Div>`, `<UL>` and `</DIV>` don't interrupt a paragraph. For example, `foo\n<DIV>` gives `<p>foo\n<DIV></p>`, and the same happens inside `> foo\n<DIV>`. CommonMark treats these tags case-insensitively. I couldn't compare against the original build, so I can't say whether this predates the fix.

`git diff` showed no changes, so the fix is presumably already committed.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 79 s.
