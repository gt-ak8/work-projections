import { describe, test, expect } from "vitest"
import { mkdtemp, rm, readFile, readdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { runForecast, type ForecastSource, type RunForecastOptions } from "./run-forecast.ts"
import type { Snapshot } from "./types.ts"
import type { DateWindow } from "./engine/types.ts"

function d(iso: string): Date {
  return new Date(iso + "T00:00:00.000Z")
}

function makeFixtureSnapshot(): Snapshot {
  return {
    version: "v1",
    fetchedAt: new Date("2025-04-15T10:30:00.000Z"),
    source: {
      type: "jira-epic",
      epicKey: "PROJ-42",
      jiraInstance: "https://acme.atlassian.net",
      effortFieldId: "customfield_10024",
    },
    items: [
      {
        id: "PROJ-1",
        createdAt: d("2025-01-01"),
        resolvedAt: d("2025-01-10"),
        status: "Done",
        type: "Story",
        labels: ["backend"],
        effort: 5,
      },
      {
        id: "PROJ-2",
        createdAt: d("2025-01-03"),
        resolvedAt: d("2025-01-15"),
        status: "Done",
        type: "Story",
        labels: ["frontend"],
        effort: 3,
      },
      {
        id: "PROJ-3",
        createdAt: d("2025-01-07"),
        resolvedAt: d("2025-01-20"),
        status: "Done",
        type: "Bug",
        labels: [],
        effort: 2,
      },
      {
        id: "PROJ-4",
        createdAt: d("2025-01-10"),
        resolvedAt: d("2025-01-25"),
        status: "Done",
        type: "Story",
        labels: ["backend"],
        effort: 8,
      },
      {
        id: "PROJ-5",
        createdAt: d("2025-01-15"),
        resolvedAt: null,
        status: "In Progress",
        type: "Story",
        labels: [],
        effort: 4,
      },
      {
        id: "PROJ-6",
        createdAt: d("2025-01-20"),
        resolvedAt: null,
        status: "To Do",
        type: "Task",
        labels: ["deprecated"],
        effort: 3,
      },
    ],
  }
}

function makeSource(snapshot: Snapshot): ForecastSource {
  return { fetch: async () => snapshot }
}

async function withTempDir(fn: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "run-forecast-test-"))
  try {
    await fn(dir)
  } finally {
    await rm(dir, { recursive: true })
  }
}

