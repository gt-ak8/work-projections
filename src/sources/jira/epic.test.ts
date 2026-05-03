import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { JiraEpicSource } from "./epic.ts"

function makeSearchResponse(
  issues: Array<{ key: string; fields: Record<string, unknown> }>,
  opts: { startAt?: number; total?: number; maxResults?: number } = {},
) {
  return {
    startAt: opts.startAt ?? 0,
    maxResults: opts.maxResults ?? 50,
    total: opts.total ?? issues.length,
    issues,
  }
}

function jiraIssue(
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

const epicConfig = {
  baseUrl: "https://acme.atlassian.net",
  email: "alice@acme.com",
  token: "secret-token",
}

describe("JiraEpicSource", () => {
  let fetchSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchSpy = vi.fn()
    vi.stubGlobal("fetch", fetchSpy)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("returns a ForecastSource with a fetch method", () => {
    const source = JiraEpicSource("PROJ-42", epicConfig)
    expect(typeof source.fetch).toBe("function")
  })

  it("fetches issues with JQL parent = <epicKey>", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([jiraIssue("PROJ-1")]),
    })

    await JiraEpicSource("PROJ-42", epicConfig).fetch()

    const body = JSON.parse(fetchSpy.mock.calls[0]![1].body)
    expect(body.jql).toBe("parent = PROJ-42")
  })

  it("maps Jira issues to WorkItems via jira-mapper", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () =>
        makeSearchResponse([
          jiraIssue("PROJ-1", {
            created: "2025-01-10T08:00:00.000+0000",
            resolutiondate: "2025-02-01T14:30:00.000+0000",
            status: { name: "Done" },
            issuetype: { name: "Story" },
            labels: ["backend"],
            customfield_10024: 5,
          }),
        ]),
    })

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch()

    expect(snapshot.items).toHaveLength(1)
    expect(snapshot.items[0]).toEqual({
      id: "PROJ-1",
      createdAt: new Date("2025-01-10T08:00:00.000+0000"),
      resolvedAt: new Date("2025-02-01T14:30:00.000+0000"),
      status: "Done",
      type: "Story",
      labels: ["backend"],
      effort: 5,
    })
  })

  it("returns correct snapshot metadata", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([jiraIssue("PROJ-1")]),
    })

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch()

    expect(snapshot.version).toBe("v1")
    expect(snapshot.fetchedAt).toBeInstanceOf(Date)
    expect(snapshot.source).toEqual({
      type: "jira-epic",
      epicKey: "PROJ-42",
      jiraInstance: "https://acme.atlassian.net",
      effortFieldId: "customfield_10024",
    })
  })

  it("uses custom effortFieldId when provided", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () =>
        makeSearchResponse([
          jiraIssue("PROJ-1", {
            customfield_10024: 5,
            customfield_99999: 13,
          }),
        ]),
    })

    const snapshot = await JiraEpicSource("PROJ-42", {
      ...epicConfig,
      effortFieldId: "customfield_99999",
    }).fetch()

    expect(snapshot.items[0]!.effort).toBe(13)
    expect(snapshot.source.effortFieldId).toBe("customfield_99999")
  })

  it("paginates and collects all issues", async () => {
    fetchSpy
      .mockResolvedValueOnce({
        ok: true,
        json: async () =>
          makeSearchResponse([jiraIssue("PROJ-1"), jiraIssue("PROJ-2")], {
            startAt: 0,
            maxResults: 2,
            total: 3,
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () =>
          makeSearchResponse([jiraIssue("PROJ-3")], {
            startAt: 2,
            maxResults: 2,
            total: 3,
          }),
      })

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch()

    expect(snapshot.items).toHaveLength(3)
    expect(snapshot.items.map((i) => i.id)).toEqual([
      "PROJ-1",
      "PROJ-2",
      "PROJ-3",
    ])
  })

  it("returns empty items array when epic has no children", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([], { total: 0 }),
    })

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch()

    expect(snapshot.items).toEqual([])
  })

  it("requests the fields needed by jira-mapper", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    })

    await JiraEpicSource("PROJ-42", epicConfig).fetch()

    const body = JSON.parse(fetchSpy.mock.calls[0]![1].body)
    expect(body.fields).toContain("created")
    expect(body.fields).toContain("resolutiondate")
    expect(body.fields).toContain("status")
    expect(body.fields).toContain("issuetype")
    expect(body.fields).toContain("labels")
    expect(body.fields).toContain("customfield_10024")
  })
})
