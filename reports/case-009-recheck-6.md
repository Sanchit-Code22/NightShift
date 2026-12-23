# Report: case-009

Run: case-009-20261223112719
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
expected: "<ul>\n<li>foo\nbar</li>\n</ul>\n<p>paragraph</p>\n<ol>\n<li>foo\n  bar</li>\n</ol>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested\nbaz</li>\n</ul>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote\nqux</p>\n</blockquote>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
actual:   "<ul>\n<li>foo</li>\n</ul>\n<p>bar</p>\n<p>paragraph</p>\n<ol>\n<li>foo</li>\n</ol>\n<p>  bar</p>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested</li>\n</ul>\n</li>\n</ul>\n<p>baz</p>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote</p>\n</blockquote>\n</li>\n</ul>\n<p>qux</p>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 4969cf28e5; older ones cannot be built).

## Cause
Fixed. The repro now exits 0, and the spec suite (2063 tests) and unit tests all pass.

**Cause:** In `Tokenizer.list`, `line` held the item's first line with the whitespace after the bullet still on it. For `-    foo`, that left four leading spaces. When a later line was a lazy continuation (`bar`), the check for a preceding indented code block counted those spaces as code indentation and ended the item. The paragraph continuation was dropped.

**Fix:** In the non-pedantic, non-blank branch of `src/Tokenizer.ts`, I set `line = itemContents`. `line` is now relative to the item content, as the later block checks assume. A first line with five or more spaces after the bullet is still treated as an indented code block.

I ran the spec suite and the unit tests. I did not run lint or the type check.

The verification command passed with exit 0. It ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` on its own, and it covers the build, the spec suite, the unit tests and the repro. The fix in `src/Tokenizer.ts` is unchanged.

## Fix
Branch crew/case-009-20261223112719, commit 42e1e4202b394004f8890abe7e711749c00af174.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 77848215..06a6edb9 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -470,6 +470,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           indent = line.search(this.rules.other.nonSpaceChar); // Find first non-space char
           indent = indent > 4 ? 1 : indent; // Treat indented code blocks (> 4 spaces) as having only 1 indent
           itemContents = line.slice(indent);
+          line = itemContents; // make `line` relative to the item content
           indent += bulletIndent;
         }
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran two probe scripts, `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

- **Original input:** the output matches the expected HTML.
- **Interrupting block starts:** after a `-    foo` item, a blockquote, hr, fence, heading, new list, HTML block, or table all behave as they do with `-   foo`. I checked each against the 3-space version, and they were identical.
- **Lazy continuation:** `-    foo\nbar`, `10.    foo\nbar` and `- [ ]    foo\nbar` each give `foo⏎bar` inside one `<li>`. The nested-list lazy cases also match the 3-space output.
- **Blank lines:** `-    foo\n    \nbar` correctly ends the list. A blank line followed by an indented paragraph (`-    foo\n\n     bar`) gives a loose list with two paragraphs.

One oddity: `-    foo` followed by a table renders `<li>foo<table>`. The 3-space version does the same, so this is existing behavior and not from the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
