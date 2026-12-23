# Report: case-032

Run: case-032-20261223134951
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
The task is done, and the repro now passes. The lint step still fails, but not because of my change.

- **Fix:** In `src/rules.ts` I replaced the `html` part of `blockSkip` with a stricter tag pattern. It no longer treats things like `<*name*>` or `<bar* baz>` as HTML, and it handles quoted attribute values such as `title=">*"`.
- **Checks:** `npm run build:esbuild` passes. `npm run test:specs` passes (1987 tests), and `npm run test:unit` passes (242 tests). `node .crew/repro.mjs` exits 0.
- **Lint failure:** `npm run test:lint` reports one error, at `.crew/repro.mjs:27:8` (space before function parentheses). That file is the provided repro test, which I'm not allowed to change. The same error appears with my change stashed, so it was already there.

The fix is in and the repro passes, but `npm run test:lint` still fails on a file I'm not allowed to change.

To get a clean lint run, either the repro file needs formatting, which only you can authorize, or `.crew/` needs excluding from ESLint.

## Fix
Branch crew/case-032-20261223134951, commit c724053a0fe18e027e1f908ec862b0cf4f7fa3d3.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..86d1d166 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -333,7 +333,7 @@ const blockSkip = edit(/link|precode-code|html/, 'g')
   .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
   .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
   .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
-  .replace('html', /<(?! )[^<>]*?>/)
+  .replace('html', /<(?:[a-zA-Z][a-zA-Z0-9-]*(?:\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?|[a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s\x00-\x1f<>]*|[^\s<>@]+@[^\s<>]+|\/[a-zA-Z][^<>]*|[!?][^<>]*)>/)
   .getRegex();
 
 const emStrongLDelimCore = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;

```

## Second opinion
Verdict: HOLDS

The fix holds. I ran the full input from the report plus about 30 new variants through `new Marked({silent:true}).parse`, using `.crew/probe/a.mjs`.

- **Reported input:** all seven paragraphs match the expected HTML. This includes `<*name*>`, `<_one_>`, `<**two**>`, `*foo <bar* baz>`, `*a <b title=">*">*`, and the URL and comment cases. The one difference is that I got `&lt;` where the report's expected text shows `&amp;lt;`. The report's "Actual" output has the same `&amp;lt;`, so I take it as a formatting artifact.
- **Inputs that used to work:** these still render correctly.
  - Tags: `*a <b>*`, `**a <b>**`, `_a <b>_`, `*<a>*`, `*a <b/>*`, `*a </b>*` and `<a>*b*</a>`.
  - Emphasis spanning a tag: `*a <b>c* d`.
  - Quoted attributes: `*a <b x='>*'>*`, `*a <b x=">*" y='*'>*` and `**a <b title=">**">**`.
  - Other constructs: `*a <?php * ?>*`, `*a <![CDATA[ * ]]>*` and `*a <!DOCTYPE *>*`.
  - Context: `[<*a*>](u)`, `` `<*a*>` `` and `<a href="*">*b*</a>`.
- **New edge cases:** these give sensible output.
  - Non-tags are escaped with emphasis kept: `<*a*>`, `<*a* b>`, `a <*b*> <*c*>`, `<<*a*>`, `<*a*`, `a <3 *b* >` and `1 < 2 *x* > 0`.
  - Unterminated or invalid tags fall back to escaped text: `*a <b x=">*>*` and `*a <b x=">*"`.
  - `*a <b\n*>*` gives `*a &lt;b\n<em>&gt;</em>`. That is correct, because `*` can't start an attribute name, so it isn't a tag.

I did not run the repo's test suite.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 88 s.
