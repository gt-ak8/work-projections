import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { type Server, createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { parseRunOptions } from "./cli/parse-options.ts";

const execFileAsync = promisify(execFile);

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function makeFixtureSnapshotJson(): string {
  return JSON.stringify(
    {
      version: "v1",
      fetchedAt: "2025-04-15T10:30:00.000Z",
      source: {
        type: "jira-epic",
        epicKey: "PROJ-42",
        jiraInstance: "https://acme.atlassian.net",
        effortFieldId: "customfield_10024",
      },
      items: [
        {
          id: "PROJ-1",
          createdAt: "2025-01-01T00:00:00.000Z",
          resolvedAt: "2025-01-10T00:00:00.000Z",
          status: "Done",
          type: "Story",
          labels: ["backend"],
          effort: 5,
        },
        {
          id: "PROJ-2",
          createdAt: "2025-01-03T00:00:00.000Z",
          resolvedAt: "2025-01-15T00:00:00.000Z",
          status: "Done",
          type: "Story",
          labels: ["frontend"],
          effort: 3,
        },
        {
          id: "PROJ-3",
          createdAt: "2025-01-07T00:00:00.000Z",
          resolvedAt: "2025-01-20T00:00:00.000Z",
          status: "Done",
          type: "Bug",
          labels: [],
          effort: 2,
        },
        {
          id: "PROJ-4",
          createdAt: "2025-01-10T00:00:00.000Z",
          resolvedAt: "2025-01-25T00:00:00.000Z",
          status: "Done",
          type: "Story",
          labels: ["backend"],
          effort: 8,
        },
        {
          id: "PROJ-5",
          createdAt: "2025-01-15T00:00:00.000Z",
          resolvedAt: null,
          status: "In Progress",
          type: "Story",
          labels: [],
          effort: 4,
        },
        {
          id: "PROJ-6",
          createdAt: "2025-01-20T00:00:00.000Z",
          resolvedAt: null,
          status: "To Do",
          type: "Task",
          labels: ["deprecated"],
          effort: 3,
        },
      ],
    },
    null,
    2,
  );
}

describe("parseRunOptions", () => {
  test("parses required flags: --snapshot, --start, --end", async () => {
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
    });
    expect(opts.source).toEqual({ kind: "snapshot", path: "/path/to/snapshot.json" });
    expect(opts.displayWindow.start).toEqual(d("2025-01-01"));
    expect(opts.displayWindow.end).toEqual(d("2025-02-28"));
  });

  test("applies default observation window: last 21 days ending today", async () => {
    const now = new Date();
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
    });
    const expectedEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const expectedStart = new Date(expectedEnd);
    expectedStart.setUTCDate(expectedStart.getUTCDate() - 21);

    expect(opts.observationWindow.end.toISOString().slice(0, 10)).toBe(expectedEnd.toISOString().slice(0, 10));
    expect(opts.observationWindow.start.toISOString().slice(0, 10)).toBe(expectedStart.toISOString().slice(0, 10));
  });

  test("respects explicit --observation-start and --observation-end", async () => {
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      observationStart: "2025-01-10",
      observationEnd: "2025-01-30",
    });
    expect(opts.observationWindow.start).toEqual(d("2025-01-10"));
    expect(opts.observationWindow.end).toEqual(d("2025-01-30"));
  });

  test("defaults defaultEffort to 1", async () => {
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
    });
    expect(opts.defaultEffort).toBe(1);
  });

  test("respects explicit --default-effort", async () => {
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      defaultEffort: "3",
    });
    expect(opts.defaultEffort).toBe(3);
  });

  test("builds exclude filters from repeatable flags", async () => {
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      excludeLabel: ["deprecated", "wontfix"],
      excludeType: ["Bug"],
      excludeStatus: ["Done"],
    });
    expect(opts.filters).toEqual([
      { kind: "label", values: ["deprecated", "wontfix"] },
      { kind: "type", values: ["Bug"] },
      { kind: "status", values: ["Done"] },
    ]);
  });

  test("omits filter dimensions that have no values", async () => {
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      excludeLabel: ["deprecated"],
    });
    expect(opts.filters).toEqual([{ kind: "label", values: ["deprecated"] }]);
  });

  test("passes through label and out options", async () => {
    const opts = parseRunOptions({
      snapshot: "/path/to/snapshot.json",
      start: "2025-01-01",
      end: "2025-02-28",
      label: "sprint-5",
      out: "/tmp/my-projections",
    });
    expect(opts.label).toBe("sprint-5");
    expect(opts.outDir).toBe("/tmp/my-projections");
  });

  test("throws on invalid start date", async () => {
    expect(() =>
      parseRunOptions({
        snapshot: "/path/to/snapshot.json",
        start: "not-a-date",
        end: "2025-02-28",
      }),
    ).toThrow(/invalid.*start/i);
  });

  test("throws on invalid end date", async () => {
    expect(() =>
      parseRunOptions({
        snapshot: "/path/to/snapshot.json",
        start: "2025-01-01",
        end: "not-a-date",
      }),
    ).toThrow(/invalid.*end/i);
  });
});

