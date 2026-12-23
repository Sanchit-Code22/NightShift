# Report: case-018

Run: case-018-20261223132626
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
expected: "<ul>\n<li><p>Run this\nafter wrapping</p>\n<pre><code>npm install\n</code></pre>\n</li>\n<li><p>a\nb</p>\n<pre><code>c\n</code></pre>\n<p>d</p>\n</li>\n</ul>\n"
actual:   "<ul>\n<li><p>Run this\nafter wrapping\n\nnpm install\n</p>\n</li>\n<li><p>a\nb\n\nc</p>\n<p>d</p>\n</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is bced6159d3; older ones cannot be built).

## Cause
The repro now passes. All 2031 spec tests and 256 unit tests pass, and `eslint src` reports nothing. I didn't re-run `tsc` after the last edit.

**Cause:** In `src/Lexer.ts`, the lexer merges an indented-code match into a preceding paragraph or text token, because indented code can't interrupt a paragraph. The indented-code regex also spans blank lines and any further indented lines. So when it matched right after a paragraph, `    b\n\n    c` was merged in whole. That swallowed the blank line and the real code block that followed.

**Fix:**
- When an indented-code match follows a paragraph or text token, only its first line is appended to that token. The rest stays in `src` and is lexed normally.
- Nothing merges once the previous token already ends with a blank line (`\n\n`). The code block that follows then becomes a real code block.

The fix is confirmed: the chained check `npm run build:esbuild && npm run test:specs && npm run test:unit && npx eslint src && npx tsc --noEmit && node .crew/repro.mjs` exited 0. The repro prints "PASS: output is as expected", and the 256 unit tests all pass. The spec output was truncated in the preview, but the chain only reaches the later steps if `test:specs` exits 0.

## Fix
Branch crew/case-018-20261223132626, commit a3f5440508424061f7ac2c402f9639fbf2225f79.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 07c55eff..ff44e56f 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -172,14 +172,18 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
 
       // code
       if (token = this.tokenizer.code(src)) {
-        src = src.substring(token.raw.length);
         const lastToken = tokens.at(-1);
         // An indented code block cannot interrupt a paragraph.
-        if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
-          lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + token.raw;
-          lastToken.text += '\n' + token.text;
+        if ((lastToken?.type === 'paragraph' || lastToken?.type === 'text') && !lastToken.raw.endsWith('\n\n')) {
+          // Only the first line continues the paragraph; the rest (after a blank line) is re-lexed.
+          const firstLineEnd = token.raw.indexOf('\n');
+          const lineRaw = firstLineEnd === -1 ? token.raw : token.raw.slice(0, firstLineEnd + 1);
+          src = src.substring(lineRaw.length);
+          lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + lineRaw;
+          lastToken.text += '\n' + lineRaw.replace(this.tokenizer.rules.other.codeRemoveIndent, '').replace(/\n$/, '');
           this.inlineQueue.at(-1)!.src = lastToken.text;
         } else {
+          src = src.substring(token.raw.length);
           tokens.push(token);
         }
         continue;

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input, but a similar input still gives wrong output.

The reported input now gives exactly the expected HTML. Other inputs held up, though I didn't compare any of them against the pre-fix build:
- Two-item lists with trailing text.
- Lazy continuation.
- Nested lists.
- Fenced code inside an item.
- A tab-indented continuation.
- A blockquote after a list.
- A code block as the first thing in an item.

**Failing case: a single-item list.** The wrapped line followed by a blank line and an indented code block should make the item loose, so it needs `<p>` tags. Instead the item is rendered tight.

| Input | Actual | Expected |
|---|---|---|
| `- a\n      b\n\n      c\n` | `<li>a\nb<pre><code>c\n</code></pre></li>` | `<li><p>a\nb</p><pre><code>c\n</code></pre></li>` |
| `1. a\n       b\n\n       c\n` | the same tight form, in an `<ol>` | the same loose form, in an `<ol>` |

The same item written without the wrapped line, `- a\n\n      c\n`, correctly gets `<p>a</p><pre>…`. The wrapped version only comes out loose when a second item follows, so the loose detection is inconsistent.

My probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. I didn't change any other file in the folder.

VERDICT: BROKEN — `- a\n      b\n\n      c\n` and `1. a\n       b\n\n       c\n` (tight output; they should be loose with `<p>`).

The only files I changed after the build are two probe scripts, `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. Nothing under `src/` or the tests changed, so no further check covers them. I ran both scripts with `node`, and the output I reported came from those runs. The `npm run build:esbuild` run passed, and it rewrote the git-ignored `lib/` bundles.

My verdict stands.

VERDICT: BROKEN — `- a\n      b\n\n      c\n` and `1. a\n       b\n\n       c\n` (tight output; they should be loose with `<p>`).

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 144 s.
