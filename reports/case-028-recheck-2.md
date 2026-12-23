# Report: case-028

Run: case-028-20261223070333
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
Fixed: the repro now prints PASS and exits 0.

**Cause:** inside a blockquote, a lazy continuation line is lexed on its own. Lines like `</span>` or `<a href="bar">` are type-7 HTML blocks, which can't interrupt a paragraph. The lexer treated them as new HTML blocks anyway, so the paragraph ended and the HTML landed outside it.

**Fix:** in `src/Lexer.ts`, the html branch of `blockTokens` now handles this case. When the previous token is a paragraph that is being continued, and the line doesn't start a block that can interrupt a paragraph, that line is appended to the paragraph instead. The check uses the existing `htmlBeginRegex(3)`. Only that single line is taken, and the rest is lexed normally. `<div>` (type 6) still interrupts the paragraph.

**Checks:** the spec tests, the unit tests (1997 pass, 0 fail), `tsc` and eslint all pass. I didn't run the full `npm test`, so the umd, cjs and `attw` type checks haven't been run.

## Fix
Branch crew/case-028-20261223070333, commit c8824f14bdba9252ece8272f85ad7869e3bff1a3.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 834435d3..b6a909af 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -219,6 +219,17 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
 
       // html
       if (token = this.tokenizer.html(src)) {
+        const lastToken = tokens.at(-1);
+        // A lazy continuation line cannot start an html block that cannot interrupt a paragraph (type 7).
+        if (lastParagraphClipped && lastToken?.type === 'paragraph' && !this.tokenizer.rules.other.htmlBeginRegex(3).test(src)) {
+          const nl = src.indexOf('\n');
+          const lineRaw = nl === -1 ? src : src.substring(0, nl + 1);
+          src = src.substring(lineRaw.length);
+          lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + lineRaw;
+          lastToken.text += '\n' + lineRaw.replace(/\n$/, '');
+          this.inlineQueue.at(-1)!.src = lastToken.text;
+          continue;
+        }
         src = src.substring(token.raw.length);
         tokens.push(token);
         continue;

```

## Second opinion
Verdict: HOLDS

The fix held against every new input I tried, apart from one case I didn't compare against the old behaviour.

- **Reported case:** the output now matches the expected HTML.
- **Types that can interrupt a paragraph:** after a lazy `> foo` line, each of these still starts its own HTML block outside the blockquote: `<div>`, `<table>`, `<script>`, `<pre>`, `<!-- -->`, `<?php ?>`, `<!DOCTYPE>` and `<![CDATA[]]>`.
- **Lazy-line cases:** an inline tag such as `<span>`, `<a>`, `<custom-tag>` or `</span>` stays inside the paragraph, as in the first and third bullets of the second list below.
- **Lines after a lazy tag line:** a following `<span>` or `<div>`, a `>` line, a blank line, a heading, a list or a fence ends or continues the blockquote correctly. For example, `> a\n<span>\n# h` gives a blockquote paragraph followed by `<h1>`.
- **Unaffected inputs:** `a\n<span>`, `> a\n\n<span>` and `> a\n> <span>` behave as before.
- **Nested and fenced:** `> > a\n<span>\nb` gives a nested paragraph. In `> ```\n> x\n</span>` the `</span>` correctly sits outside the blockquote.
- **List items:** `- > a\n<span>` is correct.
- **One oddity:** in `- a\n<span>`, the output is `<li>a<span></li>`, with no newline between `a` and `<span>`. The comparison ignores whitespace between tags, and I didn't compare against the pre-fix build, so I can't say whether this is new.

I wrote only `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. `npm run build:esbuild` rewrote the ignored `lib/` files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 117 s.
