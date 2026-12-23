# Report: case-045

Run: case-045-20261222233619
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
expected: "<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a *b*\"></p>\n"
actual:   "<p><img src=\"image.png\" alt=\"a *b*\"></p>\n<p><img src=\"image.png\" alt=\"a **b**\"></p>\n<p><img src=\"image.png\" alt=\"a `b`\"></p>\n<p><img src=\"image.png\" alt=\"a **b**\"></p>\n<p><img src=\"image.png\" alt=\"a **b**\"></p>\n<p><img src=\"image.png\" alt=\"a **b**\"></p>\n<p><img src=\"image.png\" alt=\"a `*b*`\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is f9fa5bb70b; older ones cannot be built).

## Cause
Image alt text now flattens nested inline tokens, so your seven examples render as expected. `node .crew/repro.mjs` exits 0 ("PASS: output is as expected"), and the 1945 spec and unit tests pass with none failing. I didn't run lint or `npm run test:types`. `npx tsc --noEmit` printed nothing.

**Cause:** the image renderer builds `alt` by calling `parser.parseInline(tokens, textRenderer)`. `TextRenderer` returns each token's raw `text` for `strong`, `em`, `del` and `link`, instead of recursing into the nested tokens. So the markers stayed in the alt text (`a **b**` and so on).

**Fix:** in `_Parser.parseInline` (`src/Parser.ts`), when the renderer is the text renderer and the token is `strong`, `em`, `del`, `link` or `image` with child tokens, it now recurses into those tokens. Codespan content is still kept as written, which gives `a *b*` for the last example.

The full chain `npm run build:esbuild && npm run test:specs && npm run test:unit && npx tsc --noEmit` exited 0. The spec output shows `fail 0`, and the unit run shows 213 of 213 passing. The output was truncated in the middle, so I didn't see the tail of the spec run or the `tsc` output directly. The exit 0 covers them.

The fix is the one I described earlier: `_Parser.parseInline` in `src/Parser.ts` now flattens nested inline tokens for image alt text.

## Fix
Branch crew/case-045-20261222233619, commit c880318b15487d06a8721bf4bf22ec305b55b232.
Changed files: src/Parser.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index 1fa984a2..abad38d5 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -144,6 +144,14 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
 
       const token = anyToken as MarkedToken;
 
+      // plain-text rendering: flatten nested inline tokens instead of using raw text
+      if (renderer === this.textRenderer
+        && (token.type === 'strong' || token.type === 'em' || token.type === 'del' || token.type === 'link' || token.type === 'image')
+        && token.tokens) {
+        out += this.parseInline(token.tokens, renderer);
+        continue;
+      }
+
       switch (token.type) {
         case 'escape': {
           out += renderer.text(token);

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran about 22 new inputs, each with `{silent:true}` and with default options. All of them gave the right output.

The inputs covered:
- **Nested styles:** nested strong, em, del, code, links and images inside alt text, including a link or image nested inside an image.
- **Escaping:** escaped characters, HTML entities and raw HTML. For example `<b>` stays escaped as `&lt;b&gt;`, and `&amp;` stays `&amp;`.
- **Other forms:** reference-style images (`![**a**][r]`) and an image with a title. Also an image inside a link, an empty `<>` href, and a newline inside the alt text.
- **Mixed inline text:** `$**a**$` gives `$a$`, and `**a** ~~b~~ \`c\`` gives `a b c`.

All 7 inputs from the report give the expected output. The last one keeps its literal `*b*` (`alt="a *b*"`), as expected.

The existing spec and unit tests also pass (1945 pass, 0 fail).

I found one oddity: a hard line break in alt text (`a  \nb **c**`) gives `ab c`. The fix doesn't cause it. It isn't part of the expected output, so I didn't count it as a failure.

The fix is a flattening branch added to the plain-text rendering path in `src/Parser.ts`. My probe script is `.crew/probe/a.mjs`. `npm run build:esbuild` rewrote the git-ignored files in `lib/`; I changed nothing else.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
