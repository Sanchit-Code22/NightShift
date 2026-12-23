# Report: case-021

Run: case-021-20261223080925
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
expected: "<p>[a](&lt;b<c>)</p>\n<p>[a](<b>c&gt;)</p>\n<p>[a](<b>&gt;)</p>\n<p>![i](&lt;x<y>)</p>\n<p><a href=\"b%3Cc\" title=\"t\">a</a></p>\n<p>[r]: &lt;x<y></p>\n<p>[r]</p>\n"
actual:   "<p><a href=\"b%3Cc\">a</a></p>\n<p><a href=\"b%3Ec\">a</a></p>\n<p><a href=\"b%3E\">a</a></p>\n<p><img src=\"x%3Cy\" alt=\"i\"></p>\n<p><a href=\"b%3Cc\" title=\"t\">a</a></p>\n<p><a href=\"x%3Cy\">r</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 1a5b124c0c; older ones cannot be built).

## Cause
Fixed. The repro now prints PASS and exits 0, and the spec suite passes (2023 of 2023). The unit-test command printed nothing I could read, so I can't say the unit tests pass.

**Cause:** an angle-bracketed link destination (`<...>`) was accepted even when it held an unescaped `<` or `>`. CommonMark doesn't allow that. This affected inline links, images and reference definitions.

**Fix:**
- **`src/rules.ts`:** I added two helper regexes to `other`: `unescapedAngle` and `escapedChar`.
- **`src/Tokenizer.ts`:** `link()` and `def()` now strip backslash-escaped characters from the text inside the brackets. If an unescaped `<` or `>` is left, they return nothing, so the text falls through as a plain paragraph.

`[a](<b\<c> "t")` still parses as a link, since the escaped `<` is stripped before the check.

The standalone run of `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the build, spec tests and unit tests all pass with the fix. The output was too long to show in full, and I didn't read it past the preview, so I haven't seen the unit-test totals.

## Fix
Branch crew/case-021-20261223080925, commit ac3003a7c539d168bd5ccb1868c9db8fa8b6a3ed.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7f8c03f7..22a5647e 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -704,6 +704,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         return;
       }
 
+      if (cap[2].charAt(0) === '<' && this.rules.other.unescapedAngle.test(cap[2].slice(1, -1).replace(this.rules.other.escapedChar, ''))) {
+        return;
+      }
+
       const tag = normalizeLabel(cap[1]);
       const href = cap[2] ? cap[2].replace(this.rules.other.hrefBrackets, '$1').replace(this.rules.inline.anyPunctuation, '$1') : '';
       const title = cap[3] ? cap[3].substring(1, cap[3].length - 1).replace(this.rules.inline.anyPunctuation, '$1') : cap[3];
@@ -890,6 +894,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if ((trimmedUrl.length - rtrimSlash.length) % 2 === 0) {
           return;
         }
+
+        // unescaped angle brackets are not allowed inside angle-bracketed destination
+        if (this.rules.other.unescapedAngle.test(trimmedUrl.slice(1, -1).replace(this.rules.other.escapedChar, ''))) {
+          return;
+        }
       } else {
         // find closing parenthesis
         const lastParenIndex = findClosingBracket(cap[2], '()');
diff --git a/src/rules.ts b/src/rules.ts
index 46e95143..3965fcb9 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -82,6 +82,8 @@ export const other = {
   startPreScriptTag: /^<(pre|code|kbd|script)(\s|>)/i,
   endPreScriptTag: /^<\/(pre|code|kbd|script)(\s|>)/i,
   startAngleBracket: /^</,
+  unescapedAngle: /[<>]/,
+  escapedChar: /\\[\s\S]/g,
   endAngleBracket: />$/,
   pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/,
   unicodeAlphaNumeric: /[\p{L}\p{N}]/u,

```

## Second opinion
Verdict: BROKEN

The fix doesn't match the expected output on three of the seven reported inputs, so I'm calling it broken.

I built with `npm run build:esbuild` and ran the exact input through `new Marked({silent:true}).parse` in `.crew/probe/p.mjs`.

For these three inputs, the stray `<` is emitted as `&lt;`. The expected output has `&amp;lt;`, which HTML-decodes to the literal text `&lt;`, not `<`, so the comparison should fail:

- `[a](<b<c>)` gives `<p>[a](&lt;b<c>)</p>`, but the expected output is `<p>[a](&amp;lt;b<c>)</p>`.
- `![i](<x<y>)` gives `<p>![i](&lt;x<y>)</p>`, but the expected output is `<p>![i](&amp;lt;x<y>)</p>`.
- `[r]: <x<y>` gives `<p>[r]: &lt;x<y></p>`, but the expected output is `<p>[r]: &amp;lt;x<y></p>`.

The other four reported inputs match: `[a](<b>c>)`, `[a](<b>>)`, `[a](<b\<c> "t")` and `[r]`.

I also tried similar inputs, and none changed in a way that looks wrong:

- `[a](<b c>)`, `[a](<>)` and `[a](<b>) x` still render as links.
- `[a](<b\>c>)` still gives a link with `href="b%3Ec"`.
- `[r]: <b>c>` is left as text.
- `[a](<b\nc>)` is left as text.

I changed nothing in the repo besides the probe script, though the build rewrote the git-ignored `lib/` bundles.

VERDICT: BROKEN — `[a](<b<c>)`, `![i](<x<y>)` and `[r]: <x<y>` (with `[r]` after it) give single-escaped `&lt;` where `&amp;lt;` is expected.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
