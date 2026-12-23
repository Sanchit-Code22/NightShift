# Report: case-001

Run: case-001-20261223125411
Outcome: **unsolved** (verification failed after 2 retries)
Confidence: **0 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 0 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 0 | 15 |
| second opinion could not break the fix | 0 | 15 |

## Evidence
Repro test before the fix:

```
blockquote>\n<p>A | B\n --\t| -\n\nmore</p>\n</blockquote>\n</li>\n</ul>\n<hr>\n<p>here\na\n--\t| -</p>\n<hr>\n<p>first\nA | B\n--\t| -</p>\n<hr>\n<ul>\n<li><ul>\n<li>foo\nA | B\n--\t| -</li>\n</ul>\n</li>\n</ul>\n<hr>\n<ul>\n<li>first\n# A | B\n-- | -</li>\n</ul>\n<hr>\n<ul>\n<li>first\n&gt; A | B\n-- | -</li>\n</ul>\n<hr>\n<ul>\n<li>first\n- A | B\n-- | -</li>\n</ul>\n<hr>\n<ul>\n<li>first\n<div></div> | B\n-- | -</li>\n</ul>\n<hr>\n<ul>\n<li>first\n~~~ A | B\n-- | -</li>\n</ul>\n<hr>\n<ol>\n<li><blockquote>\n<blockquote>\n<p>foo</p>\n<ol>\n<li><table>\n<thead>\n<tr>\n<th>A</th>\n<th>B</th>\n</tr>\n</thead>\n</table>\n</li>\n</ol>\n</blockquote>\n</blockquote>\n</li>\n</ol>\n<hr>\n<ol>\n<li><blockquote>\n<ol>\n<li>foo\nbar\nbaz</li>\n<li><table>\n<thead>\n<tr>\n<th>A</th>\n<th>B</th>\n</tr>\n</thead>\n</table>\n</li>\n</ol>\n</blockquote>\n</li>\n</ol>\n<hr>\n<ol>\n<li><blockquote>\n<blockquote>\n<p>foo\nbar\n==</p>\n<ol>\n<li><table>\n<thead>\n<tr>\n<th>A</th>\n<th>B</th>\n</tr>\n</thead>\n</table>\n</li>\n</ol>\n</blockquote>\n</blockquote>\n</li>\n</ol>\n<hr>\n<ol>\n<li><blockquote>\n<ol>\n<li>foo\n -- | -</li>\n<li>A | B\n   --\t| -</li>\n</ol>\n</blockquote>\n</li>\n</ol>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 9657f0bd41; older ones cannot be built).

## Cause
Unknown.

## Fix
No verified fix.

## Second opinion
Not run.

## Tirion permissions
- treat (run 1): mode fail-on-ask, 0 approved automatically, 2 denied
- treat (run 2): mode fail-on-ask, 0 approved automatically, 2 denied
- treat (run 3): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 3. Active time: 467 s.
