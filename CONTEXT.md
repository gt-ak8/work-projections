# forecast

`forecast` is a CLI + TypeScript library that answers one question for a body of work in Jira: **when will it be done?** It fetches issues, computes daily cumulative effort series, fits linear regressions on a recent observation window, and reports the date at which the trend of completed effort meets the trend of total effort.

## Language

**Work item**:
The atom of a projection. A piece of work with `id`, `createdAt`, `resolvedAt` (nullable), `status`, `type`, `labels`, and an optional `effort`. The engine knows nothing else about it.
_Avoid_: ticket, issue, story (project-internally; "issue" is fine when speaking *about* Jira).

**Source**:
Anything that produces a list of **work items**. A pluggable interface with implementations for Jira (by epic, by JQL, by keys) and for snapshots.
_Avoid_: provider, fetcher, connector (use "source").

**Snapshot**:
A frozen, versioned JSON file containing fetched **work items** plus the metadata of the source query (epic key, instance, fetched timestamp, `effortFieldId`). The contract between the IO layer and the **engine**.
_Avoid_: dump, export, cache.

**Filter**:
A predicate over **work items** that excludes noise (deprecated items, etc.) before the engine. Filters compose as a chain — an item passes only if every filter accepts it.
_Avoid_: rule, exclusion, criterion.

**Display window**:
The full date range `[start, end]` shown in the projection chart. Daily values are computed for every date in this range.
_Avoid_: range, period, timespan.

**Observation window**:
A subset of the **display window**, in the past, used to fit the regressions. Default: last 21 days ending today. Independent of the **display window**.
_Avoid_: training window, fitting range.

**Engine**:
The pure function that takes filtered **work items**, the two windows, and a `defaultEffort`, and returns the daily series, the two regressions, and the **intersection**. No IO. No clock.
_Avoid_: calculator, projector.

**Done effort** / **Total effort** / **Todo effort**:
Three daily cumulative series. **Done effort**(D) sums `effort` over items where `resolvedAt ≤ D`. **Total effort**(D) sums `effort` over items where `createdAt ≤ D`. **Todo effort**(D) is `total - done` (derived, not regressed).
_Avoid_: completed/remaining/scope (use the explicit names).

**Intersection**:
The point where the **done trend** line meets the **total trend** line — the estimated completion date. May be `null` when the lines are parallel or diverge.
_Avoid_: ETA, completion point, finish line (use "intersection" in artifacts; "estimated completion date" in user-facing prose).

**Projection**:
The artifact produced by a **run** — a JSON file (`projection.json`) containing the run's inputs (source, **display window**, **observation window**, filters, default effort), the daily **done/total/todo effort** series with the regression trends, and the **intersection**. Self-contained: it is everything the **viewer** needs to render the chart.
_Avoid_: result, output, report (use "projection" for the artifact; "running a forecast" for the act of computing).

**Run**:
A single execution of `forecast run`. Produces a self-contained **run directory** under `./projections/<YYYY-MM-DD_HH-MM-SS>[_<label>]/`.
_Avoid_: execution, invocation.

**Run directory**:
The folder produced by a **run**, containing `snapshot.json`, `projection.json`, and `viewer.html`. Portable: zip it and a teammate can open the chart offline (modulo CDN for uPlot).
_Avoid_: output dir, results folder.

## Relationships

- A **source** produces zero or more **work items**.
- The classifier applies a chain of **filters** to a list of **work items** and yields the engine input.
- The **engine** consumes filtered **work items** + a **display window** + an **observation window** and produces the **done effort**, **total effort**, **todo effort** series, two regressions, and an **intersection** (or `null`).
- A **run** writes a **snapshot**, a **projection** (`projection.json`), and a `viewer.html` into a **run directory**.
- A **snapshot** can itself be a **source** (replay without re-fetching Jira).

## Example dialogue

> **Engineer**: "If I run a **forecast** on epic `JIRAF-123` with **observation window** of 30 days, what does the **engine** see?"
>
> **Designer**: "It sees the list of **work items** that came back from the **JiraEpicSource**, minus anything excluded by your **filters**. It computes **done effort** and **total effort** day by day across the **display window**, fits regressions only on the **observation window**, and reports the **intersection** of the two trend lines."
>
> **Engineer**: "What if the **intersection** is in the past?"
>
> **Designer**: "It's still reported in `projection.json`, but the **viewer** flags it as suspicious — it usually means the data is noisy or the **observation window** is unrepresentative."

## Flagged ambiguities

- "Done" was ambiguous early in design — could have meant "ticket has status Done" or "ticket has a `resolvedAt` timestamp". Resolved: in this project, **done effort** is computed from `resolvedAt`, not status. Status is available on **work items** for filtering only.
- "Projection" can mean either the act of computing or the artifact. We use it for the *artifact* — the JSON file produced by a **run** (see the **Projection** entry above). The act is "running a forecast".
- "Throughput" is a term from agile forecasting we deliberately avoid in artifacts. The engine speaks in **done effort** and its slope; "throughput" appears only in user-facing prose when explaining what the slope represents.
