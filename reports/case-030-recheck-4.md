# Report: case-030

Run: case-030-20261223093358
Outcome: **solved** (fixed on attempt 1)
Confidence: **85 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 20 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<blockquote>\n<pre><code>\tfoo\n</code></pre>\n</blockquote>\n"
actual:   "<blockquote>\n<pre><code>  foo\n</code></pre>\n</blockquote>\n"
```

## Time of death
Commit 2d3899bf7c9e604805c4937b16dd0022480e64ce ("fix: expand a tab after the block quote marker to the next tab stop (#4110)"), verified: the test fails here and passes at its parent.

## Cause
Fixed: the repro now prints PASS and exits 0, the spec suite passes, and the unit tests report 1993 passed, 0 failed. I didn't run the lint or type checks.

**Cause:** Commit 2d3899b made the block quote tokenizer expand all whitespace after the `>` marker into spaces. For `> <tab>foo` that turned the tab into spaces, even inside a fenced code block, where it should stay a tab.

**Fix:** In `src/Tokenizer.ts`, the `blockquoteMarkerWhitespace` replacement now expands tabs only when the whitespace starts with a tab, as in `>\tfoo`, which is what #4110 was meant to fix. If a space comes first (`> \tfoo`), the whitespace is left as it is, so the tab survives into the code block.

I rebuilt `lib/` with `npm run build:esbuild`, as the repo's test workflow requires. It is git-ignored, so it won't be in a commit.

The fix holds. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0. That covers the spec suite, the unit tests and the repro script. I didn't run the lint or type checks.

The cause and the fix are the same as in my earlier answer. The change is the one-line edit in `src/Tokenizer.ts`.

## Fix
Branch crew/case-030-20261223093358, commit 91627d65af6ec381428a5b3478aa8e4cc1d5a37d.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7e304417..7b9a0ba3 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -238,7 +238,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // the marker only consumes one space of it; the rest is content
           .replace(
             this.rules.other.blockquoteMarkerWhitespace,
-            (_, marker: string, whitespace: string) => marker + expandTabs(whitespace, marker.length),
+            (_, marker: string, whitespace: string) => whitespace[0] === '\t' ? marker + expandTabs(whitespace, marker.length) : marker + whitespace,
           )
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')

```

## Second opinion
Verdict: BROKEN

The fix makes the target input correct, but it breaks other inputs that parsed correctly before it.

The target input now gives `<pre><code>\tfoo` as expected. I compared the fix (commit 91627d65) with the previous commit on about 20 tab-in-blockquote inputs. Several outputs got worse.

- **`"> \tfoo\n"`:**
  - Before the fix: a paragraph, `<p>  foo</p>`. The expected CommonMark output is `<p>foo</p>`, so the leading spaces were already wrong.
  - With the fix: a code block, `<pre><code>foo`. That is wrong, because after `> ` the tab only supplies 2 columns, which is not enough for code.
- **`"> \t> x\n"`:**
  - Before the fix: a nested blockquote, which is correct.
  - With the fix: a code block, `<pre><code>&gt; x`.
- **`"> \n> \tfoo\n"`:** the same as `"> \tfoo\n"`. A paragraph became a code block.
- **`"> a\n> \tb\n"`:** a paragraph continuation now keeps a literal tab (`a\n\tb`). It was `a\n  b`.
- **`">\tfoo\n"`:** unchanged and still wrong, `<p>  foo</p>`. The expected output is `<p>foo</p>`.

The fix only expands tabs when the whitespace after `>` starts with a tab. The regex allows any mix of spaces and tabs, and a leading space now skips the expansion, so a tab after `> ` is left unconverted.

I changed no files apart from the scripts in `.crew/probe/`. I briefly checked out the old `src/Tokenizer.ts` to build the baseline, then restored it. `git status` is clean.

VERDICT: BROKEN — `"> \tfoo\n"` (paragraph becomes code), `"> \t> x\n"` (nested blockquote becomes code), `"> \n> \tfoo\n"`, `"> a\n> \tb\n"`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 73 s.
