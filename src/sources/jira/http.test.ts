import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type JiraConfig, jiraSearch } from "./http.ts";

const config: JiraConfig = {
  baseUrl: "https://acme.atlassian.net",
  cloudId: "acme-cloud-id",
  email: "alice@acme.com",
  token: "secret-token",
};

function makeSearchResponse(issues: Array<{ key: string; fields: Record<string, unknown> }>, opts: { nextPageToken?: string } = {}) {
  const response: {
    issues: typeof issues;
    nextPageToken?: string;
  } = { issues };
  if (opts.nextPageToken) response.nextPageToken = opts.nextPageToken;
  return response;
}

function issue(key: string): { key: string; fields: Record<string, unknown> } {
  return {
    key,
    fields: {
      created: "2025-01-01T00:00:00.000+0000",
      resolutiondate: null,
      status: { name: "To Do" },
      issuetype: { name: "Story" },
      labels: [],
    },
  };
}

describe("jiraSearch", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends Basic auth header with base64-encoded email:token", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    });

    await jiraSearch(config, "parent = PROJ-1");

    expect(fetchSpy).toHaveBeenCalledOnce();
    const [, opts] = fetchSpy.mock.calls[0]!;
    const expectedAuth = btoa("alice@acme.com:secret-token");
    expect(opts.headers.Authorization).toBe(`Basic ${expectedAuth}`);
  });

  it("sends POST to the api.atlassian.com gateway with JQL in body", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    });

    await jiraSearch(config, "parent = PROJ-1");

    const [url, opts] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("https://api.atlassian.com/ex/jira/acme-cloud-id/rest/api/3/search/jql");
    expect(opts.method).toBe("POST");
    const body = JSON.parse(opts.body);
    expect(body.jql).toBe("parent = PROJ-1");
  });

  it("includes requested fields in the request body", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    });

    await jiraSearch(config, "parent = PROJ-1", ["summary", "status"]);

    const body = JSON.parse(fetchSpy.mock.calls[0]?.[1].body);
    expect(body.fields).toEqual(["summary", "status"]);
  });

  it("returns issues from a single-page response", async () => {
    const issues = [issue("PROJ-1"), issue("PROJ-2")];
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse(issues),
    });

    const result = await jiraSearch(config, "parent = PROJ-1");

    expect(result).toEqual(issues);
  });

  it("paginates through multiple pages using nextPageToken", async () => {
    fetchSpy
      .mockResolvedValueOnce({
        ok: true,
        json: async () =>
          makeSearchResponse([issue("PROJ-1"), issue("PROJ-2")], {
            nextPageToken: "page-2-token",
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => makeSearchResponse([issue("PROJ-3")]),
      });

    const result = await jiraSearch(config, "parent = PROJ-1");

    expect(result).toHaveLength(3);
    expect(result.map((i) => i.key)).toEqual(["PROJ-1", "PROJ-2", "PROJ-3"]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const firstBody = JSON.parse(fetchSpy.mock.calls[0]?.[1].body);
    expect(firstBody.nextPageToken).toBeUndefined();
    const secondBody = JSON.parse(fetchSpy.mock.calls[1]?.[1].body);
    expect(secondBody.nextPageToken).toBe("page-2-token");
  });

  it("throws on HTTP 401 with an actionable auth error", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      text: async () => "Bad credentials",
    });

    await expect(jiraSearch(config, "parent = PROJ-1")).rejects.toThrow(/401.*auth/i);
  });

  it("throws on HTTP 403 with a permissions error", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 403,
      statusText: "Forbidden",
      text: async () => "No access",
    });

    await expect(jiraSearch(config, "parent = PROJ-1")).rejects.toThrow(/403/);
  });

  it("throws on HTTP 400 with the JQL error message", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 400,
      statusText: "Bad Request",
      text: async () =>
        JSON.stringify({
          errorMessages: ["The value 'INVALID' does not exist for the field 'parent'."],
        }),
    });

    await expect(jiraSearch(config, "parent = INVALID")).rejects.toThrow(/400/);
  });

  it("throws on non-JSON response body", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      text: async () => "Internal Server Error",
    });

    await expect(jiraSearch(config, "parent = PROJ-1")).rejects.toThrow(/500/);
  });

  it("sets Content-Type to application/json", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    });

    await jiraSearch(config, "parent = PROJ-1");

    const [, opts] = fetchSpy.mock.calls[0]!;
    expect(opts.headers["Content-Type"]).toBe("application/json");
  });

  it("builds the request URL from cloudId regardless of baseUrl", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => makeSearchResponse([]),
    });

    await jiraSearch({ ...config, baseUrl: "https://acme.atlassian.net/", cloudId: "other-cloud-id" }, "parent = PROJ-1");

    const [url] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("https://api.atlassian.com/ex/jira/other-cloud-id/rest/api/3/search/jql");
  });
});
