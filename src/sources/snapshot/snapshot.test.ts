import { describe, expect, test } from "bun:test"
import { readSnapshot, writeSnapshot } from "./snapshot.ts"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import type { Snapshot } from "../../types.ts"

function makeSnapshot(overrides?: Partial<Snapshot>): Snapshot {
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
        labels: ["backend", "api"],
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
    ...overrides,
  }
}

describe("snapshot round-trip", () => {
  let dir: string

  test("round-trips all fields exactly", async () => {
    dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    const original = makeSnapshot()

    await writeSnapshot(path, original)
    const restored = await readSnapshot(path)

    expect(restored.version).toBe(original.version)
    expect(restored.fetchedAt).toEqual(original.fetchedAt)
    expect(restored.fetchedAt).toBeInstanceOf(Date)
    expect(restored.source).toEqual(original.source)
    expect(restored.items).toHaveLength(2)

    const item0 = restored.items[0]!
    expect(item0.id).toBe("PROJ-100")
    expect(item0.createdAt).toEqual(new Date("2025-03-01T09:00:00.000Z"))
    expect(item0.createdAt).toBeInstanceOf(Date)
    expect(item0.resolvedAt).toEqual(new Date("2025-03-10T17:00:00.000Z"))
    expect(item0.resolvedAt).toBeInstanceOf(Date)
    expect(item0.status).toBe("Done")
    expect(item0.type).toBe("Story")
    expect(item0.labels).toEqual(["backend", "api"])
    expect(item0.effort).toBe(5)

    const item1 = restored.items[1]!
    expect(item1.id).toBe("PROJ-101")
    expect(item1.resolvedAt).toBeNull()
    expect(item1.labels).toEqual([])
    expect(item1.effort).toBeUndefined()

    await rm(dir, { recursive: true })
  })

  test("preserves null resolvedAt", async () => {
    dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    const snap = makeSnapshot({
      items: [
        {
          id: "X-1",
          createdAt: new Date("2025-01-01T00:00:00.000Z"),
          resolvedAt: null,
          status: "Open",
          type: "Bug",
          labels: [],
        },
      ],
    })

    await writeSnapshot(path, snap)
    const restored = await readSnapshot(path)

    expect(restored.items[0]!.resolvedAt).toBeNull()

    await rm(dir, { recursive: true })
  })

  test("preserves empty labels array", async () => {
    dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    const snap = makeSnapshot({
      items: [
        {
          id: "X-2",
          createdAt: new Date("2025-02-01T00:00:00.000Z"),
          resolvedAt: null,
          status: "Open",
          type: "Task",
          labels: [],
          effort: 3,
        },
      ],
    })

    await writeSnapshot(path, snap)
    const restored = await readSnapshot(path)

    expect(restored.items[0]!.labels).toEqual([])

    await rm(dir, { recursive: true })
  })
})

describe("snapshot Date serialization", () => {
  let dir: string

  test("writes Date fields as ISO-8601 UTC strings", async () => {
    dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    await writeSnapshot(path, makeSnapshot())

    const raw = JSON.parse(await Bun.file(path).text())

    expect(raw.fetchedAt).toBe("2025-04-15T10:30:00.000Z")
    expect(raw.items[0].createdAt).toBe("2025-03-01T09:00:00.000Z")
    expect(raw.items[0].resolvedAt).toBe("2025-03-10T17:00:00.000Z")
    expect(raw.items[1].resolvedAt).toBeNull()

    await rm(dir, { recursive: true })
  })

  test("reads ISO-8601 strings back as Date instances", async () => {
    dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    await writeSnapshot(path, makeSnapshot())
    const restored = await readSnapshot(path)

    expect(restored.fetchedAt).toBeInstanceOf(Date)
    expect(restored.items[0]!.createdAt).toBeInstanceOf(Date)
    expect(restored.items[0]!.resolvedAt).toBeInstanceOf(Date)

    await rm(dir, { recursive: true })
  })
})

describe("snapshot JSON formatting", () => {
  test("writes compact-but-readable JSON with 2-space indent", async () => {
    const dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    await writeSnapshot(path, makeSnapshot())

    const text = await Bun.file(path).text()
    const lines = text.split("\n")

    expect(lines[0]).toBe("{")
    expect(lines[1]).toMatch(/^ {2}"version"/)
    expect(text.endsWith("\n")).toBe(true)

    await rm(dir, { recursive: true })
  })
})

describe("snapshot version validation", () => {
  let dir: string

  test("rejects version 'v0' with actionable error", async () => {
    dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    const snap = makeSnapshot()
    await writeSnapshot(path, snap)

    const raw = JSON.parse(await Bun.file(path).text())
    raw.version = "v0"
    await Bun.write(path, JSON.stringify(raw, null, 2) + "\n")

    await expect(readSnapshot(path)).rejects.toThrow(/v0/)
    await expect(readSnapshot(path)).rejects.toThrow(/v1/)

    await rm(dir, { recursive: true })
  })

  test("rejects version 'v2' with actionable error", async () => {
    dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    const snap = makeSnapshot()
    await writeSnapshot(path, snap)

    const raw = JSON.parse(await Bun.file(path).text())
    raw.version = "v2"
    await Bun.write(path, JSON.stringify(raw, null, 2) + "\n")

    await expect(readSnapshot(path)).rejects.toThrow(/v2/)
    await expect(readSnapshot(path)).rejects.toThrow(/v1/)

    await rm(dir, { recursive: true })
  })

  test("rejects version 'garbage' with actionable error", async () => {
    dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    const snap = makeSnapshot()
    await writeSnapshot(path, snap)

    const raw = JSON.parse(await Bun.file(path).text())
    raw.version = "garbage"
    await Bun.write(path, JSON.stringify(raw, null, 2) + "\n")

    await expect(readSnapshot(path)).rejects.toThrow(/garbage/)
    await expect(readSnapshot(path)).rejects.toThrow(/v1/)

    await rm(dir, { recursive: true })
  })

  test("accepts version 'v1'", async () => {
    dir = await mkdtemp(join(tmpdir(), "snapshot-test-"))
    const path = join(dir, "snapshot.json")
    await writeSnapshot(path, makeSnapshot())

    const restored = await readSnapshot(path)
    expect(restored.version).toBe("v1")

    await rm(dir, { recursive: true })
  })
})
