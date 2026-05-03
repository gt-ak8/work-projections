import type { WorkItem } from "../../work-item.ts"
import type { JiraIssue } from "./http.ts"

export const DEFAULT_EFFORT_FIELD_ID = "customfield_10024"

export const MAPPER_FIELDS = [
  "created",
  "resolutiondate",
  "status",
  "issuetype",
  "labels",
] as const

export function mapJiraIssueToWorkItem(
  raw: JiraIssue,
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
    effort,
  }
}
