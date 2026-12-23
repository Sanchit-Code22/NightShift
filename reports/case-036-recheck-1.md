# Report: case-036

Run: case-036-20261222232612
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
expected: "<p>[foo</p>\n\n<p>bar]: /url</p>\n\n<p>[foo</p>\n\n<p>bar]</p>\n\n<p><a href=\"/url\">baz\nqux</a></p>\n"
actual:   "<p>[foo</p>\n<p>bar]</p>\n<p><a href=\"/url\">baz\nqux</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 1711dbb573; older ones cannot be built).

## Cause
Repro passes, and the spec and unit tests pass (1973 passed, 0 failed).

**Cause:** The block-level link-definition label pattern, `_blockLabel` in `src/rules.ts`, matched any character other than brackets. That included newlines, so a label could span a blank line. As a result, `[foo\n\nbar]: /url` was wrongly parsed as a definition.

**Fix:** The label can no longer contain a bare `\n`. A newline is allowed only when the next line isn't blank, so multi-line labels like `[baz\nqux]` still work. The pattern is now `(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`.

I didn't run the lint, types or recheck scripts.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` run on its own now exits 0, and `.crew/repro.mjs` printed "PASS" in the earlier run.

A link-definition label such as `[foo\n\nbar]: /url` could span a blank line, so `_blockLabel` in `src/rules.ts` accepted it as a definition. The label can now contain a newline only when the next line isn't blank. Multi-line labels such as `[baz\nqux]` still parse as links.

I didn't run lint, the type check or recheck.

## Fix
Branch crew/case-036-20261222232612, commit f2316e03785234d17a70f86b0a4411e00af6981d.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 5086d19a..07e7dc32 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -148,7 +148,7 @@ const lheadingGfm = edit(lheadingCore)
   .getRegex();
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
-const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\])+/;
+const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
 const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
   .replace('label', _blockLabel)
   // An escaped delimiter is part of the title, so a backslash must consume the

```

## Second opinion
Verdict: HOLDS

The fix held. I couldn't break it with new inputs, and the target input now gives the expected output.

I tested these inputs, all with `{silent:true}`:
- **Target input:** `[foo`, `bar]: /url`, `[foo`, `bar]` come out as four separate paragraphs, and `[baz\nqux]: /url` still defines a link that `[baz\nqux]` uses.
- **Multi-line label with a title:** `[foo\nbar]: /url "title"` is still a definition, and `[foo bar]` resolves to it.
- **Blank lines in a label:** a label with two blank lines, a whitespace-only line (`\n \n`), and a label starting or ending with a newline (`[\nfoo]`, `[foo\n]`) all behave correctly.
- **Containers:** a split label inside a blockquote or a list item stays as paragraphs.
- **Mixed and standard cases:** two definitions in a row, with one multi-line, both resolve. A definition whose destination is on the next line (`[foo]:\n/url`) and the plain `[foo]: /url` and `[foo]: /url\n"title"` forms still work.
- **Unclosed label:** `[foo\n\n\n[bar]: /url` followed by `[foo]` leaves `[foo]` as plain text.

I did find one odd output, but it isn't caused by this fix. `[foo]: /url\n"title\n\nmore"` yields empty output, so the `"title` and `more"` lines are swallowed as part of the definition. The commit only changed the label part of the `def` rule in `src/rules.ts`. The title pattern is separate, and this input has a normal single-line label. I didn't check it against the code before the fix (I didn't want to change files in the folder).

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 54 s.
