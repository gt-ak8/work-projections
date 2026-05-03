import type {
  WorkItem,
  DateWindow,
  DayPoint,
  RegressionDayPoint,
  Intersection,
  ProjectionResult,
} from "./types.ts"
import { ols } from "./ols.ts"

const MS_PER_DAY = 1000 * 60 * 60 * 24

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY)
}

function dayOffset(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY)
}

function eachDay(window: DateWindow): Date[] {
  const days: Date[] = []
  const totalDays = dayOffset(window.start, window.end)
  for (let i = 0; i <= totalDays; i++) {
    days.push(addDays(window.start, i))
  }
  return days
}

function effectiveEffort(item: WorkItem, defaultEffort: number): number {
  return item.effort ?? defaultEffort
}

export function computeProjection(
  items: WorkItem[],
  displayWindow: DateWindow,
  observationWindow: DateWindow,
  defaultEffort: number,
): ProjectionResult {
  const relevant = items.filter(
    (it) => it.createdAt.getTime() <= displayWindow.end.getTime()
  )

  if (relevant.length === 0) {
    throw new Error("No items within the display window")
  }

  const observationDays = dayOffset(observationWindow.start, observationWindow.end) + 1
  if (observationDays < 2) {
    throw new Error("Observation window must contain at least 2 days")
  }

  const displayDays = eachDay(displayWindow)

  const series: DayPoint[] = displayDays.map((date) => {
    const dateMs = date.getTime()
    let doneEffort = 0
    let totalEffort = 0

    for (const it of relevant) {
      const eff = effectiveEffort(it, defaultEffort)
      if (it.createdAt.getTime() <= dateMs) {
        totalEffort += eff
      }
      if (it.resolvedAt && it.resolvedAt.getTime() <= dateMs) {
        doneEffort += eff
      }
    }

    return { date, doneEffort, totalEffort, todoEffort: totalEffort - doneEffort }
  })

  const obsStartOffset = dayOffset(displayWindow.start, observationWindow.start)
  const obsEndOffset = dayOffset(displayWindow.start, observationWindow.end)

  const donePoints: { x: number; y: number }[] = []
  const totalPoints: { x: number; y: number }[] = []

  for (let i = obsStartOffset; i <= obsEndOffset; i++) {
    const dayPoint = series[i]
    if (!dayPoint) continue
    const x = i - obsStartOffset
    donePoints.push({ x, y: dayPoint.doneEffort })
    totalPoints.push({ x, y: dayPoint.totalEffort })
  }

  const doneReg = ols(donePoints)
  const totalReg = ols(totalPoints)

  const regressionSeries: RegressionDayPoint[] = displayDays.map((date) => {
    const x = dayOffset(observationWindow.start, date)
    return {
      date,
      doneTrend: doneReg.intercept + doneReg.slope * x,
      totalTrend: totalReg.intercept + totalReg.slope * x,
    }
  })

  let intersection: Intersection | null = null

  const slopeDiff = doneReg.slope - totalReg.slope
  if (slopeDiff > 0) {
    const xIntersect = (totalReg.intercept - doneReg.intercept) / slopeDiff
    const intersectionDate = addDays(observationWindow.start, Math.round(xIntersect))
    const intersectionEffort = doneReg.intercept + doneReg.slope * xIntersect

    const flags: string[] = []

    if (intersectionDate.getTime() < observationWindow.end.getTime()) {
      flags.push("intersection_in_past")
    }

    if (intersectionDate.getTime() > displayWindow.end.getTime()) {
      flags.push("intersection_out_of_view")
    }

    intersection = { date: intersectionDate, effort: intersectionEffort, flags }
  }

  return {
    series,
    regressions: {
      done: doneReg,
      total: totalReg,
      series: regressionSeries,
    },
    intersection,
  }
}
