import { access } from "node:fs/promises"
import { join } from "node:path"
import { execFile } from "node:child_process"
import { platform } from "node:os"

export async function resolveViewerPath(runDir: string): Promise<string> {
  const viewerPath = join(runDir, "viewer.html")
  await access(viewerPath)
  return viewerPath
}

function openerCommand(): string {
  const os = platform()
  if (os === "darwin") return "open"
  if (os === "win32") return "start"
  return "xdg-open"
}

export async function openViewer(runDir: string): Promise<void> {
  const viewerPath = await resolveViewerPath(runDir).catch(() => {
    throw new Error(
      `No viewer.html found in ${runDir}. Is this a valid run directory?`,
    )
  })

  return new Promise((resolve, reject) => {
    execFile(openerCommand(), [viewerPath], (error) => {
      if (error) {
        reject(
          new Error(
            `Failed to open viewer: ${error.message}. Try opening ${viewerPath} manually in a browser.`,
          ),
        )
        return
      }
      resolve()
    })
  })
}
