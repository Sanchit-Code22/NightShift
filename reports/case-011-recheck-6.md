# Report: case-011

Run: case-011-20261223130350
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
The repro now exits 0. The spec tests (2059) and unit tests (288) all pass. I didn't run lint or the type check.

**Cause:** In `Tokenizer.blockquote`, a lazy continuation line after a nested list makes the blockquote re-lex the list with `this.list(...)`. That re-lex caused two problems:

- **Crash:** `state.lastToken` still held the enclosing list item's `text` token. `list()` has a guard that rejects an ordered list not starting at 1 when it would interrupt a paragraph, and that guard fired. So `list()` returned `undefined`, and the blockquote then read `.raw` on it and threw `Cannot read properties of undefined (reading 'raw')`.
- **Wrong output once the crash was fixed:** `list()` also sets `state.top = false`, and the nested `blockTokens` call resets it to `true`. That left `top` wrong for the rest of the enclosing item. The trailing `c` came out as `<p>c</p>` instead of plain text.

**Fix:** I changed `src/Tokenizer.ts` in the list-continuation branch of `blockquote`. Around the `this.list(newText)` call, it clears `state.lastToken` and then restores it. It also restores `state.top` to its earlier value afterwards.

I didn't edit `lib/`. I rebuilt it with `npm run build:esbuild`, which is what the repro and tests run against.

The fix is verified. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0 with all four steps passing.

The change is in `src/Tokenizer.ts`, in the list-continuation branch of `blockquote`. It clears `state.lastToken` and restores `state.top` around the nested `this.list()` call. I didn't run lint or the type check.

## Fix
Branch crew/case-011-20261223130350, commit 5a923c7b6c63f54db38b95de5ffd817198e58752.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..8b4143fc 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,13 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
+          // the list is re-tokenized from its start, so the outer lastToken must not apply
+          const outerLastToken = this.lexer.state.lastToken;
+          this.lexer.state.lastToken = undefined;
           const newToken = this.list(newText)!;
+          this.lexer.state.lastToken = outerLastToken;
+          // list() leaves state.top changed; restore it for the enclosing block
+          this.lexer.state.top = top;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

The fix held. I found no crashes, and the six given inputs matched the expected output. I ran about 20 extra inputs under `{silent:true}`, `{silent:true, gfm:false}` and `{silent:true, pedantic:true}`. None produced an "An error occurred" result.

The extra inputs included:
- Consecutive list items inside a blockquote.
- Loose items.
- Following `- d`, `---` and `# h` lines.
- An ordered parent list.
- `1)` delimiters.
- An 11-digit start number.
- A fenced code block inside the blockquote.

I did not read every line of the output for the `gfm:false` and `pedantic` runs. The tool trimmed it, and I only searched all three runs for the error text.

The main-option results looked correct to me. Two examples:
- `- a\n  > 2. b\n  > 3. c\nd` gives `<li>b</li><li>c d</li>`.
- An 11-digit start number is treated as paragraph text.

I did not check these against a reference parser.

Running `npm run build:esbuild` rewrote the git-ignored files in `lib/`. I changed nothing else except the scripts under `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 95 s.
