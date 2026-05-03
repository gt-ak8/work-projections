import type { DateWindow } from "../engine/types.ts"
import type { DeclarativeFilter } from "../classifier/index.ts"

export type ParsedRunOptions = {
  snapshotPath: string
  displayWindow: DateWindow
  observationWindow: DateWindow
  defaultEffort: number
  filters: DeclarativeFilter[]
  outDir?: string
  label?: string
}

type RawRunOptions = {
  snapshot: string
  start: string
  end: string
  observationStart?: string
  observationEnd?: string
  defaultEffort?: string
  excludeLabel?: string[]
  excludeType?: string[]
  excludeStatus?: string[]
  out?: string
  label?: string
}

function parseDate(value: string, name: string): Date {
  const date = new Date(value + "T00:00:00.000Z")
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid ${name} date: "${value}"`)
  }
  return date
}

function todayUtc(): Date {
  const now = new Date()
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

export function parseRunOptions(raw: RawRunOptions): ParsedRunOptions {
  const start = parseDate(raw.start, "start")
  const end = parseDate(raw.end, "end")

  let observationEnd: Date
  if (raw.observationEnd) {
    observationEnd = parseDate(raw.observationEnd, "observation-end")
  } else {
    observationEnd = todayUtc()
  }

  let observationStart: Date
  if (raw.observationStart) {
    observationStart = parseDate(raw.observationStart, "observation-start")
  } else {
    observationStart = new Date(observationEnd)
    observationStart.setUTCDate(observationStart.getUTCDate() - 14)
  }

  const defaultEffort = raw.defaultEffort ? Number(raw.defaultEffort) : 1

  const filters: DeclarativeFilter[] = []
  if (raw.excludeLabel?.length) {
    filters.push({ kind: "label", values: raw.excludeLabel })
  }
  if (raw.excludeType?.length) {
    filters.push({ kind: "type", values: raw.excludeType })
  }
  if (raw.excludeStatus?.length) {
    filters.push({ kind: "status", values: raw.excludeStatus })
  }

  return {
    snapshotPath: raw.snapshot,
    displayWindow: { start, end },
    observationWindow: { start: observationStart, end: observationEnd },
    defaultEffort,
    filters,
    outDir: raw.out,
    label: raw.label,
  }
}