describe("CLI e2e", () => {
  let tmpDir: string;
  let snapshotPath: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-e2e-"));
    snapshotPath = join(tmpDir, "fixture-snapshot.json");
    await writeFile(snapshotPath, makeFixtureSnapshotJson());
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true });
  });

  const cliPath = join(import.meta.dirname!, "..", "src", "cli.ts");
  const run = (args: string[]) =>
    execFileAsync("npx", ["tsx", cliPath, ...args], {
      timeout: 30_000,
    });

  test("forecast --help prints usage", async () => {
    const { stdout } = await run(["--help"]);
    expect(stdout).toContain("forecast");
    expect(stdout).toContain("run");
  });

  test("forecast run --help prints run subcommand help", async () => {
    const { stdout } = await run(["run", "--help"]);
    expect(stdout).toContain("--snapshot");
    expect(stdout).toContain("--start");
    expect(stdout).toContain("--end");
    expect(stdout).toContain("--exclude-label");
    expect(stdout).toContain("--exclude-type");
    expect(stdout).toContain("--exclude-status");
    expect(stdout).toContain("--default-effort");
  });

  test("forecast run --snapshot produces run-dir with all four artifacts", async () => {
    const outDir = join(tmpDir, "projections");
    const { stdout } = await run([
      "run",
      "--snapshot",
      snapshotPath,
      "--start",
      "2025-01-01",
      "--end",
      "2025-02-28",
      "--observation-start",
      "2025-01-10",
      "--observation-end",
      "2025-01-30",
      "--out",
      outDir,
    ]);

    const runDir = stdout.trim();
    expect(runDir).toBeTruthy();

    const files = (await readdir(runDir)).sort();
    expect(files).toEqual(["projection.json", "snapshot.json", "viewer.html"]);
  });

  test("forecast run exits 0 on success", async () => {
    const outDir = join(tmpDir, "projections");
    const { stdout } = await run([
      "run",
      "--snapshot",
      snapshotPath,
      "--start",
      "2025-01-01",
      "--end",
      "2025-02-28",
      "--observation-start",
      "2025-01-10",
      "--observation-end",
      "2025-01-30",
      "--out",
      outDir,
    ]);
    expect(stdout.trim()).toBeTruthy();
  });

  test("forecast run with --label includes label in run-dir name", async () => {
    const outDir = join(tmpDir, "projections");
    const { stdout } = await run([
      "run",
      "--snapshot",
      snapshotPath,
      "--start",
      "2025-01-01",
      "--end",
      "2025-02-28",
      "--observation-start",
      "2025-01-10",
      "--observation-end",
      "2025-01-30",
      "--out",
      outDir,
      "--label",
      "sprint-5",
    ]);
    const dirName = stdout.trim().split("/").pop()!;
    expect(dirName).toMatch(/_sprint-5$/);
  });

  test("forecast run with --exclude-label filters items", async () => {
    const outDir = join(tmpDir, "projections");
    const { stdout } = await run([
      "run",
      "--snapshot",
      snapshotPath,
      "--start",
      "2025-01-01",
      "--end",
      "2025-02-28",
      "--observation-start",
      "2025-01-10",
      "--observation-end",
      "2025-01-30",
      "--out",
      outDir,
      "--exclude-label",
      "deprecated",
    ]);

    const runDir = stdout.trim();
    const proj = JSON.parse(await readFile(join(runDir, "projection.json"), "utf-8"));
    expect(proj.filters).toEqual([{ dimension: "label", excluded: ["deprecated"] }]);
  });

  test("forecast run --dry-run prints resolved options and exits 0 with no disk writes", async () => {
    const outDir = join(tmpDir, "projections");
    const { stdout } = await run([
      "run",
      "--snapshot",
      snapshotPath,
      "--start",
      "2025-01-01",
      "--end",
      "2025-02-28",
      "--observation-start",
      "2025-01-10",
      "--observation-end",
      "2025-01-30",
      "--out",
      outDir,
      "--label",
      "test-dry",
      "--dry-run",
    ]);

    const parsed = JSON.parse(stdout);
    expect(parsed.source.kind).toBe("snapshot");
    expect(parsed.displayWindow).toEqual({ start: "2025-01-01", end: "2025-02-28" });
    expect(parsed.observationWindow).toEqual({ start: "2025-01-10", end: "2025-01-30" });
    expect(parsed.outDir).toBe(outDir);
    expect(parsed.label).toBe("test-dry");

    const dirExists = await readdir(outDir)
      .then(() => true)
      .catch(() => false);
    expect(dirExists).toBe(false);
  });

  test("forecast run --dry-run with --out shows custom outDir", async () => {
    const outDir = join(tmpDir, "custom-output");
    const { stdout } = await run(["run", "--snapshot", snapshotPath, "--start", "2025-01-01", "--end", "2025-02-28", "--out", outDir, "--dry-run"]);

    const parsed = JSON.parse(stdout);
    expect(parsed.outDir).toBe(outDir);
  });

  test("forecast run --dry-run defaults outDir to ./projections", async () => {
    const { stdout } = await run(["run", "--snapshot", snapshotPath, "--start", "2025-01-01", "--end", "2025-02-28", "--dry-run"]);

    const parsed = JSON.parse(stdout);
    expect(parsed.outDir).toBe("./projections");
  });

  test("forecast run --help lists --dry-run flag", async () => {
    const { stdout } = await run(["run", "--help"]);
    expect(stdout).toContain("--dry-run");
  });

  test("forecast run with missing snapshot prints error to stderr and exits non-zero", async () => {
    try {
      await run(["run", "--snapshot", "/nonexistent/snapshot.json", "--start", "2025-01-01", "--end", "2025-02-28"]);
      expect.unreachable("should have thrown");
    } catch (error: any) {
      expect(error.code).not.toBe(0);
      expect(error.stderr).toBeTruthy();
    }
  });

  test("forecast run without required --start flag fails", async () => {
    try {
      await run(["run", "--snapshot", snapshotPath, "--end", "2025-02-28"]);
      expect.unreachable("should have thrown");
    } catch (error: any) {
      expect(error.code).not.toBe(0);
    }
  });

  test("forecast run produces valid projection.json with correct metadata", async () => {
    const outDir = join(tmpDir, "projections");
    const { stdout } = await run([
      "run",
      "--snapshot",
      snapshotPath,
      "--start",
      "2025-01-01",
      "--end",
      "2025-02-28",
      "--observation-start",
      "2025-01-10",
      "--observation-end",
      "2025-01-30",
      "--default-effort",
      "2",
      "--out",
      outDir,
    ]);

    const runDir = stdout.trim();
    const proj = JSON.parse(await readFile(join(runDir, "projection.json"), "utf-8"));
    expect(proj.version).toBe("v1");
    expect(proj.displayWindow).toEqual({ start: "2025-01-01", end: "2025-02-28" });
    expect(proj.observationWindow).toEqual({ start: "2025-01-10", end: "2025-01-30" });
    expect(proj.defaultEffort).toBe(2);
    expect(proj).not.toHaveProperty("snapshotPath");
    expect(Array.isArray(proj.series)).toBe(true);
  });

  test("forecast run --help lists --epic and Jira auth flags", async () => {
    const { stdout } = await run(["run", "--help"]);
    expect(stdout).toContain("--epic");
    expect(stdout).toContain("--jira-base-url");
    expect(stdout).toContain("--jira-email");
    expect(stdout).toContain("--jira-token");
    expect(stdout).toContain("--effort-field-id");
  });

  test("forecast run with both --snapshot and --epic fails", async () => {
    try {
      await run([
        "run",
        "--snapshot",
        snapshotPath,
        "--epic",
        "PROJ-42",
        "--start",
        "2025-01-01",
        "--end",
        "2025-02-28",
        "--jira-base-url",
        "https://acme.atlassian.net",
        "--jira-email",
        "alice@acme.com",
        "--jira-token",
        "secret",
      ]);
      expect.unreachable("should have thrown");
    } catch (error: any) {
      expect(error.code).not.toBe(0);
      expect(error.stderr).toMatch(/mutually exclusive/i);
    }
  });

  test("forecast run with neither --snapshot nor --epic fails", async () => {
    try {
      await run(["run", "--start", "2025-01-01", "--end", "2025-02-28"]);
      expect.unreachable("should have thrown");
    } catch (error: any) {
      expect(error.code).not.toBe(0);
      expect(error.stderr).toMatch(/--snapshot.*--epic/i);
    }
  });
});

