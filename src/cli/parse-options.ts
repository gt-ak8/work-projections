import type { DeclarativeFilter } from "../classifier/index.ts";
import type { ForecastConfig } from "../config/config.ts";
import type { DateWindow } from "../engine/types.ts";
import { DEFAULT_EFFORT_FIELD_ID, type JiraEpicConfig } from "../sources/jira/index.ts";

export type SnapshotSourceOption = { kind: "snapshot"; path: string };
export type EpicSourceOption = {
  kind: "epic";
  epicKey: string;
  jiraConfig: JiraEpicConfig;
};
export type SourceOption = SnapshotSourceOption | EpicSourceOption;

export type ParsedRunOptions = {
  source: SourceOption;
  displayWindow: DateWindow;
  observationWindow: DateWindow;
  defaultEffort: number;
  filters: DeclarativeFilter[];
  outDir?: string;
  label?: string;
  dryRun: boolean;
};

type RawRunOptions = {
  snapshot?: string;
  epic?: string;
  jiraBaseUrl?: string;
  jiraCloudId?: string;
  jiraEmail?: string;
  jiraToken?: string;
  effortFieldId?: string;
  start: string;
  end: string;
  observationStart?: string;
  observationEnd?: string;
  defaultEffort?: string;
  excludeLabel?: string[];
  excludeType?: string[];
  excludeStatus?: string[];
  out?: string;
  label?: string;
  dryRun?: boolean;
};

function parseDate(value: string, name: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ${name} date: "${value}"`);
  }
  return date;
}

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function resolveAuth(flag: string | undefined, envVar: string | undefined, configVal: string | undefined, name: string, envName: string): string {
  const value = flag ?? envVar ?? configVal;
  if (!value) {
    throw new Error(`Missing Jira auth: run \`forecast setup\` to save credentials in the config file, provide --${name}, or set ${envName} environment variable`);
  }
  return value;
}

function parseSource(raw: RawRunOptions, env: Record<string, string | undefined>, config?: ForecastConfig | null): SourceOption {
  if (raw.snapshot && raw.epic) {
    throw new Error("--snapshot and --epic are mutually exclusive");
  }

  if (!raw.snapshot && !raw.epic) {
    throw new Error("One source is required: provide --snapshot <path> or --epic <key>");
  }

  if (raw.snapshot) {
    return { kind: "snapshot", path: raw.snapshot };
  }

  const baseUrl = resolveAuth(raw.jiraBaseUrl, env.JIRA_BASE_URL, config?.jiraBaseUrl, "jira-base-url", "JIRA_BASE_URL");
  const cloudId = raw.jiraCloudId ?? env.JIRA_CLOUD_ID ?? config?.jiraCloudId;
  const email = resolveAuth(raw.jiraEmail, env.JIRA_EMAIL, config?.jiraEmail, "jira-email", "JIRA_EMAIL");
  const token = resolveAuth(raw.jiraToken, env.JIRA_TOKEN, config?.jiraToken, "jira-token", "JIRA_TOKEN");

  return {
    kind: "epic",
    epicKey: raw.epic as string,
    jiraConfig: {
      baseUrl,
      ...(cloudId ? { cloudId } : {}),
      email,
      token,
      effortFieldId: raw.effortFieldId ?? DEFAULT_EFFORT_FIELD_ID,
    },
  };
}

export function parseRunOptions(raw: RawRunOptions, env: Record<string, string | undefined> = {}, config?: ForecastConfig | null): ParsedRunOptions {
  const source = parseSource(raw, env, config);

  const start = parseDate(raw.start, "start");
  const end = parseDate(raw.end, "end");

  const observationEnd = raw.observationEnd ? parseDate(raw.observationEnd, "observation-end") : todayUtc();

  let observationStart: Date;
  if (raw.observationStart) {
    observationStart = parseDate(raw.observationStart, "observation-start");
  } else {
    observationStart = new Date(observationEnd);
    observationStart.setUTCDate(observationStart.getUTCDate() - 21);
  }

  const defaultEffort = raw.defaultEffort ? Number(raw.defaultEffort) : 1;

  const filters: DeclarativeFilter[] = [];
  if (raw.excludeLabel?.length) {
    filters.push({ kind: "label", values: raw.excludeLabel });
  }
  if (raw.excludeType?.length) {
    filters.push({ kind: "type", values: raw.excludeType });
  }
  if (raw.excludeStatus?.length) {
    filters.push({ kind: "status", values: raw.excludeStatus });
  }

  return {
    source,
    displayWindow: { start, end },
    observationWindow: { start: observationStart, end: observationEnd },
    defaultEffort,
    filters,
    outDir: raw.out,
    label: raw.label,
    dryRun: raw.dryRun === true,
  };
}
