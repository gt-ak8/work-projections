# work-projections

`forecast` answers one question for a body of work in Jira: **when will it be done?** Reach for it when you have an epic (or a JQL query, or a list of keys) and want a defensible "estimated completion date" instead of a gut feel.

It works by looking at recent throughput — the slope of completed effort over the last N days — and projecting that slope forward until completed effort meets total scope. The result can shift noticeably depending on the observation window you pick: a short window reacts quickly to recent pace but is more volatile, a longer window is steadier but slower to reflect a real change. On chaotic projects the trend is just an honest line through noisy data.

You get back a self-contained run directory: a frozen snapshot of the Jira fetch, the daily projection as JSON, and a static `viewer.html` chart. Zip the directory and a teammate can open the chart offline.

## Usage

**Prerequisite:** Node >= 22.

Clone the repo and link the binary:

```bash
git clone https://github.com/gt-ak8/work-projections
cd work-projections
npm install && npm link
# or, with Bun:
bun install && bun link
```

`install` builds the package; `link` registers `forecast` on your `$PATH`. To update later, `git pull && npm install` (or `bun install`) in the cloned directory.

### CLI

One-time, save your Jira credentials to `~/.config/forecast/config.json` (mode `0600`):

```bash
forecast setup
```

Or set `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_TOKEN` env vars instead — useful in CI.

Run a projection:

```bash
forecast run \
    --epic A8-8564 \
    --start 2025-01-01 \
    --end 2025-12-31 \
    --observation-end 2025-06-01 \
    --exclude-status Deprecated
```

The run lands at `projections/<timestamp>/` containing:

- `snapshot.json` — the frozen Jira fetch, replayable
- `projection.json` — daily series + regressions + intersection
- `viewer.html` — self-contained chart

Open the chart:

```bash
forecast view projections/2025-06-01_14-23-11/
```

Re-project past data without re-fetching: `forecast run --snapshot projections/.../snapshot.json --start … --end …`

Run `forecast run --help` for the full flag list.

### Programmatic API

Two entry points: `runForecast` for the full pipeline (fetch → filter → write run directory), and `computeProjection` for the pure engine (no IO).

#### `runForecast`

Mirrors the CLI happy path:

```ts
import { runForecast, JiraEpicSource } from "./src/index.ts"

const source = JiraEpicSource("A8-8564", {
  baseUrl: "https://your-instance.atlassian.net",
  email: "you@example.com",
  token: process.env.JIRA_TOKEN!,
})

const result = await runForecast({
  source,
  displayWindow:     { start: new Date("2025-01-01"), end: new Date("2025-12-31") },
  observationWindow: { start: new Date("2025-05-18"), end: new Date("2025-06-01") },
  defaultEffort: 1,
  filters: [{ kind: "status", values: ["Deprecated"] }],
})

console.log(result.runDir)             // projections/2025-06-01_14-23-11/
console.log(result.intersection?.date) // estimated completion date, or null if trends diverge
```

Replace `JiraEpicSource(...)` with `SnapshotSource(path)` to replay a saved snapshot, or `JiraJqlSource` / `JiraKeysSource` for other Jira queries.

#### `computeProjection`

The pure engine — takes work items + windows, returns the daily series, the two regressions, and the intersection. No fetch, no run directory.

```ts
import { computeProjection } from "./src/index.ts"

const items = [
  { id: "A", createdAt: new Date("2025-01-15"), resolvedAt: new Date("2025-02-10"), status: "Done",        type: "Task", labels: [], effort: 3 },
  { id: "B", createdAt: new Date("2025-02-01"), resolvedAt: new Date("2025-04-05"), status: "Done",        type: "Task", labels: [], effort: 5 },
  { id: "C", createdAt: new Date("2025-03-01"), resolvedAt: null,                   status: "In Progress", type: "Task", labels: [], effort: 8 },
]

const result = computeProjection(
  items,
  { start: new Date("2025-01-01"), end: new Date("2025-12-31") }, // display window
  { start: new Date("2025-05-18"), end: new Date("2025-06-01") }, // observation window
  1, // default effort for items without an effort value
)

console.log(result.intersection?.date)
```

#### Other exports

See [`src/index.ts`](./src/index.ts) for the full surface: the other sources (`JiraJqlSource`, `JiraKeysSource`, `SnapshotSource`, `readSnapshot`, `writeSnapshot`), `applyFilters` and the filter types, `renderViewer`, `writeRunArtifacts`, the config helpers (`readConfig`, `writeConfig`, `resolveConfigPath`), and the lower-level Jira primitives (`jiraSearch`, `mapJiraIssueToWorkItem`).

## Further reading

- [`CONTEXT.md`](./CONTEXT.md) — domain language and architecture
- [`docs/adr/`](./docs/adr/) — architectural decisions
- [`AGENTS.md`](./AGENTS.md) — agent conventions
