# Report: case-032

Run: case-032-20261223070903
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
The repro now exits 0. The spec suite (1987 tests) and unit tests (242) pass, and lint is clean.

**Cause:** The inline `blockSkip` regex hides links, code spans and HTML from the emphasis pass. Its HTML part, `<(?! )[^<>]*?>`, matched any `<…>`. So `<*name*>` and `<_one_>` were treated as tags, and their `*` and `_` could no longer open or close emphasis.

**Fix (`src/rules.ts`):**
- I moved `blockSkip` below the `tag` rule.
- Its HTML part is now built from the real inline `tag` source (comments, open and close tags, processing instructions, declarations, CDATA). It also includes the `autolink` source, so `<http://x.y/*z>` is still skipped.
- Skipped tags and autolinks still cover quoted attribute values such as `<b title=">*">`.

I did not touch the test files. The build step wrote only to `lib/`, which AGENTS.md says not to commit.

The bug is fixed. `npm run build:esbuild && npm run test:specs` run on its own just now and exited 0, a confirmed pass.

Earlier in the session:
- `node .crew/repro.mjs` printed `PASS: output is as expected`.
- The earlier spec run showed 1987 passing and 0 failing.
- The unit tests (242) and lint also passed.

The cause and fix are as described in my earlier answer. The only code change is in `src/rules.ts`.

## Fix
Branch crew/case-032-20261223070903, commit f3754444b7bcd857b7889c9677e2bbbde53e16f3.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..6b0b1228 100644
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
@@ -474,6 +466,14 @@ const tag = edit(
   .replace('attribute', /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/)
   .getRegex();
 
+// sequences em should skip over [title](link), `code`, <html>
+const blockSkip = edit(/link|precode-code|html/, 'g')
+  .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
+  .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
+  .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
+  .replace('html', new RegExp(tag.source.replace(/(^|\|)\^/g, '$1') + '|' + autolink.source.slice(1).replace(/\((@)\)/, '$1')))
+  .getRegex();
+
 // One matched pair of brackets, holding no bracket of its own.
 const _inlineLabelBrackets = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
 // CommonMark lets the brackets in a link label nest to any depth, which a regex

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 31 inputs through `.crew/probe/p.mjs`.

- **Reported input:** all 7 cases give the expected structure.
  - `<*name*>`, `<_one_>` and `<**two**>` give `&lt;<em>…</em>&gt;` and `&lt;<strong>…</strong>&gt;`.
  - `*foo <bar* baz>` gives `<em>foo &lt;bar</em> baz&gt;`.
  - `*a <b title=">*">*` keeps the tag intact and gives `<em>a <b title=">*"></em>`.
- **Expected-output escaping:** the expected output shows `&amp;lt;`, but the build gives `&lt;`. I treated that as a harness double-escape artifact, since the Actual output has the same `&amp;lt;`.
- **Other tag forms:** all behave correctly with a `*` inside the tag.
  - Attribute values in single quotes or unquoted, a self-closing `<b/>`, and a tag with a newline before the attribute.
  - `<?php * ?>`, `<![CDATA[ * ]]>`, `<!DOCTYPE *>`, and an autolink to `mailto:x@y.z*`.
- **Emphasis delimiters:** `**…**` and `_…_` around a tag with a quoted delimiter work.
- **Negative cases:** unmatched quotes (`<b x="y>*`) and `</b *>` are not tags, so they stay as escaped text, as expected.
- **Other inputs:** inline code containing `<b*`, two quoted-`>` tags in one emphasis, a `*` after a tag with no closing delimiter, `<a *b* c>`, and `*foo*bar <x> *y*` all render correctly.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 94 s.
