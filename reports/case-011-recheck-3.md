# Report: case-011

Run: case-011-20261223075053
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
I fixed the crash, and `.crew/repro.mjs` now exits 0. The spec tests (2059) and unit tests (288) all pass.

**Cause:** Both the crash and a second bug came from the branch of `blockquote()` in `src/Tokenizer.ts` that re-lexes a list inside a blockquote.

- **Crash:** `this.list(newText)` ran while `lexer.state.lastToken` still held the outer list item's `text` token. `list()` then treated the list as unable to interrupt a paragraph and returned `undefined`. That happens for `2.`, `0.` and empty `-` items, because only a bullet or `1.` can interrupt a paragraph. `newToken.raw` then threw "Cannot read properties of undefined (reading 'raw')".
- **Wrong output after the fix:** the nested `list()` call leaves `state.top` set to `true`. The lazy line `c` was then lexed as a `<p>` paragraph instead of plain text in the tight list item.

**Fix:** In that branch I clear `state.lastToken` around the `list()` call and restore it afterwards. I also restore `state.top` after the call.

`npm run test:lint` fails on `.crew/repro.mjs` (a spacing rule at line 27). I didn't touch that file, and `eslint` on `src/Tokenizer.ts` reports nothing.

- **The failure:** the only error is `Unexpected space before function parentheses` at line 27 of `.crew/repro.mjs`. That is the task's repro harness, which I didn't edit. `git status` shows `src/Tokenizer.ts` as the only modified file. I'm leaving the harness alone, since the rules say not to change test files.
- **My change:** `eslint` on `src/Tokenizer.ts` and `src` reports nothing.
- **What I did:** in `src/Tokenizer.ts`, the list branch of `blockquote()` now clears `state.lastToken` around the nested `this.list(...)` call and restores it afterwards. It also restores `state.top` after the call. The crash came from `list()` returning `undefined` because the outer item's `text` token was still `lastToken`.
- **Other checks:** `.crew/repro.mjs` exits 0 with the expected output. T

## Fix
Branch crew/case-011-20261223075053, commit 63c77d3d833ef2dc589ba691784457f2389459a2.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..cc4ea735 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,12 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
+          // the list is re-lexed inside the blockquote, not after the outer paragraph text
+          const outerLastToken = this.lexer.state.lastToken;
+          this.lexer.state.lastToken = undefined;
           const newToken = this.list(newText)!;
+          this.lexer.state.lastToken = outerLastToken;
+          this.lexer.state.top = top;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran about 23 new inputs under `{silent:true}`, `{silent:true,gfm:false}` and `{silent:true,pedantic:true}`. None produced "An error occurred", and all three runs gave correct-looking output. I read the output by eye and didn't diff it against a reference parser.

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The build rewrote the git-ignored files in `lib/`.

- **Reported case:** The six inputs from the report render as expected under the `{silent:true}` options from the report. I only read the first five of those outputs and the shaped output elided the rest, so the sixth (`- a / > 2. b / > c / d`) was not checked separately. A similar input, `> 2. b` then `> 3. c` then `d`, gave `<li>c d</li>` in the second item, which looks right.
- **Similar and nested inputs:**
  - Other start numbers (`1.`, `0.`, `12345678.`) and a plain `- b` item inside the blockquote.
  - A `1.` outer list.
  - A top-level blockquote.
  - A blank `>` line before the item, and a nested blockquote inside the item.
  - A following `- c` sibling item.
  - A hard-indented continuation line.
- **Interruptions:** A blank line, `---`, `# h` and a code fence after the item all broke the lazy continuation or rendered sanely, and none crashed.
- **`2.)` delimiter:** `> 2.) b` renders as a paragraph. That is the same as plain `2.) b` at the top level, so it is existing marked behaviour and not caused by the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 96 s.
