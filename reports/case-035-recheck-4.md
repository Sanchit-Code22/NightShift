# Report: case-035

Run: case-035-20261223094203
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
The bug is fixed: `.crew/repro.mjs` now passes, along with all 1981 spec tests and 242 unit tests.

**Cause:** In `Tokenizer.blockquote` (`src/Tokenizer.ts`), a lazy continuation line (like `b`) is merged into the nested blockquote. After that, the code `break`s out of the loop. That ended the outer blockquote early, so the lines that still had a `>` marker (`>`, `> c`, `> # heading`, `> ---`, `> - item`) were lexed as a separate blockquote.

**Fix:** After merging the continuation into the nested blockquote, the tokenizer now drops the lines it consumed from the pending lines. If the next remaining line starts with `>`, it continues the loop, so those lines are parsed as part of the outer blockquote. Otherwise it breaks as before.

I didn't add a new spec fixture.

## Fix
Branch crew/case-035-20261223094203, commit e87a23901f85d183e120025185025a0b0c25927d.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ee78c52..b422785d 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -285,6 +285,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
             raw = `${raw}\n${consumed.join('\n')}`;
           }
           text = text.substring(0, text.length - oldToken.text.length) + newToken.text;
+          lines = lines.slice(consumed.length);
+          // remaining lines that carry a marker still belong to this blockquote
+          if (lines.length > 0 && this.rules.other.blockquoteStart.test(lines[0])) {
+            continue;
+          }
           break;
         } else if (lastToken?.type === 'list') {
           // include continuation in nested list

```

## Second opinion
Verdict: HOLDS

The fix held against every new input I tried, and the original input now produces the expected output.

I rebuilt with `npm run build:esbuild` and ran about 19 inputs through `.crew/probe/p.mjs`. The fix is the committed change in `src/Tokenizer.ts`, in the `blockquote` continuation handling.

- **Original input:** all four blocks match the expected HTML. `c`, `# heading`, `---` and `- item` each stay inside the outer blockquote, after the nested one.
- **Lazy continuation:**
  - `> > a\nb\n> c` and `> > a\n> b\n> c` give one inner paragraph `a b c`.
  - `> > a\nb\n> > c` and `> > > a\nb\n> > c\n> d\ne` also merge into one paragraph at the right depth.
  - `> > a\nb\n> > > c\nd\n> e` nests correctly and merges the lazy lines.
- **Blank `>` line:** `> > a\nb\n>\n> c\nd` ends the inner quote and gives `<p>c d</p>` in the outer one. `> > a\n>\n> c` and a longer mixed case with a later `> > d` split correctly.
- **Real blank line:** `> > a\nb\n\n> c` gives two separate blockquotes.
- **Other block types after the lazy line:**
  - A fenced code block, an ordered list, raw HTML and `> - a\nb\n> c` all land at the outer level as expected.
  - `> > - a\nb\n> c` merges `c` into the list item, which is correct lazy behaviour.
  - Indented `>     code` stays lazy paragraph text.
- **Input that used to work:** `> a\nb\n> c` still gives a single paragraph.

One case I'm unsure of is a GFM table after a lazy line: `> > a\nb\n> | a | b |\n> |---|---|\n> | 1 | 2 |`. It renders the table inside the inner blockquote, after the `a b` paragraph. CommonMark and GFM are ambiguous here, and marked's table-interrupts-paragraph behaviour makes it plausible. I count it as an edge case, not a regression.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 72 s.
