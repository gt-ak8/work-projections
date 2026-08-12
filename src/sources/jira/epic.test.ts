import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JiraEpicSource } from "./epic.ts";
import { jiraIssue, makeSearchResponse } from "./jira-test-helpers.ts";

const epicConfig = {
  baseUrl: "https://acme.atlassian.net",
  cloudId: "acme-cloud-id",
  email: "alice@acme.com",
  token: "secret-token",
};

describe("JiraEpicSource", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  function mockEpicSummary(summary?: string) {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse(summary ? [jiraIssue("PROJ-42", { summary })] : []),
    });
  }

  beforeEach(() => {
    fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns a ForecastSource with a fetch method", () => {
    const source = JiraEpicSource("PROJ-42", epicConfig);
    expect(typeof source.fetch).toBe("function");
  });

  it("fetches issues with JQL parent = <epicKey>", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([jiraIssue("PROJ-1")]),
    });
    mockEpicSummary();

    await JiraEpicSource("PROJ-42", epicConfig).fetch();

    const body = JSON.parse(fetchSpy.mock.calls[0]?.[1].body);
    expect(body.jql).toBe("parent = PROJ-42");
  });

  it("fetches the epic's own summary to expose epicName", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    });
    mockEpicSummary("Migrate billing pipeline");

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch();

    const summaryBody = JSON.parse(fetchSpy.mock.calls[1]?.[1].body);
    expect(summaryBody.jql).toBe("issuekey = PROJ-42");
    expect(summaryBody.fields).toEqual(["summary"]);
    expect(snapshot.source.epicName).toBe("Migrate billing pipeline");
  });

  it("omits epicName when the epic summary cannot be fetched", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    });
    mockEpicSummary();

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch();

    expect(snapshot.source).not.toHaveProperty("epicName");
  });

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
    });
    mockEpicSummary();

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch();

    expect(snapshot.items).toHaveLength(1);
    expect(snapshot.items[0]).toEqual({
      id: "PROJ-1",
      createdAt: new Date("2025-01-10T08:00:00.000+0000"),
      resolvedAt: new Date("2025-02-01T14:30:00.000+0000"),
      status: "Done",
      type: "Story",
      labels: ["backend"],
      effort: 5,
    });
  });

  it("returns correct snapshot metadata", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([jiraIssue("PROJ-1")]),
    });
    mockEpicSummary("Ship the new pipeline");

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch();

    expect(snapshot.version).toBe("v1");
    expect(snapshot.fetchedAt).toBeInstanceOf(Date);
    expect(snapshot.source).toEqual({
      type: "jira-epic",
      epicKey: "PROJ-42",
      epicName: "Ship the new pipeline",
      jiraInstance: "https://acme.atlassian.net",
      effortFieldId: "customfield_10024",
    });
  });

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
    });
    mockEpicSummary();

    const snapshot = await JiraEpicSource("PROJ-42", {
      ...epicConfig,
      effortFieldId: "customfield_99999",
    }).fetch();

    expect(snapshot.items[0]?.effort).toBe(13);
    expect(snapshot.source.effortFieldId).toBe("customfield_99999");
  });

  it("paginates and collects all issues", async () => {
    fetchSpy
      .mockResolvedValueOnce({
        ok: true,
        json: async () =>
          makeSearchResponse([jiraIssue("PROJ-1"), jiraIssue("PROJ-2")], {
            nextPageToken: "page-2-token",
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => makeSearchResponse([jiraIssue("PROJ-3")]),
      });
    mockEpicSummary();

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch();

    expect(snapshot.items).toHaveLength(3);
    expect(snapshot.items.map((i) => i.id)).toEqual(["PROJ-1", "PROJ-2", "PROJ-3"]);
  });

  it("returns empty items array when epic has no children", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    });
    mockEpicSummary();

    const snapshot = await JiraEpicSource("PROJ-42", epicConfig).fetch();

    expect(snapshot.items).toEqual([]);
  });

  it("requests the fields needed by jira-mapper", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    });
    mockEpicSummary();

    await JiraEpicSource("PROJ-42", epicConfig).fetch();

    const body = JSON.parse(fetchSpy.mock.calls[0]?.[1].body);
    expect(body.fields).toContain("created");
    expect(body.fields).toContain("resolutiondate");
    expect(body.fields).toContain("status");
    expect(body.fields).toContain("issuetype");
    expect(body.fields).toContain("labels");
    expect(body.fields).toContain("customfield_10024");
  });
});
