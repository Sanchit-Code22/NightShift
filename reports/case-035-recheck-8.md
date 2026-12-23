# Report: case-035

Run: case-035-20261223170141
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
The bug is fixed. `.crew/repro.mjs` passes, the spec suite (1981 tests) passes, and so do the unit tests (242).

**Cause:** In `Tokenizer.blockquote` (`src/Tokenizer.ts`), a lazy continuation line (`b`) after a nested quote (`> > a`) re-parsed the rest of the quote with the outer `>` markers stripped. After that, the code stopped with `break`. Everything after the nested quote's end, such as `>`, `> c`, `> # heading`, `> ---` and `> - item`, was left out of the outer quote. The lexer then parsed those lines as separate top-level blockquotes.

**Fix:** After the nested blockquote takes the continuation lines it consumes, the tokenizer now keeps looping if the next remaining line still starts with `>`. Those lines are then parsed as content of the outer blockquote. If the next line has no marker, it still breaks as before, so unmarked lines after a quote still end it (`blockquote_empty_nested_following_text`, `blockquote_lazy_after_table`).

I didn't add a spec test, since you said not to change test files.

The bug is fixed, and the full check now passes. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0. `.crew/repro.mjs` also printed `PASS` earlier, after the last edit.

## Fix
Branch crew/case-035-20261223170141, commit 6301aa538f8c9819f0d64dd168bb2876ad54cc5e.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ee78c52..c32a940b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -285,6 +285,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
             raw = `${raw}\n${consumed.join('\n')}`;
           }
           text = text.substring(0, text.length - oldToken.text.length) + newToken.text;
+          lines = lines.slice(consumed.length);
+          // remaining lines that still carry a marker belong to this blockquote
+          if (lines.length > 0 && this.rules.other.blockquoteStart.test(lines[0])) {
+            continue;
+          }
           break;
         } else if (lastToken?.type === 'list') {
           // include continuation in nested list

```

## Second opinion
Verdict: HOLDS

The fix held against every new input I tried. I only ran a script and read the output, so no files changed apart from the scripts under `.crew/probe/`.

The four inputs from the report now give the expected output. A lazy-continuation line (`b`) inside a nested blockquote no longer closes both quotes when the next `>` line is blank or starts a heading, `---`, a list or a fence.

These new inputs all gave CommonMark-correct HTML:
- A fenced code block after the lazy line.
- An ordered list (`> 1. x`) after the lazy line.
- A table header after the lazy line.
- `<div>` after the lazy line, which correctly closes the inner quote.
- Three-level nesting with a lazy line: `> > > a\nb\n> > c\n> d` stays one paragraph in the innermost quote.
- A trailing blank `>` line after the lazy line.
- A real `> > c` continuation and a plain `> c` lazy continuation.
- A heading after the lazy line with the inner marker repeated (`> > # h`).
- A blank-line-separated pair of blockquotes, where each is parsed independently.

Whitespace-only oddities, which the comparison rule ignores:
- `> > a\nb\n> Setext\n> ===` renders `<p>a\nb\nSetext\n    ===</p>`. There is a stray indent before `===`. The text itself is right, because `===` can't be a setext underline when the line is lazy.
- `> > a\nb\n>     code` keeps the leading spaces (`    code`) inside the paragraph.

I didn't build the old code to confirm these two predate the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 100 s.
