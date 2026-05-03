import { describe, test, expect, beforeEach, afterEach } from "vitest"
import { mkdtemp, rm, writeFile, readFile, readdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { execFile } from "node:child_process"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

function d(iso: string): Date {
  return new Date(iso + "T00:00:00.000Z")
}

function makeFixtureSnapshotJson(): string {
  return JSON.stringify({
    version: "v1",
    fetchedAt: "2025-04-15T10:30:00.000Z",
    source: {
      type: "jira-epic",
      epicKey: "PROJ-42",
      jiraInstance: "https://acme.atlassian.net",
      effortFieldId: "customfield_10024",
    },
    items: [
      {
        id: "PROJ-1",
        createdAt: "2025-01-01T00:00:00.000Z",
        resolvedAt: "2025-01-10T00:00:00.000Z",
        status: "Done",
        type: "Story",
        labels: ["backend"],
        effort: 5,
      },
      {
        id: "PROJ-2",
        createdAt: "2025-01-03T00:00:00.000Z",
        resolvedAt: "2025-01-15T00:00:00.000Z",
        status: "Done",
        type: "Story",
        labels: ["frontend"],
        effort: 3,
      },
      {
        id: "PROJ-3",
        createdAt: "2025-01-07T00:00:00.000Z",
        resolvedAt: "2025-01-20T00:00:00.000Z",
        status: "Done",
        type: "Bug",
        labels: [],
        effort: 2,
      },
      {
        id: "PROJ-4",
        createdAt: "2025-01-10T00:00:00.000Z",
        resolvedAt: "2025-01-25T00:00:00.000Z",
        status: "Done",
        type: "Story",
        labels: ["backend"],
        effort: 8,
      },
      {
        id: "PROJ-5",
        createdAt: "2025-01-15T00:00:00.000Z",
        resolvedAt: null,
        status: "In Progress",
        type: "Story",
        labels: [],
        effort: 4,
      },
      {
        id: "PROJ-6",
        createdAt: "2025-01-20T00:00:00.000Z",
        resolvedAt: null,
        status: "To Do",
        type: "Task",
        labels: ["deprecated"],
        effort: 3,
      },
    ],
  }, null, 2)
}

describe("parseRunOptions", () => {
  test("parses required flags: --snapshot, --start, --end", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
    })
    expect(opts.snapshotPath).toBe("/path/to/snapshot.json")
    expect(opts.displayWindow.start).toEqual(d("2025-01-01"))
    expect(opts.displayWindow.end).toEqual(d("2025-02-28"))
  })

  test("applies default observation window: last 14 days ending today", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    const now = new Date()
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
    })
    const expectedEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const expectedStart = new Date(expectedEnd)
    expectedStart.setDate(expectedStart.getDate() - 14)

    expect(opts.observationWindow.end.toISOString().slice(0, 10))
      .toBe(expectedEnd.toISOString().slice(0, 10))
    expect(opts.observationWindow.start.toISOString().slice(0, 10))
      .toBe(expectedStart.toISOString().slice(0, 10))
  })

  test("respects explicit --observation-start and --observation-end", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      observationStart: "2025-01-10",
      observationEnd: "2025-01-30",
    })
    expect(opts.observationWindow.start).toEqual(d("2025-01-10"))
    expect(opts.observationWindow.end).toEqual(d("2025-01-30"))
  })

  test("defaults defaultEffort to 1", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
    })
    expect(opts.defaultEffort).toBe(1)
  })

  test("respects explicit --default-effort", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      defaultEffort: "3",
    })
    expect(opts.defaultEffort).toBe(3)
  })

  test("builds exclude filters from repeatable flags", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      excludeLabel: ["deprecated", "wontfix"],
      excludeType: ["Bug"],
      excludeStatus: ["Done"],
    })
    expect(opts.filters).toEqual([
      { kind: "label", values: ["deprecated", "wontfix"] },
      { kind: "type", values: ["Bug"] },
      { kind: "status", values: ["Done"] },
    ])
  })

  test("omits filter dimensions that have no values", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      excludeLabel: ["deprecated"],
    })
    expect(opts.filters).toEqual([{ kind: "label", values: ["deprecated"] }])
  })

  test("passes through label and out options", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      label: "sprint-5",
      out: "/tmp/my-projections",
    })
    expect(opts.label).toBe("sprint-5")
    expect(opts.outDir).toBe("/tmp/my-projections")
  })

  test("throws on invalid start date", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    expect(() =>
      parseRunOptions({
        snapshot: "/path/to/snapshot.json",
        start: "not-a-date",
        end: "2025-02-28",
      }),
    ).toThrow(/invalid.*start/i)
  })

  test("throws on invalid end date", async () => {
    const { parseRunOptions } = await import("./cli/parse-options.ts")
    expect(() =>
      parseRunOptions({
        snapshot: "/path/to/snapshot.json",
        start: "2025-01-01",
        end: "not-a-date",
      }),
    ).toThrow(/invalid.*end/i)
  })
})