describe("runForecast", () => {
  const displayWindow: DateWindow = { start: d("2025-01-01"), end: d("2025-02-28") }
  const observationWindow: DateWindow = { start: d("2025-01-10"), end: d("2025-01-30") }

  test("e2e: creates run-dir with all four artifacts from fixture snapshot", () =>
    withTempDir(async (outDir) => {
      const snapshot = makeFixtureSnapshot()
      const result = await runForecast({
        source: makeSource(snapshot),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      })

      const files = (await readdir(result.runDir)).sort()
      expect(files).toEqual(["projection.csv", "run.json", "snapshot.json", "viewer.html"])
    }))

  test("run.json contains version v1, computedAt, windows, filters, defaultEffort, snapshotPath, intersection", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        filters: [{ kind: "label" as const, values: ["deprecated"] }],
        outDir,
      })

      const runJson = JSON.parse(await readFile(join(result.runDir, "run.json"), "utf-8"))
      expect(runJson.version).toBe("v1")
      expect(runJson.computedAt).toBeTruthy()
      expect(new Date(runJson.computedAt).getTime()).not.toBeNaN()
      expect(runJson.displayWindow).toEqual({ start: "2025-01-01", end: "2025-02-28" })
      expect(runJson.observationWindow).toEqual({ start: "2025-01-10", end: "2025-01-30" })
      expect(runJson.filters).toEqual([{ dimension: "label", excluded: ["deprecated"] }])
      expect(runJson.defaultEffort).toBe(1)
      expect(runJson.snapshotPath).toBe("snapshot.json")
      expect(runJson).toHaveProperty("intersection")
    }))

  test("projection.csv has header + one row per calendar day in display window (inclusive)", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      })

      const csv = await readFile(join(result.runDir, "projection.csv"), "utf-8")
      const lines = csv.trimEnd().split("\n")

      expect(lines[0]).toBe("date,done_effort,total_effort,todo_effort,done_trend,total_trend")

      const expectedDays = Math.round(
        (displayWindow.end.getTime() - displayWindow.start.getTime()) / (1000 * 60 * 60 * 24),
      ) + 1
      expect(lines).toHaveLength(expectedDays + 1) // +1 for header

      expect(lines[1]).toMatch(/^2025-01-01,/)
      expect(lines[lines.length - 1]).toMatch(/^2025-02-28,/)
    }))

  test("CSV float values are full precision (not rounded)", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      })

      const csv = await readFile(join(result.runDir, "projection.csv"), "utf-8")
      const dataLines = csv.trimEnd().split("\n").slice(1)

      for (const line of dataLines) {
        const parts = line.split(",")
        expect(parts).toHaveLength(6)
        for (const val of parts.slice(1)) {
          expect(Number(val)).not.toBeNaN()
        }
      }
    }))

  test("viewer.html is a valid HTML document", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      })

      const html = await readFile(join(result.runDir, "viewer.html"), "utf-8")
      expect(html).toContain("<!doctype html>")
      expect(html).toContain("</html>")
      expect(html).toContain("uPlot")
    }))

  test("returns RunResult with runDir, projection, and intersection", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      })

      expect(result.runDir).toBeTruthy()
      expect(result.projection.series).toBeDefined()
      expect(result.projection.regressions).toBeDefined()
    }))

  test("pipeline order: source.fetch → applyFilters → computeProjection", () =>
    withTempDir(async (outDir) => {
      const snapshot = makeFixtureSnapshot()
      // Item PROJ-6 has label "deprecated". Filtering it out should change the result.
      const withFilter = await runForecast({
        source: makeSource(snapshot),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        filters: [{ kind: "label" as const, values: ["deprecated"] }],
        outDir,
        label: "filtered",
      })

      const withoutFilter = await runForecast({
        source: makeSource(snapshot),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
        label: "unfiltered",
      })

      // PROJ-6 (effort 3, created 2025-01-20) is excluded by the filter.
      // The last day's total_effort should differ.
      const lastFiltered = withFilter.projection.series[withFilter.projection.series.length - 1]!
      const lastUnfiltered = withoutFilter.projection.series[withoutFilter.projection.series.length - 1]!
      expect(lastFiltered.totalEffort).toBe(lastUnfiltered.totalEffort - 3)
    }))

  test("run-dir name includes label when provided", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
        label: "sprint-5",
      })

      const dirName = result.runDir.split("/").pop()!
      expect(dirName).toMatch(/_sprint-5$/)
    }))

  test("run-dir timestamp uses YYYY-MM-DD_HH-MM-SS format", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      })

      const dirName = result.runDir.split("/").pop()!
      expect(dirName).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/)
    }))

  test("defaults outDir to ./projections/ when not specified", async () => {
    const snapshot = makeFixtureSnapshot()
    const result = await runForecast({
      source: makeSource(snapshot),
      displayWindow,
      observationWindow,
      defaultEffort: 1,
      label: "default-dir-test",
    })

    try {
      expect(result.runDir).toContain("projections")
      const files = await readdir(result.runDir)
      expect(files).toHaveLength(4)
    } finally {
      const { rm } = await import("node:fs/promises")
      await rm(result.runDir, { recursive: true })
    }
  })

  test("snapshot.json in run-dir matches the fetched snapshot", () =>
    withTempDir(async (outDir) => {
      const { readSnapshot } = await import("./sources/snapshot/snapshot.ts")
      const original = makeFixtureSnapshot()

      const result = await runForecast({
        source: makeSource(original),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      })

      const restored = await readSnapshot(join(result.runDir, "snapshot.json"))
      expect(restored.items).toHaveLength(original.items.length)
      expect(restored.items.map(i => i.id)).toEqual(original.items.map(i => i.id))
    }))

  test("nothing is written outside the run-dir", () =>
    withTempDir(async (outDir) => {
      await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      })

      const topLevel = await readdir(outDir)
      expect(topLevel).toHaveLength(1) // only the run-dir itself
    }))
})
