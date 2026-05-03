# Three modules: source, classifier, engine — engine is pure

The pipeline is split into three modules with strict separation: **source** (IO, Jira-aware, returns `WorkItem[]`), **classifier** (pure, applies the filter chain), and **engine** (pure, computes time series + regressions + intersection). The engine receives no IO handles and no clock — `Date` arguments are passed in by the caller; "today" is resolved at the CLI layer.

## Why

The engine is the project's deepest module: a pure function from `(WorkItem[], windows, defaultEffort) → series + regressions + intersection`. Keeping it pure makes it trivially testable on fixtures, allows alternative algorithms (Monte Carlo) to be slotted in later behind the same signature, and prevents Jira concepts from leaking into the math. The classifier sits between source and engine because filtering is shared between any future source and any future engine.

## Consequences

- The Jira API is reachable only from `src/sources/jira/`. Anywhere else importing it is a smell.
- The engine never calls `new Date()`. Tests provide a fake "today" by passing the date explicitly.
- Adding a new source (Linear, GitHub Projects, CSV) only requires implementing `Source` and producing `WorkItem[]`.
