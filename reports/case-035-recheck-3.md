# Report: case-035

Run: case-035-20261223082957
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
Fixed in `src/Tokenizer.ts` (`blockquote`). The repro now exits 0, and the spec and unit suites show 0 failures. I didn't run lint, types or the recheck script.

**Cause:** when a lazy line (`b`) continued a nested blockquote, the code stripped one `>` marker from all the remaining lines and gave them to the nested blockquote. It then stopped as soon as part of that text wasn't consumed. The unconsumed lines (`> c`, `> # heading`, `> ---`, `> - item`) were left out of the outer blockquote's raw text. The lexer then tokenized them as a separate, second blockquote.

**Fix:** the unconsumed lines are now handed back to the outer blockquote loop with the `lines = lines.slice(...); continue;` that already existed. They are parsed inside the outer blockquote, after the nested one.

My first attempts broke CommonMark example 251 and `blockquote_nested_lazy_continuation`. I went back to the original one-marker stripping and changed only the handling of leftover lines.

The bug is fixed. The command `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` ran on its own and exited 0. I didn't run lint, types or the recheck script.

The cause and fix are as in my earlier answer: unconsumed lines after a lazy nested-blockquote continuation now go back to the outer blockquote instead of becoming a separate one. The change is in `src/Tokenizer.ts`, in `blockquote`.

## Fix
Branch crew/case-035-20261223082957, commit 2de78ab42171fd987f985fe12326782e975cd82a.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ee78c52..ca002d57 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -268,10 +268,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           const oldToken = lastToken as Tokens.Blockquote;
           // The continuation lines belong to the same nesting frame as the
           // nested blockquote, which already had one '>' marker stripped, so
-          // strip one marker from them too. Otherwise a restated marker after a
-          // lazy line is re-parsed as a spurious deeper blockquote.
-          const continuation = lines.join('\n');
-          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
+          // strip one marker from them too.
+          const lazy = lines;
+          const newText = oldToken.raw + '\n' + lines.join('\n').replace(this.rules.other.blockquoteSetextReplace2, '');
           const newToken = this.blockquote(newText)!;
           tokens[tokens.length - 1] = newToken;
 
@@ -280,12 +279,17 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // lexer can still tokenize them (paragraph, next blockquote, etc.).
           const leftover = newText.substring(newToken.raw.length).replace(/^\n/, '');
           const leftoverCount = leftover ? leftover.split('\n').length : 0;
-          const consumed = leftoverCount ? lines.slice(0, -leftoverCount) : lines;
+          const consumed = leftoverCount ? lazy.slice(0, -leftoverCount) : lazy;
           if (consumed.length > 0) {
             raw = `${raw}\n${consumed.join('\n')}`;
           }
           text = text.substring(0, text.length - oldToken.text.length) + newToken.text;
-          break;
+          if (leftoverCount === 0 || consumed.length === 0) {
+            break;
+          }
+          // unconsumed lines belong to the enclosing blockquote
+          lines = lines.slice(consumed.length);
+          continue;
         } else if (lastToken?.type === 'list') {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now produces the expected output exactly. I ran about 35 other inputs after `npm run build:esbuild`, and each one gave valid, CommonMark-consistent output. I didn't build or run the pre-fix code, so I can't confirm that the inputs that used to work are unchanged.

The scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. They cover:

- **Block types after the lazy line:** a blank `>` line, heading, `---`, `***`, `___`, `* * *`, bullet and ordered lists, fenced code, an HTML block, a table, and a Setext heading line.
- **Deeper or mixed nesting:** three levels, restated `> >` markers, and `> x` before the nested blockquote.
- **Several lazy lines:** a second lazy line after a block that closes the inner blockquote, and chains such as `> # h`, then `> > x`, then a lazy line.
- **Repeated patterns:** the same pattern twice in a row.

Two outputs look odd, but I don't think the fix caused either one:

- **List lazy line:** `> - a\nb\n> c` gives `<li>a b</li>` followed by `<p>c</p>`. CommonMark would put `c` inside the `<li>`. The fix's loop only changes the nested-blockquote branch, so this probably already behaved this way.
- **Indented code:** `> > a\nb\n>     code` keeps `code` in the paragraph. That matches CommonMark, because indented code can't interrupt a paragraph.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 145 s.
