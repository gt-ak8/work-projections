import type { WorkItem } from "../../work-item.ts"

const DEFAULT_EFFORT_FIELD_ID = "customfield_10024"

export function mapJiraIssueToWorkItem(
  raw: { key: string; fields: Record<string, unknown> },
  effortFieldId: string = DEFAULT_EFFORT_FIELD_ID,
): WorkItem {
  const fields = raw.fields
  const status = fields.status as { name: string }
  const issuetype = fields.issuetype as { name: string }
  const resolutiondate = fields.resolutiondate as string | null | undefined
  const labels = fields.labels as string[] | undefined
  const effort = fields[effortFieldId] as number | undefined

  return {
    id: raw.key,
    createdAt: new Date(fields.created as string),
    resolvedAt: resolutiondate != null ? new Date(resolutiondate) : null,
    status: status.name,
    type: issuetype.name,
    labels: labels ?? [],
    effort: effort,
  }
}
