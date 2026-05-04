import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import type { Snapshot } from "../../types.ts";
import { readSnapshot, writeSnapshot } from "./snapshot.ts";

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
  };
}

async function withTempFile(fn: (path: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "snapshot-test-"));
  try {
    await fn(join(dir, "snapshot.json"));
  } finally {
    await rm(dir, { recursive: true });
  }
}

describe("snapshot round-trip", () => {
  test("round-trips all fields exactly", () =>
    withTempFile(async (path) => {
      const original = makeSnapshot();
      await writeSnapshot(path, original);
      const restored = await readSnapshot(path);

      expect(restored.version).toBe(original.version);
      expect(restored.fetchedAt).toEqual(original.fetchedAt);
      expect(restored.fetchedAt).toBeInstanceOf(Date);
      expect(restored.source).toEqual(original.source);
      expect(restored.items).toHaveLength(2);

      const item0 = restored.items[0]!;
      expect(item0.id).toBe("PROJ-100");
      expect(item0.createdAt).toEqual(new Date("2025-03-01T09:00:00.000Z"));
      expect(item0.createdAt).toBeInstanceOf(Date);
      expect(item0.resolvedAt).toEqual(new Date("2025-03-10T17:00:00.000Z"));
      expect(item0.resolvedAt).toBeInstanceOf(Date);
      expect(item0.status).toBe("Done");
      expect(item0.type).toBe("Story");
      expect(item0.labels).toEqual(["backend", "api"]);
      expect(item0.effort).toBe(5);

      const item1 = restored.items[1]!;
      expect(item1.id).toBe("PROJ-101");
      expect(item1.resolvedAt).toBeNull();
      expect(item1.labels).toEqual([]);
      expect(item1.effort).toBeUndefined();
    }));

  test("preserves null resolvedAt", () =>
    withTempFile(async (path) => {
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
      });

      await writeSnapshot(path, snap);
      const restored = await readSnapshot(path);

      expect(restored.items[0]?.resolvedAt).toBeNull();
    }));

  test("preserves empty labels array", () =>
    withTempFile(async (path) => {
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
      });

      await writeSnapshot(path, snap);
      const restored = await readSnapshot(path);

      expect(restored.items[0]?.labels).toEqual([]);
    }));
});

describe("snapshot Date serialization", () => {
  test("writes Date fields as ISO-8601 UTC strings", () =>
    withTempFile(async (path) => {
      await writeSnapshot(path, makeSnapshot());

      const raw = JSON.parse(await readFile(path, "utf-8"));

      expect(raw.fetchedAt).toBe("2025-04-15T10:30:00.000Z");
      expect(raw.items[0].createdAt).toBe("2025-03-01T09:00:00.000Z");
      expect(raw.items[0].resolvedAt).toBe("2025-03-10T17:00:00.000Z");
      expect(raw.items[1].resolvedAt).toBeNull();
    }));

  test("reads ISO-8601 strings back as Date instances", () =>
    withTempFile(async (path) => {
      await writeSnapshot(path, makeSnapshot());
      const restored = await readSnapshot(path);

      expect(restored.fetchedAt).toBeInstanceOf(Date);
      expect(restored.items[0]?.createdAt).toBeInstanceOf(Date);
      expect(restored.items[0]?.resolvedAt).toBeInstanceOf(Date);
    }));
});

describe("snapshot JSON formatting", () => {
  test("writes compact-but-readable JSON with 2-space indent", () =>
    withTempFile(async (path) => {
      await writeSnapshot(path, makeSnapshot());

      const text = await readFile(path, "utf-8");
      const lines = text.split("\n");

      expect(lines[0]).toBe("{");
      expect(lines[1]).toMatch(/^ {2}"version"/);
      expect(text.endsWith("\n")).toBe(true);
    }));
});

describe("snapshot version validation", () => {
  test.each(["v0", "v2", "garbage"])("rejects version '%s' with actionable error", (version) =>
    withTempFile(async (path) => {
      await writeSnapshot(path, makeSnapshot());

      const raw = JSON.parse(await readFile(path, "utf-8"));
      raw.version = version;
      await writeFile(path, `${JSON.stringify(raw, null, 2)}\n`);

      await expect(readSnapshot(path)).rejects.toThrow(new RegExp(version));
      await expect(readSnapshot(path)).rejects.toThrow(/v1/);
    }),
  );

  test("accepts version 'v1'", () =>
    withTempFile(async (path) => {
      await writeSnapshot(path, makeSnapshot());

      const restored = await readSnapshot(path);
      expect(restored.version).toBe("v1");
    }));
});
