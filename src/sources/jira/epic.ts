import type { ForecastSource } from "../../run-forecast.ts";
import type { Snapshot } from "../../types.ts";
import { type JiraConfig, jiraSearch } from "./http.ts";
import { DEFAULT_EFFORT_FIELD_ID, MAPPER_FIELDS, mapJiraIssueToWorkItem } from "./jira-mapper.ts";

export type JiraEpicConfig = JiraConfig & {
  effortFieldId?: string;
};

export function JiraEpicSource(epicKey: string, config: JiraEpicConfig): ForecastSource {
  const effortFieldId = config.effortFieldId ?? DEFAULT_EFFORT_FIELD_ID;
  const fields = [...MAPPER_FIELDS, effortFieldId];

  return {
    async fetch(): Promise<Snapshot> {
      const childIssues = await jiraSearch(config, `parent = ${epicKey}`, fields);
      const epicIssues = await jiraSearch(config, `issuekey = ${epicKey}`, ["summary"]);
      const items = childIssues.map((issue) => mapJiraIssueToWorkItem(issue, effortFieldId));
      const epicName = (epicIssues[0]?.fields.summary as string | undefined) ?? undefined;

      return {
        version: "v1",
        fetchedAt: new Date(),
        source: {
          type: "jira-epic",
          epicKey,
          ...(epicName ? { epicName } : {}),
          jiraInstance: config.baseUrl,
          effortFieldId,
        },
        items,
      };
    },
  };
}
