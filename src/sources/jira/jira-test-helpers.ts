export function makeSearchResponse(
  issues: Array<{ key: string; fields: Record<string, unknown> }>,
  opts: { nextPageToken?: string } = {},
) {
  const response: {
    issues: typeof issues
    nextPageToken?: string
  } = { issues }
  if (opts.nextPageToken) response.nextPageToken = opts.nextPageToken
  return response
}

export function jiraIssue(
  key: string,
  overrides: Record<string, unknown> = {},
): { key: string; fields: Record<string, unknown> } {
  return {
    key,
    fields: {
      created: "2025-01-10T08:00:00.000+0000",
      resolutiondate: "2025-02-01T14:30:00.000+0000",
      status: { name: "Done" },
      issuetype: { name: "Story" },
      labels: ["backend"],
      customfield_10024: 5,
      ...overrides,
    },
  }
}