describe("CLI e2e — epic mode", () => {
  let tmpDir: string;
  let server: Server;
  let serverPort: number;

  const jiraIssues = [
    {
      key: "PROJ-1",
      fields: {
        created: "2025-01-01T00:00:00.000+0000",
        resolutiondate: "2025-01-10T00:00:00.000+0000",
        status: { name: "Done" },
        issuetype: { name: "Story" },
        labels: ["backend"],
        customfield_10024: 5,
      },
    },
    {
      key: "PROJ-2",
      fields: {
        created: "2025-01-03T00:00:00.000+0000",
        resolutiondate: null,
        status: { name: "In Progress" },
        issuetype: { name: "Story" },
        labels: [],
        customfield_10024: 3,
      },
    },
  ];

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-epic-e2e-"));

    server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString();
      });
      req.on("end", () => {
        const auth = req.headers.authorization;
        if (!auth || auth !== `Basic ${btoa("alice@acme.com:secret-token")}`) {
          res.writeHead(401, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "Unauthorized" }));
          return;
        }

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            startAt: 0,
            maxResults: 50,
            total: jiraIssues.length,
            issues: jiraIssues,
          }),
        );
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    const addr = server.address() as { port: number };
    serverPort = addr.port;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(tmpDir, { recursive: true });
  });

  const cliPath = join(import.meta.dirname!, "..", "src", "cli.ts");
  const run = (args: string[], env?: Record<string, string>) => {
    const baseEnv = { ...process.env };
    baseEnv.JIRA_BASE_URL = undefined;
    baseEnv.JIRA_EMAIL = undefined;
    baseEnv.JIRA_TOKEN = undefined;
    return execFileAsync("npx", ["tsx", cliPath, ...args], {
      timeout: 30_000,
      env: { ...baseEnv, XDG_CONFIG_HOME: join(tmpDir, "xdg"), ...env },
    });
  };

  test("forecast run --epic produces run-dir with all four artifacts", async () => {
    const outDir = join(tmpDir, "projections");
    const { stdout } = await run([
      "run",
      "--epic",
      "PROJ-42",
      "--start",
      "2025-01-01",
      "--end",
      "2025-02-28",
      "--observation-start",
      "2025-01-01",
      "--observation-end",
      "2025-01-20",
      "--jira-base-url",
      `http://127.0.0.1:${serverPort}`,
      "--jira-email",
      "alice@acme.com",
      "--jira-token",
      "secret-token",
      "--out",
      outDir,
    ]);

    const runDir = stdout.trim();
    expect(runDir).toBeTruthy();

    const files = (await readdir(runDir)).sort();
    expect(files).toEqual(["projection.json", "snapshot.json", "viewer.html"]);
  });

  test("snapshot.json contains fetched items with correct source metadata", async () => {
    const outDir = join(tmpDir, "projections");
    const { stdout } = await run([
      "run",
      "--epic",
      "PROJ-42",
      "--start",
      "2025-01-01",
      "--end",
      "2025-02-28",
      "--observation-start",
      "2025-01-01",
      "--observation-end",
      "2025-01-20",
      "--jira-base-url",
      `http://127.0.0.1:${serverPort}`,
      "--jira-email",
      "alice@acme.com",
      "--jira-token",
      "secret-token",
      "--out",
      outDir,
    ]);

    const runDir = stdout.trim();
    const snapshot = JSON.parse(await readFile(join(runDir, "snapshot.json"), "utf-8"));
    expect(snapshot.version).toBe("v1");
    expect(snapshot.source.type).toBe("jira-epic");
    expect(snapshot.source.epicKey).toBe("PROJ-42");
    expect(snapshot.source.effortFieldId).toBe("customfield_10024");
    expect(snapshot.items).toHaveLength(2);
    expect(snapshot.items[0].id).toBe("PROJ-1");
    expect(snapshot.items[1].id).toBe("PROJ-2");
  });

  test("auth resolves from env vars", async () => {
    const outDir = join(tmpDir, "projections");
    const { stdout } = await run(
      ["run", "--epic", "PROJ-42", "--start", "2025-01-01", "--end", "2025-02-28", "--observation-start", "2025-01-01", "--observation-end", "2025-01-20", "--out", outDir],
      {
        JIRA_BASE_URL: `http://127.0.0.1:${serverPort}`,
        JIRA_EMAIL: "alice@acme.com",
        JIRA_TOKEN: "secret-token",
      },
    );

    const runDir = stdout.trim();
    expect(runDir).toBeTruthy();
    const files = await readdir(runDir);
    expect(files).toContain("snapshot.json");
  });

  test("missing auth prints actionable error mentioning config file", async () => {
    try {
      await run(["run", "--epic", "PROJ-42", "--start", "2025-01-01", "--end", "2025-02-28"]);
      expect.unreachable("should have thrown");
    } catch (error: any) {
      expect(error.code).not.toBe(0);
      expect(error.stderr).toMatch(/forecast setup/i);
      expect(error.stderr).toMatch(/jira-base-url.*JIRA_BASE_URL/i);
    }
  });
});

