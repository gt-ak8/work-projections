import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import type { DateWindow } from "./engine/types.ts";
import { type ForecastSource, type RunForecastOptions, runForecast } from "./run-forecast.ts";
import type { Snapshot } from "./types.ts";

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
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
  };
}

function makeSource(snapshot: Snapshot): ForecastSource {
  return { fetch: async () => snapshot };
}

async function withTempDir(fn: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "run-forecast-test-"));
  try {
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true });
  }
}

describe("runForecast", () => {
  const displayWindow: DateWindow = { start: d("2025-01-01"), end: d("2025-02-28") };
  const observationWindow: DateWindow = { start: d("2025-01-10"), end: d("2025-01-30") };

  test("e2e: creates run-dir with exactly three artifacts", () =>
    withTempDir(async (outDir) => {
      const snapshot = makeFixtureSnapshot();
      const result = await runForecast({
        source: makeSource(snapshot),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      });

      const files = (await readdir(result.runDir)).sort();
      expect(files).toEqual(["projection.json", "snapshot.json", "viewer.html"]);
    }));

  test("projection.json contains version v1, computedAt, windows, filters, defaultEffort, intersection, and series", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        filters: [{ kind: "label" as const, values: ["deprecated"] }],
        outDir,
      });

      const proj = JSON.parse(await readFile(join(result.runDir, "projection.json"), "utf-8"));
      expect(proj.version).toBe("v1");
      expect(proj.computedAt).toBeTruthy();
      expect(new Date(proj.computedAt).getTime()).not.toBeNaN();
      expect(proj.displayWindow).toEqual({ start: "2025-01-01", end: "2025-02-28" });
      expect(proj.observationWindow).toEqual({ start: "2025-01-10", end: "2025-01-30" });
      expect(proj.filters).toEqual([{ dimension: "label", excluded: ["deprecated"] }]);
      expect(proj.defaultEffort).toBe(1);
      expect(proj).toHaveProperty("intersection");
      expect(proj).not.toHaveProperty("snapshotPath");
      expect(Array.isArray(proj.series)).toBe(true);
    }));

  test("projection.json series has one row per calendar day in display window (inclusive)", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      });

      const proj = JSON.parse(await readFile(join(result.runDir, "projection.json"), "utf-8"));
      const expectedDays = Math.round((displayWindow.end.getTime() - displayWindow.start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      expect(proj.series).toHaveLength(expectedDays);
      expect(proj.series[0].date).toBe("2025-01-01");
      expect(proj.series[proj.series.length - 1].date).toBe("2025-02-28");
    }));

  test("series values use camelCase keys with full precision", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      });

      const proj = JSON.parse(await readFile(join(result.runDir, "projection.json"), "utf-8"));
      for (const row of proj.series) {
        expect(row).toHaveProperty("date");
        expect(row).toHaveProperty("doneEffort");
        expect(row).toHaveProperty("totalEffort");
        expect(row).toHaveProperty("todoEffort");
        expect(row).toHaveProperty("doneTrend");
        expect(row).toHaveProperty("totalTrend");
        expect(typeof row.doneEffort).toBe("number");
        expect(typeof row.totalTrend).toBe("number");
      }
    }));

  test("viewer.html is a valid HTML document", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      });

      const html = await readFile(join(result.runDir, "viewer.html"), "utf-8");
      expect(html).toContain("<!doctype html>");
      expect(html).toContain("</html>");
      expect(html).toContain("uPlot");
    }));

  test("returns RunResult with runDir, projection, and intersection", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      });

      expect(result.runDir).toBeTruthy();
      expect(result.projection.series).toBeDefined();
      expect(result.projection.regressions).toBeDefined();
    }));

  test("pipeline order: source.fetch → applyFilters → computeProjection", () =>
    withTempDir(async (outDir) => {
      const snapshot = makeFixtureSnapshot();
      const withFilter = await runForecast({
        source: makeSource(snapshot),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        filters: [{ kind: "label" as const, values: ["deprecated"] }],
        outDir,
        label: "filtered",
      });

      const withoutFilter = await runForecast({
        source: makeSource(snapshot),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
        label: "unfiltered",
      });

      const lastFiltered = withFilter.projection.series[withFilter.projection.series.length - 1]!;
      const lastUnfiltered = withoutFilter.projection.series[withoutFilter.projection.series.length - 1]!;
      expect(lastFiltered.totalEffort).toBe(lastUnfiltered.totalEffort - 3);
    }));

  test("run-dir name includes label when provided", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
        label: "sprint-5",
      });

      const dirName = result.runDir.split("/").pop()!;
      expect(dirName).toMatch(/_sprint-5$/);
    }));

  test("run-dir timestamp uses YYYY-MM-DD_HH-MM-SS format", () =>
    withTempDir(async (outDir) => {
      const result = await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      });

      const dirName = result.runDir.split("/").pop()!;
      expect(dirName).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/);
    }));

  test("defaults outDir to ./projections/ when not specified", async () => {
    const snapshot = makeFixtureSnapshot();
    const result = await runForecast({
      source: makeSource(snapshot),
      displayWindow,
      observationWindow,
      defaultEffort: 1,
      label: "default-dir-test",
    });

    try {
      expect(result.runDir).toContain("projections");
      const files = await readdir(result.runDir);
      expect(files).toHaveLength(3);
    } finally {
      const { rm } = await import("node:fs/promises");
      await rm(result.runDir, { recursive: true });
    }
  });

  test("snapshot.json in run-dir matches the fetched snapshot", () =>
    withTempDir(async (outDir) => {
      const { readSnapshot } = await import("./sources/snapshot/snapshot.ts");
      const original = makeFixtureSnapshot();

      const result = await runForecast({
        source: makeSource(original),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      });

      const restored = await readSnapshot(join(result.runDir, "snapshot.json"));
      expect(restored.items).toHaveLength(original.items.length);
      expect(restored.items.map((i) => i.id)).toEqual(original.items.map((i) => i.id));
    }));

  test("nothing is written outside the run-dir", () =>
    withTempDir(async (outDir) => {
      await runForecast({
        source: makeSource(makeFixtureSnapshot()),
        displayWindow,
        observationWindow,
        defaultEffort: 1,
        outDir,
      });

      const topLevel = await readdir(outDir);
      expect(topLevel).toHaveLength(1);
    }));
});
