import { type DeclarativeFilter, type Filter, applyFilters } from "./classifier/index.ts";
import { computeProjection } from "./engine/index.ts";
import type { DateWindow, Intersection, ProjectionResult } from "./engine/types.ts";
import { buildRunDirName, writeRunArtifacts } from "./output/index.ts";
import type { Snapshot } from "./types.ts";
import type { AppliedFilter, IntersectionFlags, Projection, SourceDescriptor } from "./viewer/types.ts";
import { renderViewer } from "./viewer/viewer.ts";

export type ForecastSource = {
  fetch(): Promise<Snapshot>;
};

export type RunForecastOptions = {
  source: ForecastSource;
  displayWindow: DateWindow;
  observationWindow: DateWindow;
  defaultEffort: number;
  filters?: Filter[];
  outDir?: string;
  label?: string;
};

export type RunResult = {
  runDir: string;
  projection: ProjectionResult;
  intersection: Intersection | null;
};

function dateToIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isDeclarativeFilter(f: Filter): f is DeclarativeFilter {
  return typeof f === "object" && "kind" in f;
}

function toAppliedFilters(filters: Filter[]): AppliedFilter[] {
  return filters.filter(isDeclarativeFilter).map((f) => ({ dimension: f.kind, excluded: f.values }));
}

function toViewerIntersection(intersection: Intersection | null): Projection["intersection"] {
  if (!intersection) return null;
  return {
    date: dateToIsoDate(intersection.date),
    effort: intersection.effort,
    flags: intersection.flags as IntersectionFlags[],
  };
}

function buildProjection(
  result: ProjectionResult,
  meta: {
    computedAt: string;
    source: SourceDescriptor;
    displayWindow: { start: string; end: string };
    observationWindow: { start: string; end: string };
    filters: AppliedFilter[];
    defaultEffort: number;
  },
): Projection {
  const series = result.series.map((day, i) => {
    const reg = result.regressions.series[i] as (typeof result.regressions.series)[number];
    return {
      date: dateToIsoDate(day.date),
      doneEffort: day.doneEffort,
      totalEffort: day.totalEffort,
      todoEffort: day.todoEffort,
      doneTrend: reg.doneTrend,
      totalTrend: reg.totalTrend,
    };
  });

  return {
    version: "v1",
    computedAt: meta.computedAt,
    source: meta.source,
    displayWindow: meta.displayWindow,
    observationWindow: meta.observationWindow,
    filters: meta.filters,
    defaultEffort: meta.defaultEffort,
    intersection: toViewerIntersection(result.intersection),
    series,
  };
}

export async function runForecast(opts: RunForecastOptions): Promise<RunResult> {
  const computedAt = new Date();
  const outDir = opts.outDir ?? "./projections";
  const filters = opts.filters ?? [];

  const snapshot = await opts.source.fetch();

  const filtered = applyFilters(snapshot.items, filters);

  const result = computeProjection(filtered, opts.displayWindow, opts.observationWindow, opts.defaultEffort);

  const projection = buildProjection(result, {
    computedAt: computedAt.toISOString(),
    source: { ...snapshot.source },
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
  });

  const viewerHtml = renderViewer(projection);

  const runDirName = buildRunDirName(computedAt, opts.label);
  const runDir = await writeRunArtifacts({
    outDir,
    runDirName,
    snapshot,
    projection,
    viewerHtml,
  });

  return {
    runDir,
    projection: result,
    intersection: result.intersection,
  };
}
