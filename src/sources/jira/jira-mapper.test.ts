import { describe, expect, it } from "vitest";
import { mapJiraIssueToWorkItem } from "./jira-mapper.ts";

const typicalIssue = {
  key: "JIRAF-123",
  fields: {
    created: "2024-11-15T10:30:00.000+0000",
    resolutiondate: "2024-12-01T14:45:00.000+0000",
    status: { name: "Done" },
    issuetype: { name: "Story" },
    labels: ["backend", "auth"],
    customfield_10024: 5,
  },
};

describe("mapJiraIssueToWorkItem", () => {
  it("maps a typical Jira issue to a WorkItem", () => {
    const result = mapJiraIssueToWorkItem(typicalIssue);

    expect(result).toEqual({
      id: "JIRAF-123",
      createdAt: new Date("2024-11-15T10:30:00.000+0000"),
      resolvedAt: new Date("2024-12-01T14:45:00.000+0000"),
      status: "Done",
      type: "Story",
      labels: ["backend", "auth"],
      effort: 5,
    });
  });

  it("parses date strings into Date instances", () => {
    const result = mapJiraIssueToWorkItem(typicalIssue);

    expect(result.createdAt).toBeInstanceOf(Date);
    expect(result.resolvedAt).toBeInstanceOf(Date);
  });

  it("maps resolvedAt to null when resolutiondate is null and status is not in a done category", () => {
    const issue = {
      ...typicalIssue,
      fields: {
        ...typicalIssue.fields,
        resolutiondate: null,
        status: { name: "In Progress", statusCategory: { key: "indeterminate" } },
      },
    };

    const result = mapJiraIssueToWorkItem(issue);

    expect(result.resolvedAt).toBeNull();
  });

  it("falls back to statuscategorychangedate when resolutiondate is null and status category is done", () => {
    const issue = {
      ...typicalIssue,
      fields: {
        ...typicalIssue.fields,
        resolutiondate: null,
        status: { name: "Done", statusCategory: { key: "done" } },
        statuscategorychangedate: "2025-08-22T14:05:39.439+0200",
      },
    };

    const result = mapJiraIssueToWorkItem(issue);

    expect(result.resolvedAt).toEqual(new Date("2025-08-22T14:05:39.439+0200"));
  });

  it("prefers resolutiondate over statuscategorychangedate when both are set", () => {
    const issue = {
      ...typicalIssue,
      fields: {
        ...typicalIssue.fields,
        resolutiondate: "2024-12-01T14:45:00.000+0000",
        status: { name: "Done", statusCategory: { key: "done" } },
        statuscategorychangedate: "2025-08-22T14:05:39.439+0200",
      },
    };

    const result = mapJiraIssueToWorkItem(issue);

    expect(result.resolvedAt).toEqual(new Date("2024-12-01T14:45:00.000+0000"));
  });

  it("ignores statuscategorychangedate when status category is not done", () => {
    const issue = {
      ...typicalIssue,
      fields: {
        ...typicalIssue.fields,
        resolutiondate: null,
        status: { name: "In Progress", statusCategory: { key: "indeterminate" } },
        statuscategorychangedate: "2025-08-22T14:05:39.439+0200",
      },
    };

    const result = mapJiraIssueToWorkItem(issue);

    expect(result.resolvedAt).toBeNull();
  });

  it("maps effort to undefined when the effort field is missing", () => {
    const { customfield_10024, ...fieldsWithoutEffort } = typicalIssue.fields;
    const issue = {
      ...typicalIssue,
      fields: fieldsWithoutEffort,
    };

    const result = mapJiraIssueToWorkItem(issue);

    expect(result.effort).toBeUndefined();
  });

  it("maps labels to empty array when labels field is missing", () => {
    const { labels, ...fieldsWithoutLabels } = typicalIssue.fields;
    const issue = {
      ...typicalIssue,
      fields: fieldsWithoutLabels,
    };

    const result = mapJiraIssueToWorkItem(issue);

    expect(result.labels).toEqual([]);
  });

  it("maps labels to empty array when labels field is undefined", () => {
    const issue = {
      ...typicalIssue,
      fields: {
        ...typicalIssue.fields,
        labels: undefined,
      },
    };

    const result = mapJiraIssueToWorkItem(issue);

    expect(result.labels).toEqual([]);
  });

  it("uses an alternate effortFieldId when provided", () => {
    const issue = {
      ...typicalIssue,
      fields: {
        ...typicalIssue.fields,
        customfield_10024: 5,
        customfield_99999: 13,
      },
    };

    const result = mapJiraIssueToWorkItem(issue, "customfield_99999");

    expect(result.effort).toBe(13);
  });

  it("defaults effortFieldId to customfield_10024", () => {
    const result = mapJiraIssueToWorkItem(typicalIssue);

    expect(result.effort).toBe(5);
  });

  it("handles a fully-populated Jira issue with all fields", () => {
    const fullIssue = {
      key: "PROJ-456",
      id: "10456",
      self: "https://jira.example.com/rest/api/3/issue/10456",
      expand: "operations,versionedRepresentations",
      fields: {
        created: "2025-01-10T08:00:00.000+0000",
        resolutiondate: "2025-02-15T17:30:00.000+0000",
        status: { name: "Released", id: "10001" },
        issuetype: { name: "Bug", id: "10002" },
        labels: ["critical", "regression", "sprint-42"],
        customfield_10024: 3,
        summary: "Login fails with SSO",
        priority: { name: "High" },
        assignee: { displayName: "Alice" },
      },
    };

    const result = mapJiraIssueToWorkItem(fullIssue);

    expect(result).toEqual({
      id: "PROJ-456",
      createdAt: new Date("2025-01-10T08:00:00.000+0000"),
      resolvedAt: new Date("2025-02-15T17:30:00.000+0000"),
      status: "Released",
      type: "Bug",
      labels: ["critical", "regression", "sprint-42"],
      effort: 3,
    });
  });

  it("handles a bare-minimum Jira issue (no resolution, no effort, no labels)", () => {
    const bareIssue = {
      key: "MIN-1",
      fields: {
        created: "2025-03-01T00:00:00.000+0000",
        resolutiondate: null,
        status: { name: "To Do" },
        issuetype: { name: "Task" },
      },
    };

    const result = mapJiraIssueToWorkItem(bareIssue);

    expect(result).toEqual({
      id: "MIN-1",
      createdAt: new Date("2025-03-01T00:00:00.000+0000"),
      resolvedAt: null,
      status: "To Do",
      type: "Task",
      labels: [],
      effort: undefined,
    });
  });

  it("handles effort value of zero", () => {
    const issue = {
      ...typicalIssue,
      fields: {
        ...typicalIssue.fields,
        customfield_10024: 0,
      },
    };

    const result = mapJiraIssueToWorkItem(issue);

    expect(result.effort).toBe(0);
  });

  it("handles effort as a floating-point number", () => {
    const issue = {
      ...typicalIssue,
      fields: {
        ...typicalIssue.fields,
        customfield_10024: 2.5,
      },
    };

    const result = mapJiraIssueToWorkItem(issue);

    expect(result.effort).toBe(2.5);
  });
});
