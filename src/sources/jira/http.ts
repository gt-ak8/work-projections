export type JiraConfig = {
  baseUrl: string
  email: string
  token: string
}

export type JiraIssue = { key: string; fields: Record<string, unknown> }

type JiraSearchResponse = {
  issues: JiraIssue[]
  nextPageToken?: string
}

export async function jiraSearch(
  config: JiraConfig,
  jql: string,
  fields?: string[],
): Promise<JiraIssue[]> {
  const base = config.baseUrl.replace(/\/+$/, "")
  const url = `${base}/rest/api/3/search/jql`
  const auth = btoa(`${config.email}:${config.token}`)
  const headers = {
    Authorization: `Basic ${auth}`,
    "Content-Type": "application/json",
  }

  const allIssues: JiraIssue[] = []
  let nextPageToken: string | undefined

  for (;;) {
    const body: Record<string, unknown> = { jql }
    if (fields) body.fields = fields
    if (nextPageToken) body.nextPageToken = nextPageToken

    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      const text = await response.text()
      if (response.status === 401) {
        throw new Error(
          `Jira API ${response.status}: authentication failed. Check your --jira-email and --jira-token (or JIRA_EMAIL / JIRA_TOKEN env vars). ${text}`,
        )
      }
      throw new Error(
        `Jira API ${response.status} ${response.statusText}: ${text}`,
      )
    }

    const data = (await response.json()) as JiraSearchResponse
    allIssues.push(...data.issues)

    if (!data.nextPageToken) break
    nextPageToken = data.nextPageToken
  }

  return allIssues
}
