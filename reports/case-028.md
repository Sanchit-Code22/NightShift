# Report: case-028

Run: case-028-20261222183920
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
FAIL: output differs
expected: "<blockquote>\n<p>foo\n</span></p>\n</blockquote>\n<blockquote>\n<p>foo\n<a href=\"bar\">\nbaz</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>foo\n</em></p>\n</blockquote>\n</blockquote>\n<blockquote>\n<p>foo</p>\n</blockquote>\n<div>\n</div>\n"
actual:   "<blockquote>\n<p>foo</p>\n</span></blockquote>\n<blockquote>\n<p>foo</p>\n<a href=\"bar\">\nbaz</blockquote>\n<blockquote>\n<blockquote>\n<p>foo</p>\n</em></blockquote>\n</blockquote>\n<blockquote>\n<p>foo</p>\n</blockquote>\n<div>\n</div>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is fa70b90c7b; older ones cannot be built).

## Cause
The fix is in `src/Lexer.ts` and the checks have run; I'm writing up the result now.

The cause was in how block quotes handle lazy continuation lines, meaning lines without a `>` that still belong to the quoted paragraph. These lines are lexed in a separate call. A line like `</span>`, `</em>` or `<a href="bar">` then looked like the start of a new HTML block, although that kind of HTML can't interrupt a paragraph.

The fix skips the HTML block tokenizer for the first token of such a continuation, when the previous token is a paragraph. The line is then merged into that paragraph. HTML that can interrupt a paragraph, such as `<div>`, behaves as before.

After building with `npm run build:esbuild`:
- `node .crew/repro.mjs` passes.
- The spec tests (1997) and unit tests (243) show no failures.
- ESLint on `src/Lexer.ts` and `tsc --noEmit` pass.

I didn't add a spec test, since you asked me not to change test files. I didn't run the full `npm test`, so its docs, UMD, CJS and type-packaging steps are unchecked.

The required check, run on its own, exits 0: build, spec tests, unit tests, ESLint on `src/Lexer.ts` and `tsc --noEmit` all pass, with the current fix unchanged.

## Fix
Branch crew/case-028-20261222183920, commit fc9319213ad90a286b885daaa2393500584cb636.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 834435d3..3f786361 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -130,6 +130,10 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       src = src.replace(other.tabCharGlobal, '    ').replace(other.spaceLine, '');
     }
 
+    // a block quote lexes its lazy continuation lines in a separate call, so src
+    // may start in the middle of the paragraph that the last token holds
+    const continuationLength = lastParagraphClipped && tokens.at(-1)?.type === 'paragraph' ? src.length : -1;
+
     let srcLength = Infinity;
     while (src) {
       if (src.length < srcLength) {
@@ -218,7 +222,9 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
 
       // html
-      if (token = this.tokenizer.html(src)) {
+      // html that can interrupt a paragraph never becomes a continuation line, so
+      // any other html there is still paragraph text
+      if (src.length !== continuationLength && (token = this.tokenizer.html(src))) {
         src = src.substring(token.raw.length);
         tokens.push(token);
         continue;

```

## Second opinion
Verdict: BROKEN

I broke the fix: the same bug still happens when certain other lazy lines come between the quoted paragraph and the inline tag.

**Still wrong** (default GFM, `silent: true`). The output is the same as before the fix:

| Input | Actual output | Should be (HTML-equivalent) |
|---|---|---|
| `"> foo\n    bar\n</span>"` | `<blockquote><p>foo\nbar\n</p></span></blockquote>` | `<blockquote><p>foo\nbar\n</span></p></blockquote>` |
| `"> foo\n[a]: /u\n</span>"` | `<blockquote><p>foo\n[a]: /u</p></span></blockquote>` | `<blockquote><p>foo\n[a]: /u\n</span></p></blockquote>` |
| `"> foo\n    bar\n<a href=\"x\">\nbaz"` | `<blockquote><p>foo\nbar\n</p><a href="x">\nbaz</blockquote>` | `<blockquote><p>foo\nbar\n<a href="x">\nbaz</p></blockquote>` |

The "should be" column follows CommonMark's lazy-continuation rule. Outside a block quote, marked itself keeps the first two inputs (without the `>`) as a single paragraph.

**Likely cause:** in `src/Lexer.ts`, the new guard `src.length !== continuationLength` only skips the HTML rule for the **first** token of the continuation chunk. If an indented line or a definition-like line is consumed first and merged into the paragraph, `src` gets shorter. The HTML rule then matches `</span>` again. A fix would need to keep the guard active while lines are still being merged into that paragraph.

**What held:**
- The reported input now passes `.crew/repro.mjs`, and the spec and unit tests pass.
- Plain lazy `</span>`, several tag lines in a row, nested quotes, quotes inside list items and CRLF input are now correct in the cases I read.
- The pedantic cases I compared are unchanged from before the fix.
- A tag after a blank line or a bare `>` still ends the quote, as before.

I compared against the previous commit, built under `.crew/probe/`. Some of the longer comparison output was truncated and I didn't read it. My scripts are `.crew/probe/a.mjs` and `b.mjs`. The build rewrote the git-ignored `lib/` bundles, and I changed no source or test 

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 125 s.
