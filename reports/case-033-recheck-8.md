# Report: case-033

Run: case-033-20261223165705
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
FAIL: output differs
expected: "<ul>\n<li>Setup\n<ul>\n<li>Install it:\n<pre><code>npm install\n</code></pre>\n</li>\n</ul>\n</li>\n</ul>\n<p>Then run it.</p>\n<ul>\n<li>Notes\n<blockquote>\n<h2>Warning</h2>\n</blockquote>\n</li>\n</ul>\n<p>Not in the list.</p>\n<ul>\n<li>\n<ul>\n<li>\n<h1>heading</h1>\n</li>\n</ul>\n</li>\n</ul>\n<p>Not in the list.</p>\n<ul>\n<li>\n<blockquote>\n<hr />\n</blockquote>\n</li>\n</ul>\n<p>Not in the list.</p>\n<ul>\n<li>item\n<ul>\n<li>nested\nlazy line in the nested item</li>\n</ul>\n</li>\n</ul>\n"
actual:   "<ul>\n<li><p>Setup</p>\n<ul>\n<li>Install it:<pre><code>npm install\n</code></pre>\n</li>\n</ul>\n<p>Then run it.</p>\n</li>\n<li><p>Notes</p>\n<blockquote>\n<h2>Warning</h2>\n</blockquote>\n<p>Not in the list.</p>\n</li>\n<li><ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>Not in the list.</p>\n</li>\n<li><blockquote>\n<hr>\n</blockquote>\n<p>Not in the list.</p>\n</li>\n<li><p>item</p>\n<ul>\n<li>nested\nlazy line in the nested item</li>\n</ul>\n</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is c07c05c15f; older ones cannot be built).

## Cause
Unknown.

## Fix
No verified fix.

## Second opinion
Not run.

## Tirion permissions
- treat (run 2): mode fail-on-ask, 0 approved automatically, 2 denied
- treat (run 3): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 3. Active time: 223 s.
