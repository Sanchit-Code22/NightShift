# Report: case-013

Run: case-013-20261222213807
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
Fixed. The repro passes, the spec tests pass (2053 of 2053), and I ran no other test suites.

**Cause:** The link tokenizer in `src/Tokenizer.ts` used `String.prototype.trim()` on the link destination. That also strips Unicode whitespace (NBSP, U+1680, U+2003, U+2028/2029, U+202F, U+3000, BOM). CommonMark only allows spaces, tabs and newlines around a destination, so those characters should stay in the href, where they get percent-encoded.

**Fix:** I added an `asciiTrim` helper that trims only space, tab, `\n` and `\r`. It replaces the three `.trim()` calls in `link()`: on `cap[2]`, on `cap[0]` after the closing-paren fix-up, and on `href`.

## Fix
Branch crew/case-013-20261222213807, commit 60c8cfba10aae84de7b9b6bd9ebccc004e0f7658.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3b2cc1ea..efdce3b5 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -160,6 +160,15 @@ function isLabelEndInsideToken(src: string, label: string, labelStart: number, r
 /**
  * Tokenizer
  */
+// trim only markdown whitespace (space, tab, newline), not unicode spaces
+function asciiTrim(str: string) {
+  let start = 0;
+  let end = str.length;
+  while (start < end && (str[start] === ' ' || str[start] === '\t' || str[start] === '\n' || str[start] === '\r')) start++;
+  while (end > start && (str[end - 1] === ' ' || str[end - 1] === '\t' || str[end - 1] === '\n' || str[end - 1] === '\r')) end--;
+  return str.slice(start, end);
+}
+
 export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
   options: MarkedOptions<ParserOutput, RendererOutput>;
   rules!: Rules; // set by the lexer
@@ -937,7 +946,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         return;
       }
 
-      const trimmedUrl = cap[2].trim();
+      const trimmedUrl = asciiTrim(cap[2]);
       if (!this.options.pedantic && this.rules.other.startAngleBracket.test(trimmedUrl)) {
         // commonmark requires matching angle brackets
         if (!(this.rules.other.endAngleBracket.test(trimmedUrl))) {
@@ -961,7 +970,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           const start = cap[0].indexOf('!') === 0 ? 5 : 4;
           const linkLen = start + cap[1].length + lastParenIndex;
           cap[2] = cap[2].substring(0, lastParenIndex);
-          cap[0] = cap[0].substring(0, linkLen).trim();
+          cap[0] = asciiTrim(cap[0].substring(0, linkLen));
           cap[3] = '';
         }
       }
@@ -985,7 +994,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         title = cap[3] ? cap[3].slice(1, -1) : '';
       }
 
-      href = href.trim();
+      href = asciiTrim(href);
       if (this.rules.other.startAngleBracket.test(href)) {
         if (this.options.pedantic && !(this.rules.other.endAngleBracket.test(trimmedUrl))) {
           // pedantic allows starting angle bracket without ending angle bracket

```

## Second opinion
Verdict: HOLDS

The fix holds for the reported input and for every similar input I tried. One related case still differs from CommonMark, but it isn't a regression from this fix.

I rebuilt with `npm run build:esbuild`. The probes are in `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

**What I tried:**
- **Characters:** NBSP, U+1680, U+2002, U+2003, U+2028, U+2029, U+202F, U+3000, BOM, U+200B and NEL.
- **Positions:** leading, trailing, both, and inside the URL.
- **Link forms:** links, images, links with titles, and `<...>` destinations.
- **ASCII whitespace:** plain spaces, tabs and newlines are still trimmed, so those links still give `<a href="/url">`.

**What I saw:**
- NBSP and the other Unicode spaces are kept in the destination and percent-encoded, as expected. For example, `[x](NBSP/url)` gives `%C2%A0/url`.
- `[x](/url NBSP"t")` gives `/url%C2%A0%22t%22`. That agrees with CommonMark, since NBSP isn't a separator.
- Newlines around the destination (`[x](\n/url\n)`) still parse as before.
- `<…>` destinations with a title work, as in the expected output's last lines.
- U+000B and U+000C inside a plain destination make it not a link. That is the same as before and consistent with CommonMark.

**Divergence:**
- `[ref]\n\n[ref]: NBSP/url` (and a trailing NBSP, or one before the title) is not recognised as a reference definition. It comes out as plain text, and `[ref]` stays unlinked. CommonMark would treat NBSP as part of the destination.
- This is the reference-definition path, not the inline-link path the bug concerns. I didn't check the old code, so I'm assuming it was already like this.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 49 s.
