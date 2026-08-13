#!/usr/bin/env node
import { Command } from "commander";
import { parseRunOptions } from "./cli/parse-options.ts";
import { createTtyPrompter, runSetup } from "./cli/setup.ts";
import { openViewer } from "./cli/view.ts";
import { readConfig, resolveConfigPath } from "./config/config.ts";
import { type ForecastSource, runForecast } from "./run-forecast.ts";
import { JiraEpicSource } from "./sources/jira/epic.ts";
import { readSnapshot } from "./sources/snapshot/snapshot.ts";

const program = new Command();

program.name("forecast").description("Work projection CLI — estimate when a body of work will be done").version("0.1.0");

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
  .option("--jira-cloud-id <id>", "Jira Cloud ID (optional; needed only for API tokens with scopes — find yours at <base-url>/_edge/tenant_info)")
  .option("--jira-email <email>", "Jira account email")
  .option("--jira-token <token>", "Jira API token")
  .option("--effort-field-id <id>", "Jira custom field ID for effort/story points")
  .option("--dry-run", "print resolved options and exit without running")
  .action(async (rawOpts) => {
    try {
      const configPath = resolveConfigPath(process.env.XDG_CONFIG_HOME, process.env.HOME);
      const config = await readConfig(configPath);
      const opts = parseRunOptions(rawOpts, process.env, config);

      if (opts.dryRun) {
        const summary = {
          source:
            opts.source.kind === "snapshot"
              ? { kind: opts.source.kind, path: opts.source.path }
              : { kind: opts.source.kind, epicKey: opts.source.epicKey, baseUrl: opts.source.jiraConfig.baseUrl, cloudId: opts.source.jiraConfig.cloudId },
          displayWindow: {
            start: opts.displayWindow.start.toISOString().slice(0, 10),
            end: opts.displayWindow.end.toISOString().slice(0, 10),
          },
          observationWindow: {
            start: opts.observationWindow.start.toISOString().slice(0, 10),
            end: opts.observationWindow.end.toISOString().slice(0, 10),
          },
          defaultEffort: opts.defaultEffort,
          filters: opts.filters,
          outDir: opts.outDir ?? "./projections",
          label: opts.label,
        };
        process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
        return;
      }

      const src = opts.source;
      let source: ForecastSource;
      if (src.kind === "snapshot") {
        source = { fetch: () => readSnapshot(src.path) };
      } else {
        source = JiraEpicSource(src.epicKey, src.jiraConfig);
      }

      const result = await runForecast({
        source,
        displayWindow: opts.displayWindow,
        observationWindow: opts.observationWindow,
        defaultEffort: opts.defaultEffort,
        filters: opts.filters,
        outDir: opts.outDir,
        label: opts.label,
      });

      process.stdout.write(`${result.runDir}\n`);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`Error: ${message}\n`);
      process.exitCode = 1;
    }
  });

program
  .command("setup")
  .description("Interactively configure Jira credentials")
  .action(async () => {
    try {
      const prompter = createTtyPrompter();
      await runSetup(
        prompter,
        {
          XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
          HOME: process.env.HOME,
        },
        (msg) => process.stderr.write(`${msg}\n`),
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`Error: ${message}\n`);
      process.exitCode = 1;
    }
  });

program
  .command("view <run-dir>")
  .description("Open a run's viewer.html in the default browser")
  .action(async (runDir: string) => {
    try {
      await openViewer(runDir);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`Error: ${message}\n`);
      process.exitCode = 1;
    }
  });

program.parse();
