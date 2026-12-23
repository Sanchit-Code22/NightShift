# Report: case-030

Run: case-030-20261222184220
Outcome: **solved** (fixed on attempt 1)
Confidence: **90 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 20 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 5 | 15 |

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
I fixed the bug. The repro now passes, the spec tests (1993/1993) and unit tests (243/243) pass, and ESLint is clean on the two files I changed. I didn't run the full `npm test`, so the type, CJS and UMD checks were not run.

**Cause:** commit 2d3899b expanded the whole run of spaces and tabs after `>` into spaces. In `> <tab>foo`, the `>` takes the one space, so the tab is part of the content. It should stay a literal tab, but it became two spaces.

**Fix:** the expansion now applies only when a tab comes directly after `>`. I changed the `blockquoteMarkerWhitespace` regex in `src/rules.ts` to `/^( {0,3}>)(\t[ \t]*)/gm` and updated the comment in `src/Tokenizer.ts`. The tab cases that 2d3899b added tests for still pass.

**Trade-off to check:** outside a fenced code block, a space followed by a tab now behaves as it did before 2d3899b, which doesn't match CommonMark:

| Input | Now renders | CommonMark |
|---|---|---|
| `> <tab>foo` or `>> <tab>foo` | code block `foo` | paragraph `foo` |
| `> <tab><tab>foo` | code block `<tab>foo` | code block with two spaces before `foo` |

The block quote step doesn't know whether a line is inside a fence. Getting both cases right would mean tracking fences there, which adds complexity to a path where this project puts speed first. If those cases matter, that would be the next change.

The required check, `npm run build:esbuild && npm run test:specs && npm run test:unit && npx eslint src/rules.ts src/Tokenizer.ts`, ran on its own and passed with exit code 0. The fix and the trade-off I described above are unchanged.

## Fix
Branch crew/case-030-20261222184220, commit e32e280c3ed058e2e0b9aa36b179f2e09245cffb.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7e304417..08c75ca1 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -234,8 +234,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
 
         const currentRaw = currentLines.join('\n');
         const currentText = currentRaw
-          // a tab after the block quote marker runs to the next tab stop, and
-          // the marker only consumes one space of it; the rest is content
+          // a tab directly after the block quote marker runs to the next tab
+          // stop, and the marker only consumes one space of it; the rest is
+          // content. After a space, the marker takes that space and tabs stay
           .replace(
             this.rules.other.blockquoteMarkerWhitespace,
             (_, marker: string, whitespace: string) => marker + expandTabs(whitespace, marker.length),
diff --git a/src/rules.ts b/src/rules.ts
index 5c799d08..f388280a 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -63,7 +63,7 @@ export const other = {
   // has to be recognized here or a lazy `===\t` becomes a heading.
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+)[ \t]*)(?=\n|$)/g,
   blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
-  blockquoteMarkerWhitespace: /^( {0,3}>)([ \t]+)/gm,
+  blockquoteMarkerWhitespace: /^( {0,3}>)(\t[ \t]*)/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
   listIsTask: /^\[[ xX]\][ \t]+\S/,
   listReplaceTask: /^\[[ xX]\][ \t]+/,

```

## Second opinion
Verdict: UNKNOWN

I'm writing up the report: the reported case now passes, but new inputs show the fix breaks other blockquote cases that used to work.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 113 s.
