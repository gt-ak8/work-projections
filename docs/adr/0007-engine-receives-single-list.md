# The engine receives one list of items and partitions done/todo per date

The engine's input is a single `WorkItem[]`, not two pre-partitioned lists. The done/todo split is computed *inside* the engine, freshly at each date `D` of the display window (`done if resolvedAt ≤ D, else todo`). The classifier is responsible only for excluding noise, not for assigning items to buckets.

## Why

We initially considered passing two lists (done items + todo items). It collapsed when we realized the projection is a *time series*: the same item is "todo" on day 10 and "done" on day 50. Pre-partitioning would have required the caller to encode the temporal logic that the engine already needs to perform. One list + per-date partition is conceptually cleaner and removes a class of "what if both lists contain the same id?" inconsistencies.

## Consequences

- The classifier's interface is "list in, list out" — one transformation, not two.
- The engine's done/todo split is deterministic given the input list and `resolvedAt` values.
- The CLI exposes only `--exclude-*` filters (subtractive); there is no need for `--include-done` / `--include-todo` flags.
