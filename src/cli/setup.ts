import * as readline from "node:readline";
import { type ForecastConfig, checkConfigPermissions, readConfig, resolveConfigPath, writeConfig } from "../config/config.ts";

export type Prompter = {
  prompt(question: string, defaultValue: string): Promise<string>;
  promptSecret(question: string): Promise<string>;
};

export function createTtyPrompter(input: NodeJS.ReadableStream = process.stdin, output: NodeJS.WritableStream = process.stderr): Prompter {
  return {
    prompt(question: string, defaultValue: string): Promise<string> {
      const rl = readline.createInterface({ input, output });
      const suffix = defaultValue ? ` [${defaultValue}]` : "";
      return new Promise((resolve) => {
        rl.question(`${question}${suffix}: `, (answer) => {
          rl.close();
          resolve(answer.trim() || defaultValue);
        });
      });
    },
    promptSecret(question: string): Promise<string> {
      return new Promise((resolve) => {
        output.write(`${question}: `);
        const stdin = input as NodeJS.ReadStream;
        const isTty = stdin === process.stdin && stdin.isTTY;
        if (isTty) stdin.setRawMode(true);
        // The previous prompt's rl.close() paused stdin; data listeners do
        // not auto-resume after an explicit pause, so resume here.
        stdin.resume();
        let secret = "";
        const onData = (chunk: Buffer) => {
          for (const ch of chunk.toString()) {
            if (ch === "\r" || ch === "\n") {
              if (isTty) stdin.setRawMode(false);
              stdin.removeListener("data", onData);
              // Pause so a flowing stdin doesn't keep the event loop alive
              // after this is the final prompt.
              stdin.pause();
              output.write("\n");
              resolve(secret.trim());
              return;
            }
            if (ch === "\x7f" || ch === "\b") {
              secret = secret.slice(0, -1);
            } else if (ch >= " ") {
              secret += ch;
            }
          }
        };
        stdin.on("data", onData);
      });
    },
  };
}

export async function runSetup(prompter: Prompter, env: { XDG_CONFIG_HOME?: string; HOME?: string }, log: (msg: string) => void = (msg) => process.stderr.write(`${msg}\n`)): Promise<void> {
  const configPath = resolveConfigPath(env.XDG_CONFIG_HOME, env.HOME);

  const existing = await readConfig(configPath).catch(() => null);

  const hasWiderPerms = await checkConfigPermissions(configPath);
  if (hasWiderPerms) {
    log(`Warning: ${configPath} has permissions wider than 0600. Will rewrite with correct permissions.`);
  }

  const jiraBaseUrl = await prompter.prompt("Jira base URL", existing?.jiraBaseUrl ?? "");
  const jiraCloudId = await prompter.prompt(
    "Jira Cloud ID (optional — only needed if your Jira credential is scope-restricted; find yours at <base-url>/_edge/tenant_info)",
    existing?.jiraCloudId ?? "",
  );
  const jiraEmail = await prompter.prompt("Jira email", existing?.jiraEmail ?? "");
  const jiraToken = await prompter.promptSecret("Jira API token");

  const config: ForecastConfig = {
    version: "v1",
    jiraBaseUrl,
    ...(jiraCloudId ? { jiraCloudId } : {}),
    jiraEmail,
    jiraToken: jiraToken || existing?.jiraToken || "",
  };

  await writeConfig(configPath, config);

  log(`Config written to ${configPath} (mode 0600)`);
}