describe("CLI e2e — view command", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-view-e2e-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true });
  });

  const cliPath = join(import.meta.dirname!, "..", "src", "cli.ts");
  const run = (args: string[]) =>
    execFileAsync("npx", ["tsx", cliPath, ...args], {
      timeout: 30_000,
    });

  test("forecast --help lists view subcommand", async () => {
    const { stdout } = await run(["--help"]);
    expect(stdout).toContain("view");
  });

  test("forecast view --help prints usage with run-dir argument", async () => {
    const { stdout } = await run(["view", "--help"]);
    expect(stdout).toContain("run-dir");
  });

  test("forecast view with missing viewer.html prints error and exits non-zero", async () => {
    try {
      await run(["view", tmpDir]);
      expect.unreachable("should have thrown");
    } catch (error: any) {
      expect(error.code).not.toBe(0);
      expect(error.stderr).toMatch(/viewer\.html/i);
    }
  });

  test("forecast view with nonexistent dir prints error and exits non-zero", async () => {
    try {
      await run(["view", "/nonexistent/run-dir"]);
      expect.unreachable("should have thrown");
    } catch (error: any) {
      expect(error.code).not.toBe(0);
      expect(error.stderr).toMatch(/viewer\.html/i);
    }
  });
});

describe("CLI e2e — setup command", () => {
  const cliPath = join(import.meta.dirname!, "..", "src", "cli.ts");
  const run = (args: string[]) => execFileAsync("npx", ["tsx", cliPath, ...args], { timeout: 30_000 });

  test("forecast --help lists setup subcommand", async () => {
    const { stdout } = await run(["--help"]);
    expect(stdout).toContain("setup");
  });

  test("forecast setup --help prints setup description", async () => {
    const { stdout } = await run(["setup", "--help"]);
    expect(stdout).toMatch(/credentials/i);
  });
});

