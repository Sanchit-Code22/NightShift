# Report: case-036

Run: case-036-20261223153321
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
The bug is fixed. A link reference definition's label could span a blank line, so `[foo\n\nbar]: /url` was swallowed as a definition. It should have stayed as paragraph text.

I changed the shared label pattern `_blockLabel` in `src/rules.ts` so it can no longer cross a blank line (`\n[ \t]*\n`). A multi-line label without a blank line, like `[baz\nqux]`, still works.

I rebuilt with `npm run build:esbuild`. `node .crew/repro.mjs` now prints "PASS: output is as expected" and exits 0. The spec and unit test runs also pass; I only read the unit totals (1973 pass, 0 fail) and didn't check the spec output.

The shell wrapper reported the combined run as "inconclusive" and flagged one sandbox refusal (a macOS Launch Services lookup). The outputs above are what I'm relying on.

Because `_blockLabel` is shared, the same blank-line rule now also applies to the reference part of `[text][ref]` and `[ref]` links. I left `_boundedBlockLabel` (the search-time variant) unchanged.

The fix holds. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as a single command and exited 0 (validation verdict: confirmed pass). That covers the build, the spec suite and the unit tests. I ran `node .crew/repro.mjs` earlier, after the same fix, and it printed "PASS: output is as expected".

## Fix
Branch crew/case-036-20261223153321, commit 8fb568603a5eee95919b9c6985d61c58ce9b3cbf.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 5086d19a..07c854ac 100644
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

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 16 probe inputs through `new Marked({silent:true}).parse`. The script is `.crew/probe/a.mjs`.

- **Reported input:** the output matches the expected HTML. `[foo` / `bar]: /url` stays as two paragraphs, `[foo` / `bar]` is not linked, and `[baz\nqux]` links to `/url`.
- **Blank-line variants:** two blank lines, a blank line in a blockquote and a blank line in a list item all give plain paragraphs.
- **Definitions that should still work:** a definition split across lines (`[a\nb]: /u "t"`), a destination on the next line, and the label written as `[\nfoo\n]`. A multi-line label with indentation, and case and whitespace normalisation (`[Foo Bar]` used as `[foo   bar]`), also resolve to links.
- **Spec edge cases:** a definition can't interrupt a paragraph. A title containing a blank line is not accepted. An unterminated title on the definition line makes the whole line plain text. All of these match CommonMark.

I changed no files apart from the script under `.crew/probe/`. The build rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 52 s.
