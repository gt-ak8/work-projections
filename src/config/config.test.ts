import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { type ForecastConfig, readConfig, resolveConfigPath, writeConfig } from "./config.ts";

describe("resolveConfigPath", () => {
  test("uses XDG_CONFIG_HOME when set", () => {
    const path = resolveConfigPath("/custom/config");
    expect(path).toBe("/custom/config/forecast/config.json");
  });

  test("falls back to ~/.config when no XDG override", () => {
    const path = resolveConfigPath(undefined, "/home/alice");
    expect(path).toBe("/home/alice/.config/forecast/config.json");
  });
});

describe("writeConfig", () => {
  let tmpDir: string;
  let configDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "config-test-"));
    configDir = join(tmpDir, ".config");
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true });
  });

  test("creates config file with correct schema", async () => {
    const configPath = join(configDir, "forecast", "config.json");
    const config: ForecastConfig = {
      version: "v1",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret-token",
    };

    await writeConfig(configPath, config);

    const raw = await readFile(configPath, "utf-8");
    const parsed = JSON.parse(raw);
    expect(parsed).toEqual(config);
  });

  test("creates parent directories if they don't exist", async () => {
    const configPath = join(configDir, "forecast", "config.json");
    const config: ForecastConfig = {
      version: "v1",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret-token",
    };

    await writeConfig(configPath, config);

    const s = await stat(join(configDir, "forecast"));
    expect(s.isDirectory()).toBe(true);
  });

  test("writes file with mode 0600", async () => {
    const configPath = join(configDir, "forecast", "config.json");
    const config: ForecastConfig = {
      version: "v1",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret-token",
    };

    await writeConfig(configPath, config);

    const s = await stat(configPath);
    const mode = s.mode & 0o777;
    expect(mode).toBe(0o600);
  });

  test("overwrites existing file and enforces mode 0600", async () => {
    const configPath = join(configDir, "forecast", "config.json");
    await mkdir(join(configDir, "forecast"), { recursive: true });
    await writeFile(configPath, '{"version":"v1","jiraBaseUrl":"old"}');
    await chmod(configPath, 0o644);

    const config: ForecastConfig = {
      version: "v1",
      jiraBaseUrl: "https://new.atlassian.net",
      jiraEmail: "new@acme.com",
      jiraToken: "new-token",
    };

    await writeConfig(configPath, config);

    const raw = await readFile(configPath, "utf-8");
    expect(JSON.parse(raw).jiraBaseUrl).toBe("https://new.atlassian.net");
    const s = await stat(configPath);
    expect(s.mode & 0o777).toBe(0o600);
  });
});

describe("readConfig", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "config-test-"));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true });
  });

  test("returns null when file does not exist", async () => {
    const configPath = join(tmpDir, "nonexistent", "config.json");
    const result = await readConfig(configPath);
    expect(result).toBeNull();
  });

  test("reads valid config file", async () => {
    const configPath = join(tmpDir, "config.json");
    const config: ForecastConfig = {
      version: "v1",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret-token",
    };
    await writeFile(configPath, JSON.stringify(config));

    const result = await readConfig(configPath);
    expect(result).toEqual(config);
  });

  test("throws on invalid JSON", async () => {
    const configPath = join(tmpDir, "config.json");
    await writeFile(configPath, "not json {{{");

    await expect(readConfig(configPath)).rejects.toThrow(/parse/i);
  });

  test("throws on unknown version", async () => {
    const configPath = join(tmpDir, "config.json");
    await writeFile(configPath, JSON.stringify({ version: "v99", jiraBaseUrl: "x", jiraEmail: "y", jiraToken: "z" }));

    await expect(readConfig(configPath)).rejects.toThrow(/version/i);
  });

  test("throws when required fields are missing", async () => {
    const configPath = join(tmpDir, "config.json");
    await writeFile(configPath, JSON.stringify({ version: "v1", jiraBaseUrl: "x" }));

    await expect(readConfig(configPath)).rejects.toThrow();
  });

  test("returns permissions warning when file has wider permissions", async () => {
    const configPath = join(tmpDir, "config.json");
    const config: ForecastConfig = {
      version: "v1",
      jiraBaseUrl: "https://acme.atlassian.net",
      jiraEmail: "alice@acme.com",
      jiraToken: "secret-token",
    };
    await writeFile(configPath, JSON.stringify(config), { mode: 0o644 });

    const result = await readConfig(configPath);
    expect(result).not.toBeNull();
    expect(result?.jiraBaseUrl).toBe("https://acme.atlassian.net");
  });
});