describe("CLI e2e — config-based credential resolution", () => {
  let tmpDir: string;
  let configHome: string;
  let server: Server;
  let serverPort: number;

  const jiraIssues = [
    {
      key: "PROJ-1",
      fields: {
        created: "2025-01-01T00:00:00.000+0000",
        resolutiondate: "2025-01-10T00:00:00.000+0000",
        status: { name: "Done" },
        issuetype: { name: "Story" },
        labels: ["backend"],
        customfield_10024: 5,
      },
    },
    {
      key: "PROJ-2",
      fields: {
        created: "2025-01-03T00:00:00.000+0000",
        resolutiondate: null,
        status: { name: "In Progress" },
        issuetype: { name: "Story" },
        labels: [],
        customfield_10024: 3,
      },
    },
  ];

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "cli-config-e2e-"));
    configHome = join(tmpDir, ".config");

    server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString();
      });
      req.on("end", () => {
        const auth = req.headers.authorization;
        if (!auth || auth !== `Basic ${btoa("config@acme.com:config-token")}`) {
          res.writeHead(401, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "Unauthorized" }));
          return;
        }

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            startAt: 0,
            maxResults: 50,
            total: jiraIssues.length,
            issues: jiraIssues,
          }),
        );
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    const addr = server.address() as { port: number };
    serverPort = addr.port;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(tmpDir, { recursive: true });
  });

  const cliPath = join(import.meta.dirname!, "..", "src", "cli.ts");
  const run = (args: string[], env?: Record<string, string>) =>
    execFileAsync("npx", ["tsx", cliPath, ...args], {
      timeout: 30_000,
      env: { ...process.env, ...env },
    });

  test("resolves credentials from config file when env and flags are absent", async () => {
    const configDir = join(configHome, "forecast");
    await mkdir(configDir, { recursive: true });
    await writeFile(
      join(configDir, "config.json"),
      JSON.stringify({
        version: "v1",
        jiraBaseUrl: `http://127.0.0.1:${serverPort}`,
        jiraEmail: "config@acme.com",
        jiraToken: "config-token",
      }),
      { mode: 0o600 },
    );

    const outDir = join(tmpDir, "projections");
    const { stdout } = await run(
      ["run", "--epic", "PROJ-42", "--start", "2025-01-01", "--end", "2025-02-28", "--observation-start", "2025-01-01", "--observation-end", "2025-01-20", "--out", outDir],
      {
        XDG_CONFIG_HOME: configHome,
      },
    );

    const runDir = stdout.trim();
    expect(runDir).toBeTruthy();
    const files = (await readdir(runDir)).sort();
    expect(files).toEqual(["projection.json", "snapshot.json", "viewer.html"]);
  });

  test("env vars override config file credentials", async () => {
    const configDir = join(configHome, "forecast");
    await mkdir(configDir, { recursive: true });
    await writeFile(
      join(configDir, "config.json"),
      JSON.stringify({
        version: "v1",
        jiraBaseUrl: "https://wrong-config.atlassian.net",
        jiraEmail: "wrong@acme.com",
        jiraToken: "wrong-token",
      }),
      { mode: 0o600 },
    );

    const outDir = join(tmpDir, "projections");
    const { stdout } = await run(
      ["run", "--epic", "PROJ-42", "--start", "2025-01-01", "--end", "2025-02-28", "--observation-start", "2025-01-01", "--observation-end", "2025-01-20", "--out", outDir],
      {
        XDG_CONFIG_HOME: configHome,
        JIRA_BASE_URL: `http://127.0.0.1:${serverPort}`,
        JIRA_EMAIL: "config@acme.com",
        JIRA_TOKEN: "config-token",
      },
    );

    const runDir = stdout.trim();
    expect(runDir).toBeTruthy();
    const files = await readdir(runDir);
    expect(files).toContain("snapshot.json");
  });

  test("CLI flags override both config file and env vars", async () => {
    const configDir = join(configHome, "forecast");
    await mkdir(configDir, { recursive: true });
    await writeFile(
      join(configDir, "config.json"),
      JSON.stringify({
        version: "v1",
        jiraBaseUrl: "https://wrong-config.atlassian.net",
        jiraEmail: "wrong@acme.com",
        jiraToken: "wrong-token",
      }),
      { mode: 0o600 },
    );

    const outDir = join(tmpDir, "projections");
    const { stdout } = await run(
      [
        "run",
        "--epic",
        "PROJ-42",
        "--start",
        "2025-01-01",
        "--end",
        "2025-02-28",
        "--observation-start",
        "2025-01-01",
        "--observation-end",
        "2025-01-20",
        "--out",
        outDir,
        "--jira-base-url",
        `http://127.0.0.1:${serverPort}`,
        "--jira-email",
        "config@acme.com",
        "--jira-token",
        "config-token",
      ],
      {
        XDG_CONFIG_HOME: configHome,
        JIRA_BASE_URL: "https://wrong-env.atlassian.net",
        JIRA_EMAIL: "wrong-env@acme.com",
        JIRA_TOKEN: "wrong-env-token",
      },
    );

    const runDir = stdout.trim();
    expect(runDir).toBeTruthy();
    const files = await readdir(runDir);
    expect(files).toContain("snapshot.json");
  });
});
