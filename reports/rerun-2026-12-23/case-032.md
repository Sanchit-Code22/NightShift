# Report: case-032

Run: case-032-20261222220252
Outcome: **solved** (fixed on attempt 2)
Confidence: **73 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 8 | 15 |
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
The repro now passes (`node .crew/repro.mjs` exits 0), and the spec tests and unit tests pass. The unit run reports 1987 pass and 0 fail, and the spec run exited 0.

**Cause:** `src/rules.ts` built the `blockSkip` regex with `_blockSkipBase.getRegex().source`. `_blockSkipBase` is already a `RegExp` because `.getRegex()` was called when it was defined. So `getRegex` was undefined and the bundle threw `pt.getRegex is not a function` on load. That was the exit-125 failure.

**Fix:** I changed it to `_blockSkipBase.source`. The rest of the `blockSkip` rule was already in place. It masks only real inline HTML (comments, tags with valid attributes, processing instructions, CDATA), code spans, links and autolinks. A bare `<*name*>` is no longer treated as HTML, so the emphasis inside it works.

My test run printed a macOS sandbox refusal for opening apps and documents. All the tests passed anyway.

## Fix
Branch crew/case-032-20261222220252, commit c94a1f66aa2de99278caa6127ec48d3a235fdbed.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..d2d6b9ab 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -329,11 +329,10 @@ const _punctuationOrSpaceGfmStrongEm = /(?!~)[\s\p{P}\p{S}]/u;
 const _notPunctuationOrSpaceGfmStrongEm = /(?:[^\s\p{P}\p{S}]|~)/u;
 
 // sequences em should skip over [title](link), `code`, <html>
-const blockSkip = edit(/link|precode-code|html/, 'g')
+const _blockSkipBase = edit(/link|precode-code/)
   .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
   .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
   .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
-  .replace('html', /<(?! )[^<>]*?>/)
   .getRegex();
 
 const emStrongLDelimCore = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;
@@ -474,6 +473,14 @@ const tag = edit(
   .replace('attribute', /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/)
   .getRegex();
 
+// inline html and autolinks that emphasis must skip over; only real ones, not any `<...>`
+const blockSkip = new RegExp(
+  _blockSkipBase.source + '|'
+  + tag.source.replace(/^\^/, '').replace(/\|\^/g, '|')
+  + '|' + autolink.source.replace(/^\^/, '').replace('(@)', '@'),
+  'g',
+);
+
 // One matched pair of brackets, holding no bracket of its own.
 const _inlineLabelBrackets = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
 // CommonMark lets the brackets in a link label nest to any depth, which a regex

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 29 inputs through `new Marked({silent:true}).parse` (`.crew/probe/a.mjs`).

- **Reported cases:** all 7 match the expected output. The expected text shows `&amp;lt;` where the real output has `&lt;`, which looks like display double-escaping.
- **Related inputs I tried:**
  - Quote styles: `<b x='*'>`, unquoted `<b x=*>`, `<b x="*" y="*">`.
  - Tag shapes: `<b/>`, `</b>`, a multi-line tag, `<?php * ?>`, `<![CDATA[*]]>`, `<!DOCTYPE *>`.
  - Delimiters and nesting: `_` and `**` delimiters, code spans containing `<b*`, a link with `<*>` as its destination.
  - Plain text: `1 < 2 *x* > 3` and `<3`.
  - Mixed lines: a tag followed by more emphasis on the same line.
- **Malformed tags:** an unclosed attribute quote, as in `*a <b x="*>*`, is treated as text, not a tag. That matches CommonMark.

VERDICT: HOLDS

## Tirion permissions
- treat (run 1): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 3. Active time: 96 s.
