import { computeProjection } from "./engine/index.ts"
import type {
  DateWindow,
  ProjectionResult,
  Intersection,
} from "./engine/types.ts"
import { applyFilters, type Filter, type DeclarativeFilter } from "./classifier/index.ts"
import type { Snapshot } from "./types.ts"
import type {
  RunConfig,
  Projection,
  AppliedFilter,
  SourceDescriptor,
} from "./viewer/types.ts"
import { renderViewer } from "./viewer/viewer.ts"
import {
  writeRunArtifacts,
  buildRunDirName,
  type RunManifest,
} from "./output/index.ts"

export type ForecastSource = {
  fetch(): Promise<Snapshot>
}

export type RunForecastOptions = {
  source: ForecastSource
  displayWindow: DateWindow
  observationWindow: DateWindow
  defaultEffort: number
  filters?: Filter[]
  outDir?: string
  label?: string
}

export type RunResult = {
  runDir: string
  projection: ProjectionResult
  intersection: Intersection | null
}

function dateToIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function buildProjection(result: ProjectionResult): Projection {
  return result.series.map((day, i) => {
    const reg = result.regressions.series[i]!
    return {
      date: dateToIsoDate(day.date),
      done_effort: day.doneEffort,
      total_effort: day.totalEffort,
      todo_effort: day.todoEffort,
      done_trend: reg.doneTrend,
      total_trend: reg.totalTrend,
    }
  })
}

function isDeclarativeFilter(f: Filter): f is DeclarativeFilter {
  return typeof f === "object" && "kind" in f
}

function toAppliedFilters(filters: Filter[]): AppliedFilter[] {
  return filters
    .filter(isDeclarativeFilter)
    .map((f) => ({ dimension: f.kind, excluded: f.values }))
}

function toViewerIntersection(
  intersection: Intersection | null,
): RunConfig["intersection"] {
  if (!intersection) return null
  return {
    date: dateToIsoDate(intersection.date),
    effort: intersection.effort,
    flags: intersection.flags as RunConfig["intersection"] extends null
      ? never
      : NonNullable<RunConfig["intersection"]>["flags"],
  }
}

export async function runForecast(opts: RunForecastOptions): Promise<RunResult> {
  const computedAt = new Date()
  const outDir = opts.outDir ?? "./projections"
  const filters = opts.filters ?? []

  const snapshot = await opts.source.fetch()

  const filtered = applyFilters(snapshot.items, filters)

  const result = computeProjection(
    filtered,
    opts.displayWindow,
    opts.observationWindow,
    opts.defaultEffort,
  )

  const projection = buildProjection(result)
  const viewerIntersection = toViewerIntersection(result.intersection)

  const sourceDescriptor: SourceDescriptor = {
    type: snapshot.source.type,
    epicKey: snapshot.source.epicKey,
    jiraInstance: snapshot.source.jiraInstance,
    effortFieldId: snapshot.source.effortFieldId,
  }

  const runConfig: RunConfig = {
    version: "v1",
    computedAt: computedAt.toISOString(),
    source: sourceDescriptor,
    displayWindow: {
      start: dateToIsoDate(opts.displayWindow.start),
      end: dateToIsoDate(opts.displayWindow.end),
    },
    observationWindow: {
      start: dateToIsoDate(opts.observationWindow.start),
      end: dateToIsoDate(opts.observationWindow.end),
    },
    filters: toAppliedFilters(filters),
    defaultEffort: opts.defaultEffort,
    intersection: viewerIntersection,
  }

  const viewerHtml = renderViewer(runConfig, projection)

  const runManifest: RunManifest = {
    ...runConfig,
    snapshotPath: "snapshot.json",
  }

  const runDirName = buildRunDirName(computedAt, opts.label)
  const runDir = await writeRunArtifacts({
    outDir,
    runDirName,
    snapshot,
    runManifest,
    projection,
    viewerHtml,
  })

  return {
    runDir,
    projection: result,
    intersection: result.intersection,
  }
}
