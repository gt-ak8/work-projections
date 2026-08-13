import { chmod, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type ForecastConfig = {
  version: "v1";
  jiraBaseUrl: string;
  jiraCloudId?: string;
  jiraEmail: string;
  jiraToken: string;
};

export function resolveConfigPath(xdgConfigHome?: string, homeDir?: string): string {
  const base = xdgConfigHome ?? join(homeDir ?? "", ".config");
  return join(base, "forecast", "config.json");
}

export async function writeConfig(configPath: string, config: ForecastConfig): Promise<void> {
  await mkdir(dirname(configPath), { recursive: true });
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, {
    mode: 0o600,
  });
  await chmod(configPath, 0o600);
}

export async function readConfig(configPath: string): Promise<ForecastConfig | null> {
  let raw: string;
  try {
    raw = await readFile(configPath, "utf-8");
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Failed to parse config at ${configPath}: invalid JSON`);
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`Invalid config at ${configPath}: expected an object`);
  }

  const obj = parsed as Record<string, unknown>;

  if (obj.version !== "v1") {
    throw new Error(`Unsupported config version "${obj.version}" at ${configPath}. Expected "v1".`);
  }

  if (typeof obj.jiraBaseUrl !== "string" || typeof obj.jiraEmail !== "string" || typeof obj.jiraToken !== "string") {
    throw new Error(`Invalid config at ${configPath}: missing required fields (jiraBaseUrl, jiraEmail, jiraToken)`);
  }

  if (obj.jiraCloudId !== undefined && typeof obj.jiraCloudId !== "string") {
    throw new Error(`Invalid config at ${configPath}: jiraCloudId must be a string`);
  }

  return {
    version: "v1",
    jiraBaseUrl: obj.jiraBaseUrl,
    ...(obj.jiraCloudId !== undefined ? { jiraCloudId: obj.jiraCloudId } : {}),
    jiraEmail: obj.jiraEmail,
    jiraToken: obj.jiraToken,
  };
}

export async function checkConfigPermissions(configPath: string): Promise<boolean> {
  try {
    const s = await stat(configPath);
    const mode = s.mode & 0o777;
    return mode !== 0o600;
  } catch {
    return false;
  }
}
