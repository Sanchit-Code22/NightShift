# Report: case-013

Run: case-013-20261223145615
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
x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<p><a href=\"%C2%A0/url%C2%A0\" title=\"title\">x</a></p>\n<p><a href=\"/url\" title=\"title\">x</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is c732dd2221; older ones cannot be built).

## Cause
Repro passes, and all spec tests (2053) and unit tests still pass.

**Cause:** The link tokenizer in `src/Tokenizer.ts` used JS `String.prototype.trim()` on the link destination. `trim()` strips all Unicode whitespace, including NBSP, U+1680, U+2003, U+2028, U+2029, U+202F, U+3000 and U+FEFF. CommonMark only allows ASCII space, tab and newline around a destination. So those characters were wrongly dropped from `href`/`src`.

**Fix:** In `Tokenizer.link`, I replaced the three `.trim()` calls (`trimmedUrl`, the `cap[0]` trim, and `href`) with a regex that strips only `[ \t\n]`.

I didn't run lint, the type check or the UMD/CJS tests. Only the repro, `test:specs` and `test:unit` were run.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit`, run on its own, exited 0. That run didn't cover the repro. Earlier `node .crew/repro.mjs` printed "PASS: output is as expected" and exited 0, and nothing has changed since.

## Fix
Branch crew/case-013-20261223145615, commit 213b76d0b2276ff8fc68e00087dbfc25f5d8eb60.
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
Verdict: COULD_NOT_CHECK

The second opinion could not check this fix, because the Tirion call failed. Nobody tried to break the fix with new inputs, so it gets 0 of 15 points for this part.

exit 1: error: non-interactive prompt requested permission; rerun with --prompt-permission-mode auto-approve-ask to answer every Ask in this run with Allow/Once, or settle this call durably by adding its rules to your User or Local settings: `[permissions]` `allow = ["Bash(cat *)", "Bash(node .crew/probe/b.

## Tirion permissions
- second-opinion (run 2): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 2. Active time: 74 s.
