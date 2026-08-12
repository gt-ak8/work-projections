export type JiraConfig = {
  baseUrl: string;
  cloudId?: string;
  email: string;
  token: string;
};

export type JiraIssue = { key: string; fields: Record<string, unknown> };

type JiraSearchResponse = {
  issues: JiraIssue[];
  nextPageToken?: string;
};

// API tokens created with scopes (as opposed to classic, unscoped tokens) are
// only honored through the api.atlassian.com gateway, not a site's own
// /rest/api/3 path — hitting the site directly with one returns 200 with an
// empty result set instead of an auth error, which looks like "no data" bugs
// everywhere until you notice it's actually a routing problem. Classic tokens
// keep working against the site's own REST API when no cloudId is configured.
export async function jiraSearch(config: JiraConfig, jql: string, fields?: string[]): Promise<JiraIssue[]> {
  const url = config.cloudId ? `https://api.atlassian.com/ex/jira/${config.cloudId}/rest/api/3/search/jql` : `${config.baseUrl.replace(/\/+$/, "")}/rest/api/3/search/jql`;
  const auth = btoa(`${config.email}:${config.token}`);
  const headers = {
    Authorization: `Basic ${auth}`,
    "Content-Type": "application/json",
  };

  const allIssues: JiraIssue[] = [];
  let nextPageToken: string | undefined;

  for (;;) {
    const body: Record<string, unknown> = { jql };
    if (fields) body.fields = fields;
    if (nextPageToken) body.nextPageToken = nextPageToken;

    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      if (response.status === 401) {
        throw new Error(`Jira API ${response.status}: authentication failed. Check your --jira-email and --jira-token (or JIRA_EMAIL / JIRA_TOKEN env vars). ${text}`);
      }
      throw new Error(`Jira API ${response.status} ${response.statusText}: ${text}`);
    }

    const data = (await response.json()) as JiraSearchResponse;
    allIssues.push(...data.issues);

    if (!data.nextPageToken) break;
    nextPageToken = data.nextPageToken;
  }

  return allIssues;
}
