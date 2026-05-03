import { readFile, writeFile } from "node:fs/promises"
import type { ForecastSource } from "../../run-forecast.ts"
import type { Snapshot, WorkItem } from "../../types.ts"

const SUPPORTED_VERSIONS = ["v1"] as const

type SerializedWorkItem = Omit<WorkItem, "createdAt" | "resolvedAt"> & {
  createdAt: string
  resolvedAt: string | null
}

type SerializedSnapshot = Omit<Snapshot, "fetchedAt" | "items"> & {
  fetchedAt: string
  items: SerializedWorkItem[]
}

export async function writeSnapshot(
  path: string,
  snapshot: Snapshot,
): Promise<void> {
  const serialized: SerializedSnapshot = {
    version: snapshot.version,
    fetchedAt: snapshot.fetchedAt.toISOString(),
    source: snapshot.source,
    items: snapshot.items.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
      resolvedAt: item.resolvedAt?.toISOString() ?? null,
    })),
  }

  await writeFile(path, JSON.stringify(serialized, null, 2) + "\n")
}

export function SnapshotSource(path: string): ForecastSource {
  return { fetch: () => readSnapshot(path) }
}

export async function readSnapshot(path: string): Promise<Snapshot> {
  const text = await readFile(path, "utf-8")
  const raw = JSON.parse(text) as SerializedSnapshot

  if (!(SUPPORTED_VERSIONS as readonly string[]).includes(raw.version)) {
    throw new Error(
      `Unsupported snapshot version "${raw.version}". Supported versions: ${SUPPORTED_VERSIONS.join(", ")}`,
    )
  }

  return {
    version: raw.version,
    fetchedAt: new Date(raw.fetchedAt),
    source: raw.source,
    items: raw.items.map((item) => ({
      ...item,
      createdAt: new Date(item.createdAt),
      resolvedAt: item.resolvedAt !== null ? new Date(item.resolvedAt) : null,
    })),
  }
}
