# Report: case-032

Run: case-032-20261223104931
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
Fixed. The repro passes, and `npm run test:specs` and `npm run test:unit` pass. I ran `test:specs` through `tail`, so I only saw its last lines.

**Cause:** `blockSkip` in `src/rules.ts` masked any `<...>` span as an opaque block when em/strong delimiters were matched. That hid the `*` and `_` in `<*name*>`, `<bar* baz>` and `<b title=">*">`, so those delimiters never became `<em>` or `<strong>`.

**Fix:** The `html` part of `blockSkip` now matches only real inline tags and autolinks. It reuses the `tag` and `autolink` rule sources with their leading `^` removed. To do that I moved `blockSkip` below `tag` and `autolink`. Real tags, comments and autolinks are still skipped as before.

I didn't run lint, type checks or the `redos` recheck on the changed regex.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own. The earlier run showed `node .crew/repro.mjs` printing PASS and exiting 0.

I haven't run lint, the type check or `npm run test:recheck` on the changed regex.

## Fix
Branch crew/case-032-20261223104931, commit 2ba0c24b20f7b70817b657d1ebcbcc37c022a5ef.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..9d0b69c8 100644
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
@@ -474,6 +466,15 @@ const tag = edit(
   .replace('attribute', /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/)
   .getRegex();
 
+// sequences em should skip over [title](link), `code`, <html>
+// html is only a real inline tag or autolink, so `<*a*>` is not skipped.
+const blockSkip = edit(/link|precode-code|html/, 'g')
+  .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
+  .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
+  .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
+  .replace('html', tag.source.replace(/(^|\|)\^/g, '$1') + '|' + autolink.source.replace(/^\^/, ''))
+  .getRegex();
+
 // One matched pair of brackets, holding no bracket of its own.
 const _inlineLabelBrackets = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
 // CommonMark lets the brackets in a link label nest to any depth, which a regex

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran the probe script `.crew/probe/p.mjs`. It parses the 7 bug inputs and 34 new ones with `{silent:true}`.

- **Reported inputs:** all seven now give the expected HTML. In your expected output, `&amp;lt;` shows the same escaping as the actual output, so I treated it as the usual `&lt;` escape.
- **Emphasis next to `<`:** these all render correctly:
  - `<*a*>`
  - `<a*b*>`
  - `<_a_>`
  - `<__a__>`
  - `<*a* b>`
  - `x <*a*> y <*b*>`
  - `<*a*`
  - `<*a* <*b*>`
  - `< *a*>`
  - `<1*a*>`
  - `<*>`
  - `<**>`
- **Real inline HTML inside emphasis:** these all still keep the tag intact, with the emphasis closing correctly:
  - `*a <b>* c`
  - `*a <b>c</b>*`
  - `**a <b>**`
  - `*a <br/>*`
  - `*a <b x='*'>*`
  - `_a <b x="_">_`
  - `*a <b\n x="*">*` (newline inside the tag)
  - `*a <b x="*" y="*">*`
  - `*a <b x=">" y="*">*`
  - `*a <b title=">*"> c*`
- **Other inline HTML:** `*a <?php * ?>*`, `*a <![CDATA[ * ]]>*` and `*a <!DOCTYPE *>*` are fine.
- **Inputs that worked before:** `<b>*x*</b>`, `a <b>*x*</b>`, `<span class="*">*b*</span>` and `<a href="x">*b*</a>` still work. So do `*<*`, `*a < b* c`, `` `<*a*>` `` (code span) and `[<*a*>](u)` (link text).

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
