# Report: case-036

Run: case-036-20261223170321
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
The bug is fixed. `.crew/repro.mjs` now passes, and the spec tests pass (1973 of 1973). The unit-test command printed no pass/fail summary line, so I can't say it passed. I haven't run lint or the type check.

**Cause:** the block label pattern `_blockLabel` in `src/rules.ts` allowed newlines of any kind. A link reference definition like `[foo\n\nbar]: /url` was therefore parsed as one definition, even though CommonMark says a label can't contain a blank line. That also turned the later `[foo\n\nbar]` into a link.

**Fix:** `_blockLabel` now allows a newline only when the next line isn't blank, written as `\n(?![ \t]*\n)`. The alternatives are mutually exclusive, so there is no new backtracking risk. `reflink` and `nolink` also use `_blockLabel`, so they get the same rule.

I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0, so the build, spec tests and unit tests all pass with the fix. That also covers the unit-test result I couldn't confirm earlier. I still haven't run lint or the type check.

## Fix
Branch crew/case-036-20261223170321, commit 5d40d04633c8c79724a874a14ce4e6f3cf649c63.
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

I couldn't break the fix. I rebuilt with `npm run build:esbuild` and ran 14 inputs through `new Marked({silent:true}).parse` in `.crew/probe/a.mjs`.

- **Reported input:** it now gives `<p>[foo</p>`, `<p>bar]: /url</p>`, `<p>[foo</p>`, `<p>bar]</p>` and `<p><a href="/url">baz\nqux</a></p>`. That matches the expected output when compared as HTML.
- **Blank lines inside a label:** `[foo\n\nbar]: /url "t"`, `[foo\n\n\nbar]: /url`, and a whitespace-only blank line all stay as two paragraphs, not a definition.
- **Same inside containers:** the same split happens inside a blockquote and inside a list item.
- **Definitions before a broken one:** `[a]: /url\n[b\n\nc]: /x\n\n[a]` still resolves `[a]`, and the broken definition becomes text.
- **Inputs that used to work:** these still resolve as before:
  - `[foo]: /url`
  - a multi-line label (`[foo\nbar]: /url`)
  - `[foo]:\n/url`
  - `[foo\n]: /url`
  - a multi-line title (`'title\nmore'`)
- **Title that spans a blank line:** `[foo]: /url\n'title\n\nx'` gives the definition without a title, then two paragraphs. That is what CommonMark specifies.
- **Paragraph interruption:** `para\n[foo\nbar]: /url` stays one paragraph, which is correct.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 53 s.