describe("CLI e2e", () => {
  let tmpDir: string
  let snapshotPath: string

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-e2e-"))
    snapshotPath = join(tmpDir, "fixture-snapshot.json")
    await writeFile(snapshotPath, makeFixtureSnapshotJson())
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true })
  })

  const cliPath = join(import.meta.dirname!, "..", "src", "cli.ts")
  const run = (args: string[]) =>
    execFileAsync("npx", ["tsx", cliPath, ...args], {
      timeout: 30_000,
    })

  test("forecast --help prints usage", async () => {
    const { stdout } = await run(["--help"])
    expect(stdout).toContain("forecast")
    expect(stdout).toContain("run")
  })

  test("forecast run --help prints run subcommand help", async () => {
    const { stdout } = await run(["run", "--help"])
    expect(stdout).toContain("--snapshot")
    expect(stdout).toContain("--start")
    expect(stdout).toContain("--end")
    expect(stdout).toContain("--exclude-label")
    expect(stdout).toContain("--exclude-type")
    expect(stdout).toContain("--exclude-status")
    expect(stdout).toContain("--default-effort")
  })

  test("forecast run --snapshot produces run-dir with all four artifacts", async () => {
    const outDir = join(tmpDir, "projections")
    const { stdout } = await run([
      "run",
      "--snapshot", snapshotPath,
      "--start", "2025-01-01",
      "--end", "2025-02-28",
      "--observation-start", "2025-01-10",
      "--observation-end", "2025-01-30",
      "--out", outDir,
    ])

    const runDir = stdout.trim()
    expect(runDir).toBeTruthy()

    const files = (await readdir(runDir)).sort()
    expect(files).toEqual(["projection.csv", "run.json", "snapshot.json", "viewer.html"])
  })

  test("forecast run exits 0 on success", async () => {
    const outDir = join(tmpDir, "projections")
    const { stdout } = await run([
      "run",
      "--snapshot", snapshotPath,
      "--start", "2025-01-01",
      "--end", "2025-02-28",
      "--observation-start", "2025-01-10",
      "--observation-end", "2025-01-30",
      "--out", outDir,
    ])
    expect(stdout.trim()).toBeTruthy()
  })

  test("forecast run with --label includes label in run-dir name", async () => {
    const outDir = join(tmpDir, "projections")
    const { stdout } = await run([
      "run",
      "--snapshot", snapshotPath,
      "--start", "2025-01-01",
      "--end", "2025-02-28",
      "--observation-start", "2025-01-10",
      "--observation-end", "2025-01-30",
      "--out", outDir,
      "--label", "sprint-5",
    ])
    const dirName = stdout.trim().split("/").pop()!
    expect(dirName).toMatch(/_sprint-5$/)
  })

  test("forecast run with --exclude-label filters items", async () => {
    const outDir = join(tmpDir, "projections")
    const { stdout } = await run([
      "run",
      "--snapshot", snapshotPath,
      "--start", "2025-01-01",
      "--end", "2025-02-28",
      "--observation-start", "2025-01-10",
      "--observation-end", "2025-01-30",
      "--out", outDir,
      "--exclude-label", "deprecated",
    ])

    const runDir = stdout.trim()
    const runJson = JSON.parse(await readFile(join(runDir, "run.json"), "utf-8"))
    expect(runJson.filters).toEqual([{ dimension: "label", excluded: ["deprecated"] }])
  })

  test("forecast run with missing snapshot prints error to stderr and exits non-zero", async () => {
    try {
      await run([
        "run",
        "--snapshot", "/nonexistent/snapshot.json",
        "--start", "2025-01-01",
        "--end", "2025-02-28",
      ])
      expect.unreachable("should have thrown")
    } catch (error: any) {
      expect(error.code).not.toBe(0)
      expect(error.stderr).toBeTruthy()
    }
  })

  test("forecast run without required --start flag fails", async () => {
    try {
      await run([
        "run",
        "--snapshot", snapshotPath,
        "--end", "2025-02-28",
      ])
      expect.unreachable("should have thrown")
    } catch (error: any) {
      expect(error.code).not.toBe(0)
    }
  })

  test("forecast run produces valid run.json with correct metadata", async () => {
    const outDir = join(tmpDir, "projections")
    const { stdout } = await run([
      "run",
      "--snapshot", snapshotPath,
      "--start", "2025-01-01",
      "--end", "2025-02-28",
      "--observation-start", "2025-01-10",
      "--observation-end", "2025-01-30",
      "--default-effort", "2",
      "--out", outDir,
    ])

    const runDir = stdout.trim()
    const runJson = JSON.parse(await readFile(join(runDir, "run.json"), "utf-8"))
    expect(runJson.version).toBe("v1")
    expect(runJson.displayWindow).toEqual({ start: "2025-01-01", end: "2025-02-28" })
    expect(runJson.observationWindow).toEqual({ start: "2025-01-10", end: "2025-01-30" })
    expect(runJson.defaultEffort).toBe(2)
    expect(runJson.snapshotPath).toBe("snapshot.json")
  })
})
