# Report: case-011

Run: case-011-20261223090515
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
expected: "<ul>\n<li>a<blockquote>\n<ol start=\"2\">\n<li>b\nc</li>\n</ol>\n</blockquote>\n</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ol start=\"0\">\n<li>b\nc</li>\n</ol>\n</blockquote>\n</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<blockquote>\n<ol start=\"2\">\n<li>b\nc</li>\n</ol>\n</blockquote>\n</blockquote>\n</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\nc</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ol start=\"2\">\n<li></li>\n</ol>\n</blockquote>\nc</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ol start=\"2\">\n<li>b\nc\nd</li>\n</ol>\n</blockquote>\n</li>\n</ul>\n"
actual:   "<p>An error occurred:</p><pre>Cannot read properties of undefined (reading &#39;raw&#39;)\nPlease report this to https://github.com/markedjs/marked.</pre>"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 3993763cf5; older ones cannot be built).

## Cause
The bug is fixed: `.crew/repro.mjs` now exits 0 and prints `PASS`. The spec tests (2059) and unit tests (288) also pass. I didn't run lint or the type checks.

**Cause:** In `Tokenizer.blockquote`, a lazy continuation line after a list inside a blockquote (like `> 2. b` followed by `c`) re-parses that list. That call goes through `this.list()`, which has two problems in this setting:
- It returned `undefined`. The paragraph-interruption check looked at the stale `lexer.state.lastToken`, which was the outer `a` text. That is why the error was `Cannot read properties of undefined (reading 'raw')`.
- It left `lexer.state.top` set to `true`. After the fix for the crash, that made the trailing `c` render as `<p>c</p>` instead of plain text.

**Fix:** In `src/Tokenizer.ts`, in the blockquote's `lastToken?.type === 'list'` branch, I clear `lastToken` around the re-parse. I also save `state.top` before it and restore it afterwards.

The fix works: `npm run build:esbuild && npm run test:specs && npm run test:unit` exits 0, and `node .crew/repro.mjs` printed `PASS` earlier. Lint and the type checks were not run.

## Fix
Branch crew/case-011-20261223090515, commit 96096cf65f0fe916dc66c5cd6b184badc3aeeab6.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..9aa6a15b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,14 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
+          // the list is re-parsed from its start, so the enclosing paragraph must not
+          // make it look like a list interrupting that paragraph
+          const outerLastToken = this.lexer.state.lastToken;
+          this.lexer.state.lastToken = undefined;
+          const outerTop = this.lexer.state.top;
           const newToken = this.list(newText)!;
+          this.lexer.state.top = outerTop;
+          this.lexer.state.lastToken = outerLastToken;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Reported input:** the full input now gives exactly the expected HTML, with no "An error occurred".
- **Extra inputs:** I ran about 27 other inputs, each with default GFM, `gfm:false` and `pedantic:true` (all with `silent:true`). None threw or returned the error page. Their outputs looked sensible when I read them, but I only compared the six reported cases against the expected HTML.
- **What the extra inputs covered:**
  - Start numbers `0`, `1` and `12345678`.
  - `)` delimiters.
  - Empty items.
  - Ordered-list parents.
  - An empty parent item.
  - Nested quotes.
  - Lazy continuation lines.
  - Following headings, blockquotes, `-` items and fences.
  - Lists inside a quote inside a quote.
- **Files:** I only added probe scripts under `.crew/probe/`. Running `npm run build:esbuild` also rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 77 s.
