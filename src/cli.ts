#!/usr/bin/env node
import { Command } from "commander"
import { readSnapshot } from "./sources/snapshot/snapshot.ts"
import { runForecast, type ForecastSource } from "./run-forecast.ts"
import { parseRunOptions } from "./cli/parse-options.ts"
import { JiraEpicSource } from "./sources/jira/epic.ts"
import { readConfig, resolveConfigPath } from "./config/config.ts"
import { runSetup, createTtyPrompter } from "./cli/setup.ts"

const program = new Command()

program
  .name("forecast")
  .description("Work projection CLI — estimate when a body of work will be done")
  .version("0.1.0")

program
  .command("run")
  .description("Run a projection from a snapshot or source")
  .option("--snapshot <path>", "path to a snapshot JSON file")
  .option("--epic <key>", "Jira epic key (e.g. PROJ-42)")
  .requiredOption("--start <date>", "display window start date (YYYY-MM-DD)")
  .requiredOption("--end <date>", "display window end date (YYYY-MM-DD)")
  .option("--observation-start <date>", "observation window start date (YYYY-MM-DD)")
  .option("--observation-end <date>", "observation window end date (YYYY-MM-DD)")
  .option("--default-effort <n>", "default effort for items without story points", "1")
  .option("--exclude-label <label...>", "exclude items with these labels (repeatable)")
  .option("--exclude-type <type...>", "exclude items of these types (repeatable)")
  .option("--exclude-status <status...>", "exclude items with these statuses (repeatable)")
  .option("--out <dir>", "output directory for run artifacts")
  .option("--label <label>", "human-readable label for the run directory")
  .option("--jira-base-url <url>", "Jira instance base URL")
  .option("--jira-email <email>", "Jira account email")
  .option("--jira-token <token>", "Jira API token")
  .option("--effort-field-id <id>", "Jira custom field ID for effort/story points")
  .action(async (rawOpts) => {
    try {
      const configPath = resolveConfigPath(
        process.env.XDG_CONFIG_HOME,
        process.env.HOME,
      )
      const config = await readConfig(configPath)
      const opts = parseRunOptions(rawOpts, process.env, config)

      const src = opts.source
      let source: ForecastSource
      if (src.kind === "snapshot") {
        source = { fetch: () => readSnapshot(src.path) }
      } else {
        source = JiraEpicSource(src.epicKey, src.jiraConfig)
      }

      const result = await runForecast({
        source,
        displayWindow: opts.displayWindow,
        observationWindow: opts.observationWindow,
        defaultEffort: opts.defaultEffort,
        filters: opts.filters,
        outDir: opts.outDir,
        label: opts.label,
      })

      process.stdout.write(result.runDir + "\n")
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error)
      process.stderr.write(`Error: ${message}\n`)
      process.exitCode = 1
    }
  })

program
  .command("setup")
  .description("Interactively configure Jira credentials")
  .action(async () => {
    try {
      const prompter = createTtyPrompter()
      await runSetup(
        prompter,
        {
          XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
          HOME: process.env.HOME,
        },
        (msg) => process.stderr.write(msg + "\n"),
      )
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error)
      process.stderr.write(`Error: ${message}\n`)
      process.exitCode = 1
    }
  })

program.parse()
