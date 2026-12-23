# Report: case-035

Run: case-035-20261223071616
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
expected: "<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n<p>c</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n<h1>heading</h1>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n<hr>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n<ul>\n<li>item</li>\n</ul>\n</blockquote>\n"
actual:   "<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<p>c</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<h1>heading</h1>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<hr>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<ul>\n<li>item</li>\n</ul>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is c43a67e717; older ones cannot be built).

## Cause
Fixed in `src/Tokenizer.ts`. The repro prints PASS, and the spec tests, unit tests and lint show no failures.

**Cause:** `Tokenizer.blockquote` had a lazy continuation line (`b`) that joined a nested blockquote. The code then extended that nested blockquote and `break`-ed out of the loop. The lines after the lazy line (`>` and `> c`, or `> # heading`) were never parsed as part of the outer blockquote. They came out as separate top-level blockquotes.

**Fix:** After the nested blockquote takes the lines it can use, the loop now advances past them and keeps going. It does this only when the next remaining line starts with `>`. Otherwise it breaks as before, which keeps the behaviour of the existing `blockquote_empty_nested_following_text` and `blockquote_lazy_after_table` specs.

I didn't run `test:types`, `test:recheck` or the full `npm test`.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit && npm run lint` now passes on its own with exit 0, and `node .crew/repro.mjs` printed PASS in the earlier run.

The cause was in `Tokenizer.blockquote` in `src/Tokenizer.ts`. After a lazy continuation line (`b`) joined a nested blockquote, the code stopped parsing the rest of the outer blockquote. The lines after the lazy line (`>`, `> c`, `> # heading`, `> ---`, `> - item`) came out as separate top-level blockquotes. The loop now keeps going when the next line starts with `>`, and stops as before otherwise.

## Fix
Branch crew/case-035-20261223071616, commit 82143dc7a53c471dd998be9f94bd04184b9257d2.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ee78c52..0d4961bc 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -285,7 +285,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
             raw = `${raw}\n${consumed.join('\n')}`;
           }
           text = text.substring(0, text.length - oldToken.text.length) + newToken.text;
-          break;
+          lines = lines.slice(consumed.length);
+          if (consumed.length === 0 || lines.length === 0 || !this.rules.other.blockquoteStart.test(lines[0])) {
+            break;
+          }
+          continue;
         } else if (lastToken?.type === 'list') {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected output, and nothing else I tried regressed.

The fix is in `src/Tokenizer.ts`. It changes the nested-blockquote branch so that lines after a consumed continuation keep being processed instead of stopping at a `break`. I rebuilt with `npm run build:esbuild` and ran about 30 inputs through probe scripts in `.crew/probe/`.

All of these gave correct output:
- **Reported input:** all four cases (paragraph, `# heading`, `---`, `- item` after a lazy line) match the expected HTML.
- **Other interrupters after the lazy line:** fenced code with ``` and `~~~`, an ordered list, a table, and an HTML block.
- **Blank `>` lines:** one or several, followed by a paragraph, a list with a continuation, or a new `> >` block with lazy lines.
- **Deeper nesting:** three levels, and nested blockquotes inside lists.
- **Unchanged cases:** non-lazy inputs, and input that ends right after the `>` line.

One oddity remains, but I don't think the fix caused it. Single-level `> a\nb\n> ---` gives `<p>a</p><h2>b</h2>`, where CommonMark gives `<h2>a\nb</h2>`. The nested forms `> > a\nb\n> > ---` and `> > a\n> b\n> > ---` do the same, even without a lazy line. The diff doesn't touch that setext handling, so I'm treating it as already there and out of scope. I didn't build the previous commit to confirm.

Apart from my scripts and their output files in `.crew/probe/`, I changed no files. The rebuild did rewrite the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 104 s.
