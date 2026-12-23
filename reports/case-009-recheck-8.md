# Report: case-009

Run: case-009-20261223161731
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
The bug is fixed. `node .crew/repro.mjs` now passes, along with the spec suite (2063 tests passing, 0 failing) and the unit tests. I did not run lint or the type check.

**Cause:** In `Tokenizer.list`, the variable `line` is the item's first line. For `-    foo` it kept the 4 extra spaces after the bullet instead of holding just the item content. The lazy-continuation checks later in the loop therefore read `foo` as indented code, because it appeared to have 4 or more leading spaces. They then ended the item early, which made `bar` a separate paragraph. The same thing happened for `1.    foo`, `*    - nested` and `+    > quote`.

**Fix:** In `src/Tokenizer.ts`, `line` is now set to the dedented item contents (`line = itemContents`) in the non-pedantic, non-blank branch. A first line with 5 or more spaces after the bullet still counts as indented code, since only 1 space is stripped in that case.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0. The earlier combined run showed `node .crew/repro.mjs` printing "PASS: output is as expected". I did not re-run the repro in this last check.

## Fix
Branch crew/case-009-20261223161731, commit ec38d19ad1a5b424bfaf6ef6db7c393e8010b9c9.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 77848215..ff2c5281 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -470,6 +470,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           indent = line.search(this.rules.other.nonSpaceChar); // Find first non-space char
           indent = indent > 4 ? 1 : indent; // Treat indented code blocks (> 4 spaces) as having only 1 indent
           itemContents = line.slice(indent);
+          line = itemContents; // later checks need the line relative to the item content
           indent += bulletIndent;
         }
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The original input now produces exactly the expected HTML.

I rebuilt with `npm run build:esbuild` and ran about 25 extra inputs under `{silent:true}`, `gfm:false` and `pedantic:true`. All outputs matched what I expect from CommonMark, with one cosmetic leftover noted below.

- **Lazy continuation:** it works after `-    foo`, `1.    foo` and `*    - nested`. It also works for `+    > quote`, for item text with `foo  ` (hard break) and with CRLF line endings, and with a task-list marker. The continued line is kept inside the item.
- **Interruptions:** a thematic break, ATX heading, blockquote, fence, `<div>` or a new list marker after the item correctly ends it. A blank line followed by text also ends it, as does a continuation indented 5 or more spaces, which stays in the item.
- **Old behaviour:** the heading and code cases (`-    # heading` and `-     code`, each followed by a non-lazy line) still end the item. `- foo\nbar` and `-    foo\n- bar\nbaz` still work.
- **Cosmetic leftover:** `-\n   foo\nbar` renders `<li> foo\nbar`, with a stray leading space. I didn't check whether this predates the fix, and an HTML comparison that ignores whitespace between tags would probably not flag it.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
