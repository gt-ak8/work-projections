import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"
import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

describe("openViewer", () => {
  let tmpDir: string

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "view-test-"))
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true })
  })

  test("throws if viewer.html does not exist in run-dir", async () => {
    const { openViewer } = await import("./view.ts")
    await expect(openViewer(tmpDir)).rejects.toThrow(/viewer\.html/)
  })

  test("throws if run-dir does not exist", async () => {
    const { openViewer } = await import("./view.ts")
    await expect(openViewer("/nonexistent/path")).rejects.toThrow()
  })

  test("resolves the correct viewer.html path", async () => {
    await writeFile(join(tmpDir, "viewer.html"), "<html></html>")

    const { resolveViewerPath } = await import("./view.ts")
    const viewerPath = await resolveViewerPath(tmpDir)
    expect(viewerPath).toBe(join(tmpDir, "viewer.html"))
  })
})
