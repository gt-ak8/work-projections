#!/usr/bin/env node
import { Command } from "commander"
import { readSnapshot } from "./sources/snapshot/snapshot.ts"
import { runForecast, type ForecastSource } from "./run-forecast.ts"
import { parseRunOptions } from "./cli/parse-options.ts"

const program = new Command()

program
  .name("forecast")
  .description("Work projection CLI — estimate when a body of work will be done")
  .version("0.1.0")

program
  .command("run")
  .description("Run a projection from a snapshot or source")
  .requiredOption("--snapshot <path>", "path to a snapshot JSON file")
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
  .action(async (rawOpts) => {
    try {
      const opts = parseRunOptions(rawOpts)

      const source: ForecastSource = {
        async fetch() {
          return readSnapshot(opts.snapshotPath)
        },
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

program.parse()
