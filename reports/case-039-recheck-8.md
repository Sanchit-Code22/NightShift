# Report: case-039

Run: case-039-20261223170610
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
iffers
expected: "<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody>\n</table>\n</blockquote>\n<p>not quoted</p>\n<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody>\n</table>\n</blockquote>\n<p>not quoted</p>\n<blockquote>\n<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody>\n</table>\n</blockquote>\n</blockquote>\n<p>not quoted</p>\n"
actual:   "<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody></table>\n<p>not quoted</p>\n</blockquote>\n<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody></table>\n<p>not quoted</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody></table>\n<p>not quoted</p>\n</blockquote>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 244941a192; older ones cannot be built).

## Cause
The bug was in `blockquote()` in `src/Tokenizer.ts`. It let lazy continuation lines join a blockquote that ended in a table. In your input, the "not quoted" line after each table got pulled inside the quote and rendered as a paragraph there.

The fix is one line. The existing "cannot continue" check now includes `table`, alongside code, heading, hr and html. A table can't take lazy continuation, so the following line is parsed as a normal paragraph outside the blockquote.

After rebuilding, `.crew/repro.mjs` prints PASS and exits 0, and all 1967 spec tests pass. I ran the spec suite and the unit tests, but not lint or the type check.

I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0, so the build, spec tests and unit tests all pass with the fix in place. Lint and the type check were not run.

## Fix
Branch crew/case-039-20261223170610, commit 11084eb183df5f1c2df8254a33f75c79ca8979ac.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 10b98710..d765a093 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -260,7 +260,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
 
         const lastToken = tokens.at(-1);
 
-        if (lastToken?.type === 'code' || lastToken?.type === 'heading' || lastToken?.type === 'hr' || lastToken?.type === 'html') {
+        if (lastToken?.type === 'code' || lastToken?.type === 'heading' || lastToken?.type === 'hr' || lastToken?.type === 'html' || lastToken?.type === 'table') {
           // blockquote continuation cannot be preceded by a code block, heading, hr or html block
           break;
         } else if (lastToken?.type === 'blockquote') {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The original input now gives the expected HTML. Each table closes inside its own blockquote, and `<p>not quoted</p>` comes after the blockquote. This holds for single and double nesting, and for the no-leading-pipe form.

I built with `npm run build:esbuild` and ran probes from `.crew/probe/a.mjs`. These new inputs all gave sensible output:
- **Plain tables:** a table with no blockquote still absorbs a following plain line as a row, which is standard GFM. A `> quote` line after a plain table starts a new blockquote.
- **Blockquote tables:** a table followed by a blank line and a paragraph keeps the table inside the blockquote and the paragraph outside it. Multiple body rows with a lazy trailing line give the right result. A `>` line with nothing after it, followed by `> text`, gives a table and then `<p>` inside the blockquote.
- **Interrupting blocks:** an hr, a heading or a fenced code block after a quoted table all leave the blockquote and parse normally.
- **No-space form:** `>| a |` works.
- **Lists:** a table inside a list item, and one inside a blockquote's list item, both render. In both, the unindented following line is absorbed as a row. I didn't compare this against the pre-fix build, so I can't say whether it changed. It is also ambiguous under the spec.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 68 s.
