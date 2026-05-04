import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { ForecastConfig } from "../config/config.ts";
import { type Prompter, runSetup } from "./setup.ts";

function mockPrompter(answers: Record<string, string>): Prompter {
  return {
    async prompt(question: string, defaultValue: string): Promise<string> {
      for (const [key, value] of Object.entries(answers)) {
        if (question.toLowerCase().includes(key.toLowerCase())) {
          return value || defaultValue;
        }
      }
      return defaultValue;
    },
    async promptSecret(question: string): Promise<string> {
      for (const [key, value] of Object.entries(answers)) {
        if (question.toLowerCase().includes(key.toLowerCase())) {
          return value;
        }
      }
      return "";
    },
  };
}

describe("runSetup", () => {
  let tmpDir: string;
  let configHome: string;
  let logs: string[];

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "setup-test-"));
    configHome = join(tmpDir, ".config");
    logs = [];
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true });
  });

  const log = (msg: string) => logs.push(msg);

  test("first run: creates config with user-supplied values", async () => {
    const prompter = mockPrompter({
      "base url": "https://acme.atlassian.net",
      email: "alice@acme.com",
      token: "secret-token",
    });

    await runSetup(prompter, { XDG_CONFIG_HOME: configHome }, log);

    const configPath = join(configHome, "forecast", "config.json");
    const raw = await readFile(configPath, "utf-8");
    const config: ForecastConfig = JSON.parse(raw);

    expect(config.version).toBe("v1");
    expect(config.jiraBaseUrl).toBe("https://acme.atlassian.net");
    expect(config.jiraEmail).toBe("alice@acme.com");
    expect(config.jiraToken).toBe("secret-token");
  });

  test("writes file with mode 0600", async () => {
    const prompter = mockPrompter({
      "base url": "https://acme.atlassian.net",
      email: "alice@acme.com",
      token: "secret-token",
    });

    await runSetup(prompter, { XDG_CONFIG_HOME: configHome }, log);

    const configPath = join(configHome, "forecast", "config.json");
    const s = await stat(configPath);
    expect(s.mode & 0o777).toBe(0o600);
  });

  test("re-run: keeps current values when user presses Enter (empty input)", async () => {
    const configPath = join(configHome, "forecast", "config.json");
    await mkdir(join(configHome, "forecast"), { recursive: true });
    const existing: ForecastConfig = {
      version: "v1",
      jiraBaseUrl: "https://old.atlassian.net",
      jiraEmail: "old@acme.com",
      jiraToken: "old-token",
    };
    await writeFile(configPath, JSON.stringify(existing), { mode: 0o600 });

    const prompter = mockPrompter({
      "base url": "",
      email: "",
      token: "",
    });

    await runSetup(prompter, { XDG_CONFIG_HOME: configHome }, log);

    const raw = await readFile(configPath, "utf-8");
    const config: ForecastConfig = JSON.parse(raw);
    expect(config.jiraBaseUrl).toBe("https://old.atlassian.net");
    expect(config.jiraEmail).toBe("old@acme.com");
    expect(config.jiraToken).toBe("old-token");
  });

  test("re-run: replaces values when user types new input", async () => {
    const configPath = join(configHome, "forecast", "config.json");
    await mkdir(join(configHome, "forecast"), { recursive: true });
    const existing: ForecastConfig = {
      version: "v1",
      jiraBaseUrl: "https://old.atlassian.net",
      jiraEmail: "old@acme.com",
      jiraToken: "old-token",
    };
    await writeFile(configPath, JSON.stringify(existing), { mode: 0o600 });

    const prompter = mockPrompter({
      "base url": "https://new.atlassian.net",
      email: "new@acme.com",
      token: "new-token",
    });

    await runSetup(prompter, { XDG_CONFIG_HOME: configHome }, log);

    const raw = await readFile(configPath, "utf-8");
    const config: ForecastConfig = JSON.parse(raw);
    expect(config.jiraBaseUrl).toBe("https://new.atlassian.net");
    expect(config.jiraEmail).toBe("new@acme.com");
    expect(config.jiraToken).toBe("new-token");
  });

  test("warns when existing file has wider permissions", async () => {
    const configPath = join(configHome, "forecast", "config.json");
    await mkdir(join(configHome, "forecast"), { recursive: true });
    const existing: ForecastConfig = {
      version: "v1",
      jiraBaseUrl: "https://old.atlassian.net",
      jiraEmail: "old@acme.com",
      jiraToken: "old-token",
    };
    await writeFile(configPath, JSON.stringify(existing), { mode: 0o644 });

    const prompter = mockPrompter({
      "base url": "",
      email: "",
      token: "",
    });

    await runSetup(prompter, { XDG_CONFIG_HOME: configHome }, log);

    expect(logs.some((l) => l.includes("wider than 0600"))).toBe(true);

    const s = await stat(configPath);
    expect(s.mode & 0o777).toBe(0o600);
  });

  test("prints config path and mode after write", async () => {
    const prompter = mockPrompter({
      "base url": "https://acme.atlassian.net",
      email: "alice@acme.com",
      token: "secret-token",
    });

    await runSetup(prompter, { XDG_CONFIG_HOME: configHome }, log);

    const configPath = join(configHome, "forecast", "config.json");
    expect(logs.some((l) => l.includes(configPath) && l.includes("0600"))).toBe(true);
  });
});
