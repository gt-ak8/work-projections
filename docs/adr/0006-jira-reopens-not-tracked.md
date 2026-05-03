# Reopened Jira issues are tracked by their last resolution only

`resolvedAt` is mapped from `fields.resolutiondate`, which Jira overwrites on each resolution. An issue resolved → reopened → resolved again contributes to **done effort** only from its *last* resolution date. We do not parse Jira changelogs to reconstruct the historical resolution timeline.

## Why

Reconstructing the full resolution history requires fetching and parsing each issue's changelog (a separate, expensive API call per issue), then re-deriving step-function adjustments to the cumulative series. The cost is high; the benefit is small in workflows where reopens are rare. Akur8's usage is a "reopens are unusual" pattern — accepting the simplification is reasonable.

## Consequences

- Projections may be slightly pessimistic in the short term when an item gets reopened (the throughput credit on the original resolution date is silently rewritten).
- The error message budget for "this snapshot looks weird" is on the user — we don't detect or warn about heavy reopen activity.
- If reopens become a real problem, the fix is additive (parse changelog when fetching) and does not break the snapshot schema, only enriches it.
