# Report: case-025

Run: case-025-20261223092826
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
expected: "<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n<p>foo</p>\n<blockquote>\n<ol>\n<li></li>\n</ol>\n</blockquote>\n<p>bar</p>\n<blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n</blockquote>\n<p>baz</p>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n<p>qux</p>\n<blockquote>\n<p>quux</p>\n</blockquote>\n"
actual:   "<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>foo</p>\n</blockquote>\n<blockquote>\n<ol>\n<li></li>\n</ol>\n<p>bar</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>baz</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>qux\nquux</p>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 533f4f734c; older ones cannot be built).

## Cause
Fixed: the repro now passes (exit 0), and `npm run test:specs` and `npm run test:unit` pass. I didn't run lint, type checks or the full `npm test`.

**Cause:** inside a blockquote, a line after an empty list item (such as `> -` followed by `foo`) was treated as lazy continuation of that list. In `Tokenizer.blockquote`, the non-`>` line was appended to the list and re-parsed, so `foo` ended up inside the blockquote. It also swallowed `qux` and `quux` into one paragraph. An empty list item has no paragraph, so lazy continuation shouldn't apply.

**Fix:** in the `lastToken?.type === 'list'` branch of `src/Tokenizer.ts`, I added a check. If the last item's raw text is only a list marker (`-`, `*`, `+`, `1.` or `1)`), the blockquote stops there. The remaining lines are lexed normally, so `foo` becomes a paragraph and `> quux` its own blockquote.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0. The earlier repro run also passed, printing "PASS: output is as expected".

I didn't run lint or the type check.

## Fix
Branch crew/case-025-20261223092826, commit 4d944e6bd55ee61a9f57d351a00ea0b47fa5e040.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 39ea1149..088f56fb 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -323,6 +323,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         } else if (lastToken?.type === 'list') {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
+          // an empty last item has no paragraph, so a following line cannot be lazy continuation
+          if (/^(?:[*+-]|\d{1,9}[.)])$/.test(oldToken.items.at(-1)!.raw.trim())) {
+            break;
+          }
           const newText = oldToken.raw + '\n' + lines.join('\n');
           const newToken = this.list(newText)!;
           tokens[tokens.length - 1] = newToken;

```

## Second opinion
Verdict: HOLDS

The fix holds. I ran about 27 new variants, and none gave a wrong result for the bug's pattern. I did not test the same inputs against the unfixed code, so the one doubtful case below is not confirmed as unrelated to the fix.

The original input now gives exactly the expected output.

Each of these now keeps `foo` outside the blockquote and the list:
- Empty marker `-` in a blockquote with an unquoted line after it.
- The same with `1.`, `1) `, `2.` (the list keeps `start="2"`), `+`, and a trailing-space `- `.
- A nested `> > -` followed by an unquoted `foo`.

These cases also behave correctly:
- A real list item with a lazy continuation still merges: `> - a\nfoo` gives `<li>afoo</li>`, and `> - a\n> - b\nlazy` gives `<li>blazy</li>`.
- A quoted `> foo` after the empty item correctly becomes a paragraph inside the blockquote, after the list.
- A quoted `foo` followed by an unquoted `bar` is treated as one paragraph, `foobar`.
- A heading, `---`, a fenced code block, an HTML block, a table or a following `- foo` or `*` after the empty item ends the blockquote correctly.
- An indented `foo` becomes a code block.
- A blank quoted line followed by `foo` also behaves correctly.

One case looks doubtful, and it is a different construct. `> - a\n>   -\nfoo` gives `<blockquote><ul><li><h2>a</h2>foo</li></ul></blockquote>`. CommonMark would put `foo` outside the list, because it follows a heading and can't be a lazy continuation. It involves a setext heading inside a list item, not the empty-item bug, so it is most likely a quirk that was already there.

My probe script is `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 57 s.
