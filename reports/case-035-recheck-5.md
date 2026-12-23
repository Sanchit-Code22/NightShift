# Report: case-035

Run: case-035-20261223105644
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
The repro now exits 0, and both `npm run test:specs` and `npm run test:unit` exited 0 when I reran them. I didn't run lint, types or the full `npm test`.

My grep for pass/fail counts printed nothing, so the exit codes are my only evidence for those two suites.

**Cause:** in `Tokenizer.blockquote`, a lazy continuation line like `b` after a nested `> > a` triggers a re-parse of the nested blockquote together with the following lines. The code then did `break`, leaving the unconsumed lines (`>`, `> c`, `> # heading` and so on) outside the outer blockquote's `raw`. The lexer re-tokenized them as a separate top-level blockquote. That is why `c`, the heading, the `hr` and the list landed in their own `<blockquote>`.

**Fix:** after re-parsing the nested blockquote, the loop now drops only the consumed lines from `lines` and continues with the rest. It breaks only if nothing was consumed. The leftover lines stay in the outer quote with their markers handled normally. The change is in `src/Tokenizer.ts`.

## Fix
Branch crew/case-035-20261223105644, commit 67af42494452c1721a11f1282539642a87168666.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ee78c52..89d471ae 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -268,8 +268,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           const oldToken = lastToken as Tokens.Blockquote;
           // The continuation lines belong to the same nesting frame as the
           // nested blockquote, which already had one '>' marker stripped, so
-          // strip one marker from them too. Otherwise a restated marker after a
-          // lazy line is re-parsed as a spurious deeper blockquote.
+          // strip one marker from them too.
           const continuation = lines.join('\n');
           const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
           const newToken = this.blockquote(newText)!;
@@ -285,7 +284,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
             raw = `${raw}\n${consumed.join('\n')}`;
           }
           text = text.substring(0, text.length - oldToken.text.length) + newToken.text;
-          break;
+          lines = lines.slice(consumed.length);
+          if (consumed.length === 0) break;
+          continue;
         } else if (lastToken?.type === 'list') {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;

```

## Second opinion
Verdict: HOLDS

The fix held. I couldn't get a wrong output from any new input, and the reported input now gives the expected output.

I rebuilt with `npm run build:esbuild` and ran about 28 extra inputs through `new Marked({silent:true})`. The scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

- **Lazy line then a block start:** after `> > a` plus a lazy `b`, I tried a fenced code block, a table, an ordered list, `* * *`, a nested `>>` line, an indented line, a blank `>` line and a deeper (3-level) nesting. In each, the second-level quote closes and the block lands in the outer quote.
- **Lazy line then more text:** `> > a\nb\n> c` keeps `c` in the same paragraph, as CommonMark does. `> > a\nb\n\nc` closes both quotes and gives a top-level `<p>c</p>`. A `>` blank line followed by `> c` or `> > c` also behaves correctly.
- **Continuation after a heading:** `> # h` followed by `> text` or by `> > x` renders correctly.

I found two odd results that are not caused by the fix:

- **Unclosed `<div>`:** `> > a\nb\n> <div>` renders `<div></blockquote>`. The single-level `> <div>` gives the same output.
- **Setext underline:** `> > a\nb\n> Setext\n> ===` merges everything into one paragraph with a stray indented `===`. This needs a setext underline directly after a lazy line inside nested quotes, and the single-level case already behaves oddly in a different way.

I did not rebuild the commit before the fix to compare, so those two are unconfirmed as pre-existing.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 78 s.
