# Report: case-036

Run: case-036-20261223071801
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
FAIL: output differs
expected: "<p>[foo</p>\n\n<p>bar]: /url</p>\n\n<p>[foo</p>\n\n<p>bar]</p>\n\n<p><a href=\"/url\">baz\nqux</a></p>\n"
actual:   "<p>[foo</p>\n<p>bar]</p>\n<p><a href=\"/url\">baz\nqux</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 1711dbb573; older ones cannot be built).

## Cause
The bug was in the block-level link definition regex in `src/rules.ts`. Its label pattern allowed blank lines, so `[foo\n\nbar]: /url` was read as one definition with a multi-paragraph label. That swallowed the first `[foo` and left `[foo\n\nbar]` unresolved.

I added a negative lookahead for a blank line (`(?!\n[ \t]*\n)`) to `_blockLabel` and `_boundedBlockLabel`. Labels can now span single newlines, as in `[baz\nqux]`, but not blank lines.

`node .crew/repro.mjs` prints PASS and exits 0, and the spec tests and unit tests pass (1973 passed, 0 failed). I didn't run lint, type checks or the other `npm test` steps.

Running the combined check command produced a sandbox refusal on `launchservicesd`, which looks unrelated to the code change.

The standalone run of `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0. The build, spec tests and unit tests all passed after the fix. The earlier repro run (`node .crew/repro.mjs`) also printed PASS, so the fix stands as described.

## Fix
Branch crew/case-036-20261223071801, commit 58720ed54afd02161513d2f24493344739cd7363.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 5086d19a..b9662bd6 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -148,7 +148,7 @@ const lheadingGfm = edit(lheadingCore)
   .getRegex();
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
-const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\])+/;
+const _blockLabel = /(?!\s*\])(?:\\[\s\S]|(?!\n[ \t]*\n)[^\[\]\\])+/;
 const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
   .replace('label', _blockLabel)
   // An escaped delimiter is part of the title, so a backslash must consume the
@@ -510,7 +510,7 @@ const nolink = edit(/^!?\[(ref)\](?:\[\])?/)
 // `_boundedBlockLabel` limits the label itself to 999 items, which is every
 // label CommonMark allows: "A link label can have at most 999 characters
 // inside the square brackets."
-const _boundedBlockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\]){1,999}/;
+const _boundedBlockLabel = /(?!\s*\])(?:\\[\s\S]|(?!\n[ \t]*\n)[^\[\]\\]){1,999}/;
 const _boundedInlineLabel = edit(/(?:[^\[\]\\`]*(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\]))){0,999}?[^\[\]\\`]*?/)
   .replace('brackets', _inlineLabelBrackets)
   .getRegex();

```

## Second opinion
Verdict: BROKEN

The reported input now gives the expected output. A similar input still breaks. The fix only covers blank lines inside a link label, not inside a title.

**Fix holds on these inputs:**
- The reported input renders as expected: the two broken definitions come out as plain paragraphs, and `[baz\nqux]` still becomes a link.
- A blank line inside a label also fails correctly when the definition is inside a list item, inside a blockquote, or follows paragraph text.
- A blank line before the closing `]` (`[foo\n\n]: /url`) gives plain paragraphs.
- Labels broken across a single newline still work, including `[\nfoo]`, `[foo\n]` and `[a\n b]`.
- Definitions that put the URL on the next line (`[foo]:\n/url`) and the title on the next line still work. A blank line between `[foo]:` and the URL correctly gives plain paragraphs.
- Several definitions in a row, and a lookup like `[foo][bar]`, still resolve correctly.

**Still wrong:** a blank line inside a quoted title is accepted.
- **Input:** `[foo]: /url\n"ti\n\ntle"\n\n[foo]\n`
- **Actual output:** `<a href="/url" title="ti\n\ntle">foo</a>`
- **Expected output (CommonMark):** a link with no title, since a title cannot contain a blank line, followed by a paragraph `"ti`, then `tle"`.

I didn't check whether this predates the fix, because I couldn't change files.

I wrote the probe script to `.crew/probe/a.mjs`.

VERDICT: BROKEN — `[foo]: /url\n"ti\n\ntle"\n\n[foo]\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 55 s.
