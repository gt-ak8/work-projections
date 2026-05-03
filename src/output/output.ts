import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { writeSnapshot } from "../sources/snapshot/snapshot.ts"
import type { Snapshot } from "../types.ts"
import type { RunConfig, Projection, ProjectionRow } from "../viewer/types.ts"

export type RunManifest = RunConfig & {
  snapshotPath: string
}

function pad(n: number): string {
  return String(n).padStart(2, "0")
}

export function buildRunDirName(date: Date, label?: string): string {
  const ts = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
  return label ? `${ts}_${label}` : ts
}

function toCsvRow(row: ProjectionRow): string {
  return `${row.date},${row.done_effort},${row.total_effort},${row.todo_effort},${row.done_trend},${row.total_trend}`
}

export function toCsv(projection: Projection): string {
  const header = "date,done_effort,total_effort,todo_effort,done_trend,total_trend"
  const rows = projection.map(toCsvRow)
  return [header, ...rows].join("\n") + "\n"
}

export async function writeRunArtifacts(opts: {
  outDir: string
  runDirName: string
  snapshot: Snapshot
  runManifest: RunManifest
  projection: Projection
  viewerHtml: string
}): Promise<string> {
  const runDir = join(opts.outDir, opts.runDirName)
  await mkdir(runDir, { recursive: true })

  await Promise.all([
    writeSnapshot(join(runDir, "snapshot.json"), opts.snapshot),
    writeFile(join(runDir, "run.json"), JSON.stringify(opts.runManifest, null, 2) + "\n"),
    writeFile(join(runDir, "projection.csv"), toCsv(opts.projection)),
    writeFile(join(runDir, "viewer.html"), opts.viewerHtml),
  ])

  return runDir
}
