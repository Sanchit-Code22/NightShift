# Report: case-013

Run: case-013-20261222225402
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
x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<p><a href=\"%C2%A0/url%C2%A0\" title=\"title\">x</a></p>\n<p><a href=\"/url\" title=\"title\">x</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is c732dd2221; older ones cannot be built).

## Cause
Link and image destinations lost non-ASCII whitespace at their edges. This included NBSP, U+1680, U+2003, U+2028, U+2029, U+202F, U+3000 and U+FEFF. `Tokenizer.link` in `src/Tokenizer.ts` used `String.prototype.trim()`, which strips all Unicode whitespace. CommonMark only allows spaces, tabs and newlines around a destination.

I replaced the three `.trim()` calls in `link` (`trimmedUrl`, the `cap[0]` trim, and the `href` trim) with a regex that strips only `[ \t\n]`.

`node .crew/repro.mjs` now prints PASS. `npm run test:specs` was cut off by `tail -8`, so I didn't see its result. Unit tests pass: 2053 of 2053.

The bug is fixed, and the full check now passes. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when I ran it on its own. The earlier repro run already printed PASS.

The cause was in `Tokenizer.link` in `src/Tokenizer.ts`. It used `.trim()`, which strips every Unicode whitespace character, including NBSP, U+3000 and U+FEFF. CommonMark only allows spaces, tabs and newlines around a link destination. I replaced the three `.trim()` calls with a regex that strips only `[ \t\n]`.

## Fix
Branch crew/case-013-20261222225402, commit d4946637fa682eea06f68b349af778b8437f044e.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3b2cc1ea..e78186ad 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -937,7 +937,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         return;
       }
 
-      const trimmedUrl = cap[2].trim();
+      const trimmedUrl = cap[2].replace(/^[ \t\n]+|[ \t\n]+$/g, '');
       if (!this.options.pedantic && this.rules.other.startAngleBracket.test(trimmedUrl)) {
         // commonmark requires matching angle brackets
         if (!(this.rules.other.endAngleBracket.test(trimmedUrl))) {
@@ -961,7 +961,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           const start = cap[0].indexOf('!') === 0 ? 5 : 4;
           const linkLen = start + cap[1].length + lastParenIndex;
           cap[2] = cap[2].substring(0, lastParenIndex);
-          cap[0] = cap[0].substring(0, linkLen).trim();
+          cap[0] = cap[0].substring(0, linkLen).replace(/^[ \t\n]+|[ \t\n]+$/g, '');
           cap[3] = '';
         }
       }
@@ -985,7 +985,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         title = cap[3] ? cap[3].slice(1, -1) : '';
       }
 
-      href = href.trim();
+      href = href.replace(/^[ \t\n]+|[ \t\n]+$/g, '');
       if (this.rules.other.startAngleBracket.test(href)) {
         if (this.options.pedantic && !(this.rules.other.endAngleBracket.test(trimmedUrl))) {
           // pedantic allows starting angle bracket without ending angle bracket

```

## Second opinion
Verdict: HOLDS

I found no input that breaks the fix. I rebuilt with `npm run build:esbuild` and ran `.crew/probe/a.mjs`.

I tried NBSP, U+1680, U+2003, U+2028, U+2029, U+202F, U+3000 and U+FEFF. Each went in front of, after and on both sides of the destination, for links and images, with and without `"title"` or `'a b'` titles, and inside `<...>` destinations. Every one gave the expected percent-encoded href or src (for example `%C2%A0/url`), with the Unicode space kept and not trimmed.

The regression checks also passed:
- **ASCII space and tab:** still trimmed, including around a title.
- **Newlines:** a destination split across lines still resolves.
- **`<>`, `[x]()` and `[x]( )`:** still give an empty href.
- **`< >`:** still gives `%20`.
- **VT and FF unbracketed:** these stay plain text. In `<...>` they encode as `%0B` and `%0C`.

One gap, which I did not confirm as pre-existing because I could not compare against the old build without touching files: a reference definition like `[r]: NBSP/u NBSP` is not recognised as a definition. This is outside the reported inputs.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 53 s.
