import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import type { Snapshot } from "../types.ts";
import type { Projection } from "../viewer/types.ts";
import { buildRunDirName, writeRunArtifacts } from "./output.ts";

function makeSnapshot(): Snapshot {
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
        id: "PROJ-100",
        createdAt: new Date("2025-03-01T09:00:00.000Z"),
        resolvedAt: new Date("2025-03-10T17:00:00.000Z"),
        status: "Done",
        type: "Story",
        labels: ["backend"],
        effort: 5,
      },
      {
        id: "PROJ-101",
        createdAt: new Date("2025-03-05T12:00:00.000Z"),
        resolvedAt: null,
        status: "In Progress",
        type: "Task",
        labels: [],
      },
    ],
  };
}

function makeProjection(): Projection {
  return {
    version: "v1",
    computedAt: "2025-04-20T14:30:00.000Z",
    source: {
      type: "jira-epic",
      epicKey: "PROJ-42",
      jiraInstance: "https://acme.atlassian.net",
      effortFieldId: "customfield_10024",
    },
    displayWindow: { start: "2025-03-01", end: "2025-04-30" },
    observationWindow: { start: "2025-04-01", end: "2025-04-15" },
    filters: [{ dimension: "label", excluded: ["deprecated"] }],
    defaultEffort: 1,
    intersection: {
      date: "2025-05-10",
      effort: 72,
      flags: [],
    },
    series: [
      { date: "2025-03-01", doneEffort: 0, totalEffort: 5, todoEffort: 5, doneTrend: 0.5, totalTrend: 5.1 },
      { date: "2025-03-02", doneEffort: 0, totalEffort: 5, todoEffort: 5, doneTrend: 1.0, totalTrend: 5.2 },
      { date: "2025-03-03", doneEffort: 2, totalEffort: 8, todoEffort: 6, doneTrend: 1.5, totalTrend: 5.3 },
    ],
  };
}

async function withTempDir(fn: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "output-test-"));
  try {
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true });
  }
}

describe("buildRunDirName", () => {
  test("formats local time as YYYY-MM-DD_HH-MM-SS", () => {
    const date = new Date("2025-04-20T14:30:45.000Z");
    const name = buildRunDirName(date);
    expect(name).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/);
  });

  test("appends label when provided", () => {
    const date = new Date("2025-04-20T14:30:45.000Z");
    const name = buildRunDirName(date, "sprint-12");
    expect(name).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_sprint-12$/);
  });

  test("omits label suffix when label is undefined", () => {
    const date = new Date("2025-04-20T14:30:45.000Z");
    const name = buildRunDirName(date);
    expect(name).not.toContain("_undefined");
    expect(name).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/);
  });
});

describe("writeRunArtifacts", () => {
  test("creates run-dir and writes exactly three artifacts", () =>
    withTempDir(async (outDir) => {
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "2025-04-20_14-30-45",
        snapshot: makeSnapshot(),
        projection: makeProjection(),
        viewerHtml: "<html>test</html>",
      });

      const files = (await readdir(runDir)).sort();
      expect(files).toEqual(["projection.json", "snapshot.json", "viewer.html"]);
    }));

  test("projection.json contains valid JSON with all required fields", () =>
    withTempDir(async (outDir) => {
      const projection = makeProjection();
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "test-run",
        snapshot: makeSnapshot(),
        projection,
        viewerHtml: "<html></html>",
      });

      const raw = JSON.parse(await readFile(join(runDir, "projection.json"), "utf-8"));
      expect(raw.version).toBe("v1");
      expect(raw.computedAt).toBe(projection.computedAt);
      expect(raw.displayWindow).toEqual(projection.displayWindow);
      expect(raw.observationWindow).toEqual(projection.observationWindow);
      expect(raw.filters).toEqual(projection.filters);
      expect(raw.defaultEffort).toBe(1);
      expect(raw.intersection).toEqual(projection.intersection);
      expect(raw.series).toHaveLength(3);
      expect(raw).not.toHaveProperty("snapshotPath");
    }));

  test("projection.json series rows use camelCase keys", () =>
    withTempDir(async (outDir) => {
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "test-camel",
        snapshot: makeSnapshot(),
        projection: makeProjection(),
        viewerHtml: "<html></html>",
      });

      const raw = JSON.parse(await readFile(join(runDir, "projection.json"), "utf-8"));
      const row = raw.series[0];
      expect(row).toHaveProperty("doneEffort");
      expect(row).toHaveProperty("totalEffort");
      expect(row).toHaveProperty("todoEffort");
      expect(row).toHaveProperty("doneTrend");
      expect(row).toHaveProperty("totalTrend");
      expect(row).not.toHaveProperty("done_effort");
      expect(row).not.toHaveProperty("total_effort");
    }));

  test("snapshot.json round-trips through readSnapshot", () =>
    withTempDir(async (outDir) => {
      const { readSnapshot } = await import("../sources/snapshot/snapshot.ts");
      const original = makeSnapshot();

      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "test-snap",
        snapshot: original,
        projection: makeProjection(),
        viewerHtml: "<html></html>",
      });

      const restored = await readSnapshot(join(runDir, "snapshot.json"));
      expect(restored.version).toBe(original.version);
      expect(restored.items).toHaveLength(original.items.length);
      expect(restored.items[0]?.id).toBe("PROJ-100");
    }));

  test("viewer.html is written as-is", () =>
    withTempDir(async (outDir) => {
      const html = "<!doctype html><html><body>viewer</body></html>";
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "test-viewer",
        snapshot: makeSnapshot(),
        projection: makeProjection(),
        viewerHtml: html,
      });

      const written = await readFile(join(runDir, "viewer.html"), "utf-8");
      expect(written).toBe(html);
    }));

  test("returns the full run-dir path", () =>
    withTempDir(async (outDir) => {
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "2025-04-20_14-30-45_my-label",
        snapshot: makeSnapshot(),
        projection: makeProjection(),
        viewerHtml: "<html></html>",
      });

      expect(runDir).toBe(join(outDir, "2025-04-20_14-30-45_my-label"));
    }));
});
