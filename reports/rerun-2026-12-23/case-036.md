# Report: case-036

Run: case-036-20261222221046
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
Reference definitions could be matched across a blank line, so `[foo\n\nbar]: /url` was swallowed as a definition. The fix is in `src/rules.ts`: the block-level definition label regex (`_blockLabel`) now rejects a blank line inside the label. A single newline is still allowed, so `[baz\nqux]: /url` still works.

`node .crew/repro.mjs` now prints PASS and exits 0 after `npm run build:esbuild`. The spec suite and the unit tests both pass (1973 pass, 0 fail). I didn't run `npm run test:recheck` on the changed regex or `npm run lint`.

The fix works, and the standalone check now confirms it. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0.

The cause was the block-level definition label regex in `src/rules.ts` (`_blockLabel`). It accepted blank lines inside a label, so `[foo\n\nbar]: /url` was swallowed as a link reference definition. The label now rejects a blank line. A single newline is still allowed, so `[baz\nqux]: /url` still works.

I didn't run `npm run test:recheck` on the changed regex or `npm run lint`.

## Fix
Branch crew/case-036-20261222221046, commit 3266960c68e4645cdff256d57ce9affdb3246177.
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

The fix holds on every input I tried. Each output was correct against CommonMark.

I rebuilt with `npm run build:esbuild` and ran 16 inputs through `new Marked({silent:true}).parse()`. The script is `.crew/probe/a.mjs`.

- **Reported input:** the output now has `<p>bar]: /url</p>` in place of the dropped definition, and `[baz\nqux]: /url` still resolves as a link.
- **Plain definitions:** these still work, including the title on the next line, a multi-line title, and the URL on the line after `[foo]:`.
- **Definition-like text across a blank line:** a blank line between `[foo]:` and the URL, or inside a title, gives plain paragraphs and no link, as it should.
- **Mixed cases:**
  - A real definition after a broken one still resolves.
  - A real definition before a broken one still resolves.
  - A broken definition followed by `[c]: /v` on the next line turns both lines into paragraph text, which matches CommonMark.
  - A whitespace-only line inside the label also splits it.
  - Two blank lines inside the label also split it.
- **Containers:** the same split happens correctly inside list items and blockquotes.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 42 s.
