# Report: case-013

Run: case-013-20261222180717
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
The bug is fixed, and the repro, spec tests (2053), unit tests (288) and lint on the changed file have all passed; I'm writing up the result now.

**Cause:** `Tokenizer.link()` in `src/Tokenizer.ts` called JavaScript's `trim()` on the link destination. That strips all Unicode whitespace (non-breaking space, em space, U+FEFF and so on), but in Markdown those characters are part of the URL.

**Fix:** Outside pedantic mode, the destination is no longer trimmed, because the link pattern already excludes the surrounding spaces, tabs and line endings. Pedantic mode still trims as before.

I didn't add a test, since you asked me not to change test files. I also didn't run the type checks or the full `npm test`.

## Fix
Branch crew/case-013-20261222180717, commit 713de34dd3bdd1f571e021d5aa1b03cc18f1efa1.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3b2cc1ea..9a86c677 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -937,7 +937,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         return;
       }
 
-      const trimmedUrl = cap[2].trim();
+      // Only spaces, tabs and line endings may surround a destination, and the
+      // link rule leaves those out of cap[2]. trim() would also strip Unicode
+      // whitespace, which is part of the destination.
+      const trimmedUrl = this.options.pedantic ? cap[2].trim() : cap[2];
       if (!this.options.pedantic && this.rules.other.startAngleBracket.test(trimmedUrl)) {
         // commonmark requires matching angle brackets
         if (!(this.rules.other.endAngleBracket.test(trimmedUrl))) {
@@ -981,11 +984,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           href = link[1];
           title = link[3];
         }
+        href = href.trim();
       } else {
         title = cap[3] ? cap[3].slice(1, -1) : '';
       }
 
-      href = href.trim();
       if (this.rules.other.startAngleBracket.test(href)) {
         if (this.options.pedantic && !(this.rules.other.endAngleBracket.test(trimmedUrl))) {
           // pedantic allows starting angle bracket without ending angle bracket

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. `.crew/repro.mjs` passes, and the spec tests (2053/2053) and unit tests (288/288) pass.

**What I tried:**
- **Old vs. new comparison:** I ran 45,968 combinations of whitespace and control characters around destinations through the pre-fix build, the fixed build and the `commonmark` package. They covered links, images, angle brackets, titles, parentheses, escapes, tables, pedantic mode and `gfm` on and off. None of the sampled changes was a regression, and pedantic output didn't change.
- **Cases that differ from `commonmark`:** in a narrower follow-up set of 3,456 inputs, with tabs left out, every mismatch involved `\x01`, `\f` or `\v`. The ones shown are `\x01` cases, where marked rejects the link and `commonmark` accepts it. CommonMark excludes control characters from bare destinations, so I read marked as correct.
- **Tabs:** the `commonmark` package rejects `[x](/url\t)`, which marked accepts. The spec allows tabs there, and the old build accepted it too.

**Outside this bug:** reference definitions such as `[a]: /url` followed by a non-breaking space (U+00A0), or with one before the URL, still don't parse as definitions. `commonmark` accepts both. The fix didn't touch that code, and the reported symptom covers only inline links and images, so I don't count it against the verdict.

My probe scripts are in `.crew/probe/`. The required build also rewrote the git-ignored files in `lib/`; I changed no source or test files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 116 s.
