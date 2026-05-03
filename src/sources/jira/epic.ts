import type { ForecastSource } from "../../run-forecast.ts"
import type { Snapshot } from "../../types.ts"
import { jiraSearch, type JiraConfig } from "./http.ts"
import { mapJiraIssueToWorkItem, DEFAULT_EFFORT_FIELD_ID, MAPPER_FIELDS } from "./jira-mapper.ts"

export type JiraEpicConfig = JiraConfig & {
  effortFieldId?: string
}

export function JiraEpicSource(
  epicKey: string,
  config: JiraEpicConfig,
): ForecastSource {
  const effortFieldId = config.effortFieldId ?? DEFAULT_EFFORT_FIELD_ID
  const fields = [...MAPPER_FIELDS, effortFieldId]

  return {
    async fetch(): Promise<Snapshot> {
      const jql = `parent = ${epicKey}`
      const issues = await jiraSearch(config, jql, fields)
      const items = issues.map((issue) =>
        mapJiraIssueToWorkItem(issue, effortFieldId),
      )

      return {
        version: "v1",
        fetchedAt: new Date(),
        source: {
          type: "jira-epic",
          epicKey,
          jiraInstance: config.baseUrl,
          effortFieldId,
        },
        items,
      }
    },
  }
}
