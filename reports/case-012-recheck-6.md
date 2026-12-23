# Report: case-012

Run: case-012-20261223130601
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
c</li>\n</ol>\n</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n<ol>\n<li>b</li>\n</ol>\n</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n00. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n02. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n0000000001. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n01.\n02. b</li>\n</ul>\n<p>a</p>\n<ol>\n<li>b</li>\n<li>c</li>\n</ol>\n<p>a</p>\n<ol>\n<li>b</li>\n</ol>\n<p>a\n00. b</p>\n<p>a\n02. b</p>\n<p>a\n0000000001. b</p>\n<p>a\n01.\n02. b</p>\n<table>\n<thead>\n<tr>\n<th>a</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>1</td>\n</tr>\n</tbody>\n</table>\n<ol>\n<li>b</li>\n</ol>\n"
actual:   "<ul>\n<li>a\n01. b\n02. c</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n000000001. b\n000000002. c</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n01) b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n00. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n02. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n0000000001. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n01.\n02. b</li>\n</ul>\n<p>a\n01. b\n02. c</p>\n<p>a\n000000001. b</p>\n<p>a\n00. b</p>\n<p>a\n02. b</p>\n<p>a\n0000000001. b</p>\n<p>a\n01.\n02. b</p>\n<table>\n<thead>\n<tr>\n<th>a</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>1</td>\n</tr>\n<tr>\n<td>01. b</td>\n</tr>\n</tbody></table>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 811ea59aca; older ones cannot be built).

## Cause
Unknown.

## Fix
No verified fix.

## Second opinion
Not run.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 3. Active time: 247 s.
