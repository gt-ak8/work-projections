# Snapshot as the contract between source and engine

Every `forecast run` writes a versioned `snapshot.json` containing the fetched `WorkItem[]` plus source metadata (`fetchedAt`, source descriptor, `effortFieldId`). A `SnapshotSource` can replay a run from this file, bypassing Jira entirely.

## Why

Jira data changes under us — closing a ticket today changes the answer to "what was done yesterday". Freezing the source as a snapshot gives reproducibility (replay the same projection later), offline iteration (tweak filters/windows without re-fetching), audit (compare snapshots taken on different dates to see how the projection drifted), and a clean test boundary (the engine is testable from JSON fixtures without any Jira mock).

## Consequences

- The snapshot schema is versioned (`version: "v1"`); we bump on incompatible changes and accept old snapshots indefinitely or fail with a clear message.
- The snapshot is the public boundary — anything we add to it becomes a contract.
- `SnapshotSource` is a first-class peer of `JiraEpicSource`, not a debug-only tool.
