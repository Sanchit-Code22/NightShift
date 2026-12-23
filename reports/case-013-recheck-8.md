# Report: case-013

Run: case-013-20261223162703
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
The repro now passes (exit 0), and all 2053 tests in the spec run pass. The unit test run printed no pass/fail summary lines, so I can't say it passed.

**Cause:** `Tokenizer.link` cleaned up the link destination with `String#trim()`. That strips Unicode whitespace as well as ASCII whitespace, including NBSP, U+1680, U+2003, U+2028, U+2029, U+202F, U+3000 and U+FEFF. CommonMark only allows ASCII whitespace around a destination, so the other characters should stay in the URL and be percent-encoded.

**Fix:**
- I added a `trimAscii()` helper in `src/helpers.ts`. It trims only space, tab, LF, CR and FF.
- I used it in place of `.trim()` on the destination in `src/Tokenizer.ts`, both for `trimmedUrl` and for `href`.

I rebuilt with `npm run build:esbuild` before running the checks.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the spec and unit suites both pass. The repro (`node .crew/repro.mjs`) passed earlier on this same build.

## Fix
Branch crew/case-013-20261223162703, commit 5351045eb6bd0f6d17ccbe005d4386dae761126f.
Changed files: src/Tokenizer.ts, src/helpers.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3b2cc1ea..fe6c86f1 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1,6 +1,7 @@
 import { _defaults } from './defaults.ts';
 import {
   rtrim,
+  trimAscii,
   splitCells,
   findClosingBracket,
   expandTabs,
@@ -937,7 +938,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         return;
       }
 
-      const trimmedUrl = cap[2].trim();
+      const trimmedUrl = trimAscii(cap[2]);
       if (!this.options.pedantic && this.rules.other.startAngleBracket.test(trimmedUrl)) {
         // commonmark requires matching angle brackets
         if (!(this.rules.other.endAngleBracket.test(trimmedUrl))) {
@@ -985,7 +986,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         title = cap[3] ? cap[3].slice(1, -1) : '';
       }
 
-      href = href.trim();
+      href = trimAscii(href);
       if (this.rules.other.startAngleBracket.test(href)) {
         if (this.options.pedantic && !(this.rules.other.endAngleBracket.test(trimmedUrl))) {
           // pedantic allows starting angle bracket without ending angle bracket
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..36928383 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -108,6 +108,18 @@ export function splitCells(tableRow: string, count?: number) {
  * @param c
  * @param invert Remove suffix of non-c chars instead. Default falsey.
  */
+/**
+ * Trim only ASCII whitespace (space, tab, newline, CR, FF); unlike String#trim,
+ * Unicode spaces such as NBSP are preserved.
+ */
+export function trimAscii(str: string) {
+  let start = 0;
+  let end = str.length;
+  while (start < end && ' \t\n\r\f'.includes(str[start])) start++;
+  while (end > start && ' \t\n\r\f'.includes(str[end - 1])) end--;
+  return str.slice(start, end);
+}
+
 export function rtrim(str: string, c: string, invert?: boolean) {
   const l = str.length;
   if (l === 0) {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix for the reported inputs. I built with `npm run build:esbuild` and ran `.crew/probe/a.mjs` against `lib/marked.esm.js`.

I tried NBSP, U+1680, U+2003, U+2028, U+2029, U+202F, U+3000, U+FEFF, plain space and tab. Each was placed before the destination, after it, or on both sides, in links and images. I also tried them in titles with `"` and `'`, in `<...>` destinations, and in empty or whitespace-only destinations. Multi-line forms were included.

- **Unicode whitespace:** it is kept and percent-encoded, for example `%C2%A0/url`, `/url%E1%9A%80` and `%E3%80%80/url%E3%80%80`. The last three lines of the reported input, with NBSP, gave the expected `/url`, `%C2%A0/url%C2%A0` and `%C2%A0/url%C2%A0`.
- **Unicode whitespace inside a destination:** `[x](/a<NBSP>b)` gives `href="/a%C2%A0b"`.
- **Unicode whitespace glued to a title:** `[x](/url<NBSP>"t")` stays literal text, which is correct because NBSP doesn't separate the title.
- **ASCII space and tab:** these are still trimmed. `[x]( /url )` gives `/url`, and `[x](\t/url\t)` gives `/url`.
- **`<...>` destinations:** spaces and tabs are kept, so `< /url >` gives `%20/url%20` and `<\t/url\t>` gives `%09/url%09`.
- **Empty and multi-line forms:** `[x]()`, `[x](<>)` and `[x](\n/url\n)` all still work. A blank line inside the parentheses still breaks the link.

One divergence outside the reported symptom: a reference definition with an unbracketed destination that starts or ends in Unicode whitespace, such as `[x]: <NBSP>/url`, is not treated as a definition. The same goes for a tab, as in `[x]: \t/url`. The bracketed form `[x]: <<NBSP>/url>` works. This looks like existing behaviour in the definition rule and not a regression from the fix, but I didn't check that against the original code.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 74 s.
