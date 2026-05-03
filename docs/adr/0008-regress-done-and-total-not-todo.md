# Regress done and total; derive todo; intersect done and total

The engine fits two linear regressions: one on **done effort** (cumulative resolved effort), one on **total effort** (cumulative created effort). **Todo effort** is reported as the derived `total - done` but is *not* regressed. The estimated completion date is the intersection of the **done trend** and the **total trend** lines.

## Why

The naive approach would be to regress done and todo and intersect those — but that ignores scope creep. If new tickets are added during the project, total grows, and a flat or shrinking todo trend will mislead. Regressing on **total** captures the rate at which scope is being added; regressing on **done** captures the rate of completion. Their intersection is the date at which "completed work has caught up to the (still-growing) scope" — the meaningful answer.

## Consequences

- The chart shows five series (three actuals + two trends) and one intersection marker.
- A flat or shrinking project (no scope creep) produces a flat **total** trend, and the intersection collapses to the "naive done-vs-todo" answer — so the model degrades gracefully to the simple case.
- If **total** grows faster than **done**, the intersection is `null` — a meaningful "you'll never finish at this rate" signal.
