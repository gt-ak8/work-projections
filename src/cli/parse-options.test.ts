import { describe, expect, test } from "vitest";
import type { ForecastConfig } from "../config/config.ts";
import { parseRunOptions } from "./parse-options.ts";

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

const baseFlags = { start: "2025-01-01", end: "2025-02-28" };

const configCreds: ForecastConfig = {
  version: "v1",
  jiraBaseUrl: "https://config.atlassian.net",
  jiraCloudId: "config-cloud-id",
  jiraEmail: "config@acme.com",
  jiraToken: "config-token",
};

describe("parseRunOptions — snapshot mode", () => {
  test("parses --snapshot source", () => {
    const opts = parseRunOptions({
      ...baseFlags,
      snapshot: "/path/to/snapshot.json",
    });
    expect(opts.source).toEqual({ kind: "snapshot", path: "/path/to/snapshot.json" });
  });
});

describe("parseRunOptions — epic mode", () => {
  test("parses --epic source with CLI auth flags", () => {
    const opts = parseRunOptions({
      ...baseFlags,
      epic: "PROJ-42",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraCloudId: "acme-cloud-id",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret",
    });
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://acme.atlassian.net",
        cloudId: "acme-cloud-id",
        email: "alice@acme.com",
        token: "secret",
        effortFieldId: "customfield_10024",
      },
    });
  });

  test("resolves auth from env vars when CLI flags are absent", () => {
    const opts = parseRunOptions(
      { ...baseFlags, epic: "PROJ-42" },
      {
        JIRA_BASE_URL: "https://env.atlassian.net",
        JIRA_CLOUD_ID: "env-cloud-id",
        JIRA_EMAIL: "env@acme.com",
        JIRA_TOKEN: "env-token",
      },
    );
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://env.atlassian.net",
        cloudId: "env-cloud-id",
        email: "env@acme.com",
        token: "env-token",
        effortFieldId: "customfield_10024",
      },
    });
  });

  test("CLI flags take precedence over env vars", () => {
    const opts = parseRunOptions(
      {
        ...baseFlags,
        epic: "PROJ-42",
        jiraBaseUrl: "https://flag.atlassian.net",
        jiraCloudId: "flag-cloud-id",
        jiraEmail: "flag@acme.com",
        jiraToken: "flag-token",
      },
      {
        JIRA_BASE_URL: "https://env.atlassian.net",
        JIRA_CLOUD_ID: "env-cloud-id",
        JIRA_EMAIL: "env@acme.com",
        JIRA_TOKEN: "env-token",
      },
    );
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://flag.atlassian.net",
        cloudId: "flag-cloud-id",
        email: "flag@acme.com",
        token: "flag-token",
        effortFieldId: "customfield_10024",
      },
    });
  });

  test("throws when --epic is given but --jira-base-url is missing", () => {
    expect(() =>
      parseRunOptions({
        ...baseFlags,
        epic: "PROJ-42",
        jiraCloudId: "acme-cloud-id",
        jiraEmail: "alice@acme.com",
        jiraToken: "secret",
      }),
    ).toThrow(/jira-base-url.*JIRA_BASE_URL/i);
  });

  test("omits cloudId from jiraConfig when --jira-cloud-id is not given (classic tokens don't need it)", () => {
    const opts = parseRunOptions({
      ...baseFlags,
      epic: "PROJ-42",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret",
    });
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://acme.atlassian.net",
        email: "alice@acme.com",
        token: "secret",
        effortFieldId: "customfield_10024",
      },
    });
  });

  test("throws when --epic is given but --jira-email is missing", () => {
    expect(() =>
      parseRunOptions({
        ...baseFlags,
        epic: "PROJ-42",
        jiraBaseUrl: "https://acme.atlassian.net",
        jiraCloudId: "acme-cloud-id",
        jiraToken: "secret",
      }),
    ).toThrow(/jira-email.*JIRA_EMAIL/i);
  });

  test("throws when --epic is given but --jira-token is missing", () => {
    expect(() =>
      parseRunOptions({
        ...baseFlags,
        epic: "PROJ-42",
        jiraBaseUrl: "https://acme.atlassian.net",
        jiraCloudId: "acme-cloud-id",
        jiraEmail: "alice@acme.com",
      }),
    ).toThrow(/jira-token.*JIRA_TOKEN/i);
  });

  test("uses custom --effort-field-id", () => {
    const opts = parseRunOptions({
      ...baseFlags,
      epic: "PROJ-42",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraCloudId: "acme-cloud-id",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret",
      effortFieldId: "customfield_99999",
    });
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://acme.atlassian.net",
        cloudId: "acme-cloud-id",
        email: "alice@acme.com",
        token: "secret",
        effortFieldId: "customfield_99999",
      },
    });
  });
});

