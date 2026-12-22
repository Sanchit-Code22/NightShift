# Report: case-015

Run: case-015-20261222181148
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
expected: "<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&amp;#38;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&amp;copy;&amp;#x26;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?q=&quot;a&quot;&amp;amp;&#39;b&#39;\"></p>\n<p><img src=\"u\" alt=\"mailto:a&amp;amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"a https://example.com/?a=1&amp;amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;amp;b=2\"></p>\n<p><img src=\"u\" alt=\"a&amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n"
actual:   "<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&#38;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&copy;&#x26;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?q=&quot;a&quot;&amp;&#39;b&#39;\"></p>\n<p><img src=\"u\" alt=\"mailto:a&amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"a https://example.com/?a=1&amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;b=2\"></p>\n<p><img src=\"u\" alt=\"a&amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 288349d9b6; older ones cannot be built).

## Cause
I fixed the bug and the repro now passes. The combined check you listed still fails as written, for two reasons that aren't in my source change.

**Cause:** every `&` inside an autolink is literal, and normal links escape it that way. Image alt text used the autolink's raw text instead, so `&amp;`, `&#38;` and `&copy;` were mistaken for existing entities and not escaped.

**Fix:** in `src/Renderer.ts`, `imageTextTokens` now fully escapes autolink text before building the alt attribute. It works on copies, so the token tree doesn't change.

**Checks:**

| Check | Result |
|---|---|
| `.crew/repro.mjs` | Passes |
| Spec tests | All 2049 pass |
| Unit tests | All 275 pass |
| UMD test | Passes |
| Type check (`tsc`) | Passes after `npm run build` |
| Lint, excluding `.crew/` | Passes |

- **Type check in the combined command:** it fails there because `build:esbuild` doesn't generate the type declarations the type tests need. `npm run build` does.
- **`attw`, the second half of `test:types`:** I didn't run it. Its `-P` flag runs `npm pack`, which you ruled out.
- **Lint:** `npm run test:lint` reports one spacing error at line 27 of `.crew/repro.mjs`. I didn't change it, because it's a test file.

I didn't add a new spec test, so as not to touch test files.

## Fix
Branch crew/case-015-20261222181148, commit 481d1236b7860c6b4560f313ca1464b16affc1cb.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index d936895d..e7234ce4 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -8,13 +8,19 @@ import type { MarkedOptions } from './MarkedOptions.ts';
 import type { Token, Tokens } from './Tokens.ts';
 import type { _Parser } from './Parser.ts';
 
-// Literal code and escaped punctuation must survive the later alt-attribute
-// escaping. Copy tokens so rendering the image cannot change the token tree.
+// Literal code, escaped punctuation and autolinks must survive the later
+// alt-attribute escaping. Copy tokens so rendering the image cannot change the
+// token tree.
 function imageTextTokens(tokens: Token[]): Token[] {
   return tokens.map((token) => {
     if (token.type === 'codespan' || token.type === 'escape') {
       return { ...token, text: escapeHtmlEntities(token.text, true) };
     }
+    if (token.type === 'link' && token.autolink) {
+      // as in link(), every `&` in an autolink is literal
+      const text = escapeHtmlEntities(token.text, true);
+      return { ...token, tokens: [{ type: 'text', raw: token.raw, text }] };
+    }
     if ('tokens' in token && token.tokens) {
       return { ...token, tokens: imageTextTokens(token.tokens) };
     }

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix on the reported bug: autolinks in image alt text now keep their `&` literal.

**What passed**
- The repro passes, as do the spec tests (2049/2049) and unit tests (275/275).
- Alt text stayed correct in nested images, links inside images, reference images, headings, tables, emphasis and raw `<pre>`/`<a>` contexts, and bare URLs after `</a>`. A subset also passed with `pedantic` and `gfm: false`.
- Rendering left the token tree unchanged.
- I compared alt text with the matching link's text on 30,716 random autolinks. There were 329 mismatches, all containing `\[` or `\]`.

**Older bug, not caused by this fix**
`![<https://e.com/\]>](u)` gives `alt="https://e.com/]"`, while `<https://e.com/\]>` displays the backslash. `\[` behaves the same way. The build from before the fix gives the same alt. The likely cause is the bracket-unescaping of image labels in `Tokenizer.ts`, not the alt escaping.

**Behaviour changes for extensions**
The fix builds the alt text from the autolink's `text` and ignores its child tokens. This affects only images that contain autolinks:
- A `walkTokens` hook that edits child `text` tokens no longer changes the alt. Normal link rendering already ignored those edits.
- A `walkTokens` hook that edits `link.text` now does change the alt.
- A `text` renderer extension that reads `token.raw` now gets `<https://…>` with the angle brackets, where it used to get the bare URL. This is a small regression. Setting `raw: token.text` in `imageTextTokens` in `src/Renderer.ts` should fix it, though I haven't tried that.

I changed no source or test files. My scripts are in `.crew/probe/`, along with a copy of the pre-fix build in `.crew/probe/base/` for comparison. The requested build also rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

I re-ran the checks separately: the spec tests, unit tests and repro all exit 0. The findings and verdict above are unchanged.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 142 s.
