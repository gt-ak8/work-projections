import { describe, test, expect } from "vitest"
import { parseRunOptions } from "./parse-options.ts"

function d(iso: string): Date {
  return new Date(iso + "T00:00:00.000Z")
}

const baseFlags = { start: "2025-01-01", end: "2025-02-28" }

describe("parseRunOptions — snapshot mode", () => {
  test("parses --snapshot source", () => {
    const opts = parseRunOptions({
      ...baseFlags,
      snapshot: "/path/to/snapshot.json",
    })
    expect(opts.source).toEqual({ kind: "snapshot", path: "/path/to/snapshot.json" })
  })
})

describe("parseRunOptions — epic mode", () => {
  test("parses --epic source with CLI auth flags", () => {
    const opts = parseRunOptions({
      ...baseFlags,
      epic: "PROJ-42",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret",
    })
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://acme.atlassian.net",
        email: "alice@acme.com",
        token: "secret",
        effortFieldId: "customfield_10024",
      },
    })
  })

  test("resolves auth from env vars when CLI flags are absent", () => {
    const opts = parseRunOptions(
      { ...baseFlags, epic: "PROJ-42" },
      {
        JIRA_BASE_URL: "https://env.atlassian.net",
        JIRA_EMAIL: "env@acme.com",
        JIRA_TOKEN: "env-token",
      },
    )
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://env.atlassian.net",
        email: "env@acme.com",
        token: "env-token",
        effortFieldId: "customfield_10024",
      },
    })
  })

  test("CLI flags take precedence over env vars", () => {
    const opts = parseRunOptions(
      {
        ...baseFlags,
        epic: "PROJ-42",
        jiraBaseUrl: "https://flag.atlassian.net",
        jiraEmail: "flag@acme.com",
        jiraToken: "flag-token",
      },
      {
        JIRA_BASE_URL: "https://env.atlassian.net",
        JIRA_EMAIL: "env@acme.com",
        JIRA_TOKEN: "env-token",
      },
    )
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://flag.atlassian.net",
        email: "flag@acme.com",
        token: "flag-token",
        effortFieldId: "customfield_10024",
      },
    })
  })

  test("throws when --epic is given but --jira-base-url is missing", () => {
    expect(() =>
      parseRunOptions({
        ...baseFlags,
        epic: "PROJ-42",
        jiraEmail: "alice@acme.com",
        jiraToken: "secret",
      }),
    ).toThrow(/jira-base-url.*JIRA_BASE_URL/i)
  })

  test("throws when --epic is given but --jira-email is missing", () => {
    expect(() =>
      parseRunOptions({
        ...baseFlags,
        epic: "PROJ-42",
        jiraBaseUrl: "https://acme.atlassian.net",
        jiraToken: "secret",
      }),
    ).toThrow(/jira-email.*JIRA_EMAIL/i)
  })

  test("throws when --epic is given but --jira-token is missing", () => {
    expect(() =>
      parseRunOptions({
        ...baseFlags,
        epic: "PROJ-42",
        jiraBaseUrl: "https://acme.atlassian.net",
        jiraEmail: "alice@acme.com",
      }),
    ).toThrow(/jira-token.*JIRA_TOKEN/i)
  })

  test("uses custom --effort-field-id", () => {
    const opts = parseRunOptions({
      ...baseFlags,
      epic: "PROJ-42",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret",
      effortFieldId: "customfield_99999",
    })
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://acme.atlassian.net",
        email: "alice@acme.com",
        token: "secret",
        effortFieldId: "customfield_99999",
      },
    })
  })
})

describe("parseRunOptions — mutual exclusivity", () => {
  test("throws when both --snapshot and --epic are given", () => {
    expect(() =>
      parseRunOptions({
        ...baseFlags,
        snapshot: "/path/to/snapshot.json",
        epic: "PROJ-42",
        jiraBaseUrl: "https://acme.atlassian.net",
        jiraEmail: "alice@acme.com",
        jiraToken: "secret",
      }),
    ).toThrow(/mutually exclusive/i)
  })

  test("throws when neither --snapshot nor --epic is given", () => {
    expect(() => parseRunOptions(baseFlags)).toThrow(
      /--snapshot.*--epic/i,
    )
  })
})
