export type JiraConfig = {
  baseUrl: string
  email: string
  token: string
}

type JiraSearchResponse = {
  startAt: number
  maxResults: number
  total: number
  issues: Array<{ key: string; fields: Record<string, unknown> }>
}

export async function jiraSearch(
  config: JiraConfig,
  jql: string,
  fields?: string[],
): Promise<Array<{ key: string; fields: Record<string, unknown> }>> {
  const base = config.baseUrl.replace(/\/+$/, "")
  const url = `${base}/rest/api/3/search`
  const auth = btoa(`${config.email}:${config.token}`)
  const headers = {
    Authorization: `Basic ${auth}`,
    "Content-Type": "application/json",
  }

  const allIssues: Array<{ key: string; fields: Record<string, unknown> }> = []
  let startAt = 0

  for (;;) {
    const body: Record<string, unknown> = { jql, startAt }
    if (fields) body.fields = fields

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

    if (allIssues.length >= data.total) break
    startAt = allIssues.length
  }

  return allIssues
}
