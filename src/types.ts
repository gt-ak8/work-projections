export type WorkItem = {
  id: string
  createdAt: Date
  resolvedAt: Date | null
  status: string
  type: string
  labels: string[]
  effort?: number
}

export type SnapshotSource = {
  type: string
  epicKey: string
  jiraInstance: string
  effortFieldId: string
}

export type Snapshot = {
  version: string
  fetchedAt: Date
  source: SnapshotSource
  items: WorkItem[]
}