describe("parseRunOptions — mutual exclusivity", () => {
  test("throws when both --snapshot and --epic are given", () => {
    expect(() =>
      parseRunOptions({
        ...baseFlags,
        snapshot: "/path/to/snapshot.json",
        epic: "PROJ-42",
        jiraBaseUrl: "https://acme.atlassian.net",
        jiraCloudId: "acme-cloud-id",
        jiraEmail: "alice@acme.com",
        jiraToken: "secret",
      }),
    ).toThrow(/mutually exclusive/i);
  });

  test("throws when neither --snapshot nor --epic is given", () => {
    expect(() => parseRunOptions(baseFlags)).toThrow(/--snapshot.*--epic/i);
  });
});

describe("parseRunOptions — config file precedence", () => {
  test("resolves auth from config when flags and env are absent", () => {
    const opts = parseRunOptions({ ...baseFlags, epic: "PROJ-42" }, {}, configCreds);
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://config.atlassian.net",
        cloudId: "config-cloud-id",
        email: "config@acme.com",
        token: "config-token",
        effortFieldId: "customfield_10024",
      },
    });
  });

  test("env vars take precedence over config", () => {
    const opts = parseRunOptions(
      { ...baseFlags, epic: "PROJ-42" },
      {
        JIRA_BASE_URL: "https://env.atlassian.net",
        JIRA_CLOUD_ID: "env-cloud-id",
        JIRA_EMAIL: "env@acme.com",
        JIRA_TOKEN: "env-token",
      },
      configCreds,
    );
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://env.atlassian.net",
        cloudId: "env-cloud-id",
        email: "env@acme.com",
        token: "env-token",
        effortFieldId: "customfield_10024",
      },
    });
  });

  test("CLI flags take precedence over both config and env", () => {
    const opts = parseRunOptions(
      {
        ...baseFlags,
        epic: "PROJ-42",
        jiraBaseUrl: "https://flag.atlassian.net",
        jiraCloudId: "flag-cloud-id",
        jiraEmail: "flag@acme.com",
        jiraToken: "flag-token",
      },
      {
        JIRA_BASE_URL: "https://env.atlassian.net",
        JIRA_CLOUD_ID: "env-cloud-id",
        JIRA_EMAIL: "env@acme.com",
        JIRA_TOKEN: "env-token",
      },
      configCreds,
    );
    expect(opts.source).toEqual({
      kind: "epic",
      epicKey: "PROJ-42",
      jiraConfig: {
        baseUrl: "https://flag.atlassian.net",
        cloudId: "flag-cloud-id",
        email: "flag@acme.com",
        token: "flag-token",
        effortFieldId: "customfield_10024",
      },
    });
  });

  test("error message mentions all three layers when credential is missing", () => {
    expect(() => parseRunOptions({ ...baseFlags, epic: "PROJ-42" })).toThrow(/config file.*--jira-base-url.*JIRA_BASE_URL/is);
  });
});

describe("parseRunOptions — dry-run", () => {
  test("sets dryRun to true when --dry-run is given", () => {
    const opts = parseRunOptions({
      ...baseFlags,
      snapshot: "/path/to/snapshot.json",
      dryRun: true,
    });
    expect(opts.dryRun).toBe(true);
  });

  test("sets dryRun to false by default", () => {
    const opts = parseRunOptions({
      ...baseFlags,
      snapshot: "/path/to/snapshot.json",
    });
    expect(opts.dryRun).toBe(false);
  });
});
