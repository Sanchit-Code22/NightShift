# Report: case-036

Run: case-036-20261223105801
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
Fixed. The repro now prints PASS and exits 0. The spec suite passes too: 1973 of 1973 tests, no failures.

I ran `test:specs` and `test:unit` as separate commands. The sandbox log reported one refused macOS launch-services lookup, and the tool flagged the run as "inconclusive". The repro and spec results above are real output, but I only read the pass/fail counts from the unit-test output and didn't see them separately from the spec run.

**Cause:** the block-level link-definition label pattern (`_blockLabel` in `src/rules.ts`) allowed blank lines inside `[label]`. Because of that, `[foo\n\nbar]: /url` was parsed as a definition and removed from the output. A reference label can't contain a blank line, so it should have been plain paragraphs.

**Fix:** the label pattern now accepts a newline only when it isn't followed by a blank line, so `[baz\nqux]: /url` still works as a definition.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0 (a confirmed pass). The earlier repro run printed PASS and exited 0 as well.

## Fix
Branch crew/case-036-20261223105801, commit 69fcee8b1574d62bd8f08e66a07eaf46c4f4e541.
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

I couldn't break the fix. The reported input now gives the expected output.

I built with `npm run build:esbuild` and ran 17 inputs from `.crew/probe/a.mjs`. These behaved correctly:
- **Reported input:** the `[foo`/`bar]` definition is not recognised and renders as text. The `[baz\nqux]` definition still resolves.
- **Same input, extra trailing blank line:** same result.
- **Blank line before the closing `]`:** `[foo\n\n]: /url` stays as text.
- **Containers:** the same multi-line pattern inside a list item and inside a blockquote renders as text.
- **After a paragraph line:** `para\n[foo\n\nbar]: /url` renders as text.
- **Definitions that should still work:** all of these still resolve.
  - A single-line definition.
  - A definition with the URL on the next line.
  - A title on the next line.
  - A multi-line label with a multi-line title.
  - A leading newline in the label.
  - Consecutive definitions with a full reference.
  - Single-quoted multi-line titles.
- **Malformed destination:** `[foo]: <\n/url>` renders as text.

One oddity: `[foo]: /url\n"ti\n\ntle"\n\n[foo]` gives a link whose title contains a blank line. CommonMark would treat the definition as having no title and put `"ti` in a paragraph. This is outside the reported label case. It probably predates the fix, but I didn't check against the original code.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 49 s.
