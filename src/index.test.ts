import { describe, expect, test } from "vitest";

describe("public API barrel", () => {
  test("exports all public names", async () => {
    const api = await import("./index.ts");

    // Core orchestrator
    expect(typeof api.runForecast).toBe("function");

    // Source factories
    expect(typeof api.SnapshotSource).toBe("function");
    expect(typeof api.JiraEpicSource).toBe("function");
    expect(typeof api.JiraJqlSource).toBe("function");
    expect(typeof api.JiraKeysSource).toBe("function");

    // Building blocks
    expect(typeof api.computeProjection).toBe("function");
    expect(typeof api.applyFilters).toBe("function");
    expect(typeof api.renderViewer).toBe("function");
    expect(typeof api.writeRunArtifacts).toBe("function");
    expect(typeof api.buildRunDirName).toBe("function");

    // Jira utilities
    expect(typeof api.jiraSearch).toBe("function");
    expect(typeof api.mapJiraIssueToWorkItem).toBe("function");
    expect(typeof api.DEFAULT_EFFORT_FIELD_ID).toBe("string");

    // Snapshot IO
    expect(typeof api.readSnapshot).toBe("function");
    expect(typeof api.writeSnapshot).toBe("function");

    // Config
    expect(typeof api.readConfig).toBe("function");
    expect(typeof api.writeConfig).toBe("function");
    expect(typeof api.resolveConfigPath).toBe("function");
    expect(typeof api.checkConfigPermissions).toBe("function");
  });
});
