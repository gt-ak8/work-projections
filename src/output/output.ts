import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { writeSnapshot } from "../sources/snapshot/snapshot.ts";
import type { Snapshot } from "../types.ts";
import type { Projection } from "../viewer/types.ts";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function buildRunDirName(date: Date, label?: string): string {
  const ts = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  return label ? `${ts}_${label}` : ts;
}

export async function writeRunArtifacts(opts: {
  outDir: string;
  runDirName: string;
  snapshot: Snapshot;
  projection: Projection;
  viewerHtml: string;
}): Promise<string> {
  const runDir = join(opts.outDir, opts.runDirName);
  await mkdir(runDir, { recursive: true });

  await Promise.all([
    writeSnapshot(join(runDir, "snapshot.json"), opts.snapshot),
    writeFile(join(runDir, "projection.json"), `${JSON.stringify(opts.projection, null, 2)}\n`),
    writeFile(join(runDir, "viewer.html"), opts.viewerHtml),
  ]);

  return runDir;
}
