import * as readline from "node:readline"
import {
  readConfig,
  writeConfig,
  checkConfigPermissions,
  resolveConfigPath,
  type ForecastConfig,
} from "../config/config.ts"

export type Prompter = {
  prompt(question: string, defaultValue: string): Promise<string>
  promptSecret(question: string): Promise<string>
}

export function createTtyPrompter(
  input: NodeJS.ReadableStream = process.stdin,
  output: NodeJS.WritableStream = process.stderr,
): Prompter {
  return {
    prompt(question: string, defaultValue: string): Promise<string> {
      const rl = readline.createInterface({ input, output })
      const suffix = defaultValue ? ` [${defaultValue}]` : ""
      return new Promise((resolve) => {
        rl.question(`${question}${suffix}: `, (answer) => {
          rl.close()
          resolve(answer.trim() || defaultValue)
        })
      })
    },
    promptSecret(question: string): Promise<string> {
      return new Promise((resolve) => {
        output.write(`${question}: `)
        const rl = readline.createInterface({ input, terminal: false })
        if (input === process.stdin && process.stdin.isTTY) {
          process.stdin.setRawMode?.(true)
        }
        let secret = ""
        const onData = (chunk: Buffer) => {
          const str = chunk.toString()
          for (const ch of str) {
            if (ch === "\r" || ch === "\n") {
              if (input === process.stdin && process.stdin.isTTY) {
                process.stdin.setRawMode?.(false)
              }
              input.removeListener("data", onData)
              output.write("\n")
              rl.close()
              resolve(secret.trim())
              return
            } else if (ch === "\x7f" || ch === "\b") {
              secret = secret.slice(0, -1)
            } else if (ch >= " ") {
              secret += ch
            }
          }
        }
        input.on("data", onData)
      })
    },
  }
}

export async function runSetup(
  prompter: Prompter,
  env: { XDG_CONFIG_HOME?: string; HOME?: string },
  log: (msg: string) => void = (msg) => process.stderr.write(msg + "\n"),
): Promise<void> {
  const configPath = resolveConfigPath(env.XDG_CONFIG_HOME, env.HOME)

  const existing = await readConfig(configPath).catch(() => null)

  const hasWiderPerms = await checkConfigPermissions(configPath)
  if (hasWiderPerms) {
    log(
      `Warning: ${configPath} has permissions wider than 0600. Will rewrite with correct permissions.`,
    )
  }

  const jiraBaseUrl = await prompter.prompt(
    "Jira base URL",
    existing?.jiraBaseUrl ?? "",
  )
  const jiraEmail = await prompter.prompt(
    "Jira email",
    existing?.jiraEmail ?? "",
  )
  const jiraToken = await prompter.promptSecret("Jira API token")

  const config: ForecastConfig = {
    version: "v1",
    jiraBaseUrl,
    jiraEmail,
    jiraToken: jiraToken || existing?.jiraToken || "",
  }

  await writeConfig(configPath, config)

  log(`Config written to ${configPath} (mode 0600)`)
}
