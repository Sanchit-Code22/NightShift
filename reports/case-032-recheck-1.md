# Report: case-032

Run: case-032-20261222231749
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
expected: "<p>Replace &lt;<em>name</em>&gt; with your name.</p>\n<p>Pick &lt;<em>one</em>&gt; or &lt;<strong>two</strong>&gt;.</p>\n<p><em>foo &lt;bar</em> baz&gt;</p>\n<p><em>a <b x=\"*\"></em></p>\n<p><em>a <b title=\">*\"></em></p>\n<p><em>a <a href=\"http://x.y/*z\">http://x.y/*z</a></em></p>\n<p><em>a <!-- * --></em></p>\n"
actual:   "<p>Replace &lt;*name*&gt; with your name.</p>\n<p>Pick &lt;_one_&gt; or &lt;**two**&gt;.</p>\n<p>*foo &lt;bar* baz&gt;</p>\n<p><em>a <b x=\"*\"></em></p>\n<p><em>a &lt;b title=&quot;&gt;</em>&quot;&gt;*</p>\n<p><em>a <a href=\"http://x.y/*z\">http://x.y/*z</a></em></p>\n<p><em>a <!-- * --></em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 4c6595129b; older ones cannot be built).

## Cause
The fix is in and verified. `node .crew/repro.mjs` passes, and so do the spec tests (1987) and the unit tests (242). I didn't run lint or the type checks.

**Cause:** `blockSkip` in `src/rules.ts` is the regex that hides links, code spans and inline HTML from the emphasis pass. Its HTML part was `<(?! )[^<>]*?>`, so it treated any `<…>` as HTML. That hid the `*` and `_` delimiters in `<*name*>` and `*foo <bar* baz>`, so no emphasis was produced. It also ended `<b title=">*">` at the first `>`, inside the attribute value.

**Fix:** I moved `blockSkip` below the `tag` and `autolink` definitions in `src/rules.ts`. Its HTML part now uses those two regexes instead, so only real inline tags, comments and autolinks are skipped, and quoted attribute values are respected. I swapped the email autolink's `(@)` capture group for a plain `@`, because the masking callback in `src/Lexer.ts` reads capture groups by position.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` run as one command exited 0. The earlier run already passed `node .crew/repro.mjs`, and I didn't re-run it after this build.

**Cause:** the HTML part of `blockSkip` in `src/rules.ts` treated any `<…>` as inline HTML, so `*` and `_` inside `<*name*>` or `*foo <bar* baz>` were hidden from emphasis. It also ended `<b title=">*">` at the first `>`, inside the quoted attribute.

**Fix:** `blockSkip` now sits below the `tag` and `autolink` definitions and uses them for its HTML part, so only real inline tags, comments and autolinks are skipped. I removed the email autolink's `(@)` capture group so the group positions the masking callback in `src/Lexer.ts` reads stay the same.

I didn't run lint or the type checks.

## Fix
Branch crew/case-032-20261222231749, commit 447d7ceac11c10486daefdfcf9b88c0ad1bb87f5.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..b161fa2d 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -328,14 +328,6 @@ const _punctuationGfmStrongEm = /(?!~)[\p{P}\p{S}]/u;
 const _punctuationOrSpaceGfmStrongEm = /(?!~)[\s\p{P}\p{S}]/u;
 const _notPunctuationOrSpaceGfmStrongEm = /(?:[^\s\p{P}\p{S}]|~)/u;
 
-// sequences em should skip over [title](link), `code`, <html>
-const blockSkip = edit(/link|precode-code|html/, 'g')
-  .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
-  .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
-  .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
-  .replace('html', /<(?! )[^<>]*?>/)
-  .getRegex();
-
 const emStrongLDelimCore = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;
 
 const emStrongLDelim = edit(emStrongLDelimCore, 'u')
@@ -474,6 +466,18 @@ const tag = edit(
   .replace('attribute', /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/)
   .getRegex();
 
+// sequences em should skip over [title](link), `code`, <html>
+const blockSkip = edit(/link|precode-code|html/, 'g')
+  .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
+  .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
+  .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
+  // only real inline html and autolinks, not any `<...>`; no capture groups
+  .replace('html', edit(/autolink|tag/)
+    .replace('autolink', autolink.source.replace('(@)', '@'))
+    .replace('tag', tag)
+    .getRegex())
+  .getRegex();
+
 // One matched pair of brackets, holding no bracket of its own.
 const _inlineLabelBrackets = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
 // CommonMark lets the brackets in a link label nest to any depth, which a regex

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I rebuilt with `npm run build:esbuild` and ran 31 inputs through `new Marked({silent:true}).parse` (script: `.crew/probe/p.mjs`).

- **Reported input:** all seven cases now match the expected output.
- **Variants that still work:** `'` quotes, unquoted attributes, `_` and `**` delimiters, multi-line tags, and `<b/>`. Processing instructions, CDATA and `<!DOCTYPE>` containing `*`, `<a>` inside emphasis, and a codespan containing `<b>*` all gave the right output too.
- **Invalid tags:** these stay as literal `<` text with emphasis intact, which is what CommonMark gives. Examples are `*a <b x=">*` and `*a </b *>*`.
- **Other inputs:** autolinks followed by `*`, `<3`, `1 < 2 *x* > 0`, and a link whose text contains a tag with `]` in an attribute all gave correct output.

One side effect: the rebuild rewrote the git-ignored `lib/` bundles, which `git` doesn't track.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 69 s.
