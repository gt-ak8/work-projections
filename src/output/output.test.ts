import { describe, test, expect } from "vitest"
import { mkdtemp, rm, readFile, readdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { writeRunArtifacts, buildRunDirName, toCsv, type RunManifest } from "./output.ts"
import type { Snapshot } from "../types.ts"
import type { Projection } from "../viewer/types.ts"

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
  }
}

function makeRunManifest(): RunManifest {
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
    snapshotPath: "snapshot.json",
    intersection: {
      date: "2025-05-10",
      effort: 72,
      flags: [],
    },
  }
}

function makeProjection(): Projection {
  return [
    { date: "2025-03-01", done_effort: 0, total_effort: 5, todo_effort: 5, done_trend: 0.5, total_trend: 5.1 },
    { date: "2025-03-02", done_effort: 0, total_effort: 5, todo_effort: 5, done_trend: 1.0, total_trend: 5.2 },
    { date: "2025-03-03", done_effort: 2, total_effort: 8, todo_effort: 6, done_trend: 1.5, total_trend: 5.3 },
  ]
}

async function withTempDir(fn: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "output-test-"))
  try {
    await fn(dir)
  } finally {
    await rm(dir, { recursive: true })
  }
}

describe("buildRunDirName", () => {
  test("formats local time as YYYY-MM-DD_HH-MM-SS", () => {
    const date = new Date("2025-04-20T14:30:45.000Z")
    const name = buildRunDirName(date)
    expect(name).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/)
  })

  test("appends label when provided", () => {
    const date = new Date("2025-04-20T14:30:45.000Z")
    const name = buildRunDirName(date, "sprint-12")
    expect(name).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_sprint-12$/)
  })

  test("omits label suffix when label is undefined", () => {
    const date = new Date("2025-04-20T14:30:45.000Z")
    const name = buildRunDirName(date)
    expect(name).not.toContain("_undefined")
    expect(name).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/)
  })
})

describe("toCsv", () => {
  test("writes header line followed by data rows", () => {
    const projection = makeProjection()
    const csv = toCsv(projection)
    const lines = csv.trimEnd().split("\n")

    expect(lines[0]).toBe("date,done_effort,total_effort,todo_effort,done_trend,total_trend")
    expect(lines).toHaveLength(4) // header + 3 rows
  })

  test("writes ISO date and full-precision floats", () => {
    const projection: Projection = [
      { date: "2025-03-01", done_effort: 1.123456789012345, total_effort: 2.987654321, todo_effort: 1.864197531987655, done_trend: 0.111111111111111, total_trend: 3.333333333333333 },
    ]
    const csv = toCsv(projection)
    const dataLine = csv.trimEnd().split("\n")[1]!

    expect(dataLine).toContain("1.123456789012345")
    expect(dataLine).toContain("2.987654321")
    expect(dataLine).toContain("0.111111111111111")
    expect(dataLine).toContain("3.333333333333333")
  })

  test("ends with a newline", () => {
    const csv = toCsv(makeProjection())
    expect(csv.endsWith("\n")).toBe(true)
  })
})

describe("writeRunArtifacts", () => {
  test("creates run-dir and writes exactly four artifacts", () =>
    withTempDir(async (outDir) => {
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "2025-04-20_14-30-45",
        snapshot: makeSnapshot(),
        runManifest: makeRunManifest(),
        projection: makeProjection(),
        viewerHtml: "<html>test</html>",
      })

      const files = (await readdir(runDir)).sort()
      expect(files).toEqual(["projection.csv", "run.json", "snapshot.json", "viewer.html"])
    }))

  test("run.json contains valid JSON with required fields", () =>
    withTempDir(async (outDir) => {
      const manifest = makeRunManifest()
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "test-run",
        snapshot: makeSnapshot(),
        runManifest: manifest,
        projection: makeProjection(),
        viewerHtml: "<html></html>",
      })

      const raw = JSON.parse(await readFile(join(runDir, "run.json"), "utf-8"))
      expect(raw.version).toBe("v1")
      expect(raw.computedAt).toBe(manifest.computedAt)
      expect(raw.displayWindow).toEqual(manifest.displayWindow)
      expect(raw.observationWindow).toEqual(manifest.observationWindow)
      expect(raw.filters).toEqual(manifest.filters)
      expect(raw.defaultEffort).toBe(1)
      expect(raw.snapshotPath).toBe("snapshot.json")
      expect(raw.intersection).toEqual(manifest.intersection)
    }))

  test("snapshot.json round-trips through readSnapshot", () =>
    withTempDir(async (outDir) => {
      const { readSnapshot } = await import("../sources/snapshot/snapshot.ts")
      const original = makeSnapshot()

      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "test-snap",
        snapshot: original,
        runManifest: makeRunManifest(),
        projection: makeProjection(),
        viewerHtml: "<html></html>",
      })

      const restored = await readSnapshot(join(runDir, "snapshot.json"))
      expect(restored.version).toBe(original.version)
      expect(restored.items).toHaveLength(original.items.length)
      expect(restored.items[0]!.id).toBe("PROJ-100")
    }))

  test("projection.csv has header + one row per projection entry", () =>
    withTempDir(async (outDir) => {
      const projection = makeProjection()
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "test-csv",
        snapshot: makeSnapshot(),
        runManifest: makeRunManifest(),
        projection,
        viewerHtml: "<html></html>",
      })

      const csv = await readFile(join(runDir, "projection.csv"), "utf-8")
      const lines = csv.trimEnd().split("\n")
      expect(lines[0]).toBe("date,done_effort,total_effort,todo_effort,done_trend,total_trend")
      expect(lines).toHaveLength(projection.length + 1)
    }))

  test("viewer.html is written as-is", () =>
    withTempDir(async (outDir) => {
      const html = "<!doctype html><html><body>viewer</body></html>"
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "test-viewer",
        snapshot: makeSnapshot(),
        runManifest: makeRunManifest(),
        projection: makeProjection(),
        viewerHtml: html,
      })

      const written = await readFile(join(runDir, "viewer.html"), "utf-8")
      expect(written).toBe(html)
    }))

  test("returns the full run-dir path", () =>
    withTempDir(async (outDir) => {
      const runDir = await writeRunArtifacts({
        outDir,
        runDirName: "2025-04-20_14-30-45_my-label",
        snapshot: makeSnapshot(),
        runManifest: makeRunManifest(),
        projection: makeProjection(),
        viewerHtml: "<html></html>",
      })

      expect(runDir).toBe(join(outDir, "2025-04-20_14-30-45_my-label"))
    }))
})
