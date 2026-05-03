import type { ForecastSource } from "../../run-forecast.ts"
import type { Snapshot } from "../../types.ts"
import { jiraSearch, type JiraConfig } from "./http.ts"
import { mapJiraIssueToWorkItem } from "./jira-mapper.ts"

const MAPPER_FIELDS = [
  "created",
  "resolutiondate",
  "status",
  "issuetype",
  "labels",
]

export type JiraJqlConfig = JiraConfig & {
  effortFieldId?: string
}

const DEFAULT_EFFORT_FIELD_ID = "customfield_10024"

export function JiraJqlSource(
  jql: string,
  config: JiraJqlConfig,
): ForecastSource {
  const effortFieldId = config.effortFieldId ?? DEFAULT_EFFORT_FIELD_ID
  const fields = [...MAPPER_FIELDS, effortFieldId]

  return {
    async fetch(): Promise<Snapshot> {
      const issues = await jiraSearch(config, jql, fields)
      const items = issues.map((issue) =>
        mapJiraIssueToWorkItem(issue, effortFieldId),
      )

      return {
        version: "v1",
        fetchedAt: new Date(),
        source: {
          type: "jira-jql",
          jql,
          jiraInstance: config.baseUrl,
          effortFieldId,
        },
        items,
      }
    },
  }
}
