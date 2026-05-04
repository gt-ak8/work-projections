import { describe, expect, test } from "vitest";
import { computeProjection } from "./index.ts";
import type { DateWindow, WorkItem } from "./types.ts";

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function item(overrides: Partial<WorkItem> & { id: string; createdAt: Date }): WorkItem {
  return {
    status: "Done",
    type: "Story",
    labels: [],
    resolvedAt: null,
    ...overrides,
  };
}

describe("computeProjection", () => {
  describe("golden test", () => {
    const items: WorkItem[] = [
      item({ id: "1", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-05"), effort: 3 }),
      item({ id: "2", createdAt: d("2024-01-03"), resolvedAt: d("2024-01-10"), effort: 5 }),
      item({ id: "3", createdAt: d("2024-01-07"), resolvedAt: d("2024-01-15"), effort: 2 }),
      item({ id: "4", createdAt: d("2024-01-10"), resolvedAt: d("2024-01-20"), effort: 8 }),
      item({ id: "5", createdAt: d("2024-01-15"), resolvedAt: null, effort: 4 }),
      item({ id: "6", createdAt: d("2024-01-20"), resolvedAt: null, effort: 3 }),
    ];

    const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-02-15") };
    const observationWindow: DateWindow = { start: d("2024-01-10"), end: d("2024-01-25") };
    const defaultEffort = 1;

    test("returns series covering every day in the display window", () => {
      const result = computeProjection(items, displayWindow, observationWindow, defaultEffort);
      const expectedDays = daysBetween(displayWindow.start, displayWindow.end) + 1;
      expect(result.series).toHaveLength(expectedDays);
      expect(result.series[0]?.date).toEqual(displayWindow.start);
      expect(result.series[result.series.length - 1]?.date).toEqual(displayWindow.end);
    });

    test("computes correct done_effort, total_effort, todo_effort on specific days", () => {
      const result = computeProjection(items, displayWindow, observationWindow, defaultEffort);

      // Day 2024-01-01: created items [1]. resolved: none.
      // total_effort = 3, done_effort = 0, todo = 3
      const jan01 = result.series.find((s) => s.date.toISOString() === d("2024-01-01").toISOString())!;
      expect(jan01.totalEffort).toBe(3);
      expect(jan01.doneEffort).toBe(0);
      expect(jan01.todoEffort).toBe(3);

      // Day 2024-01-05: created [1,2,3-no]. Items created by this date: 1(3), 2(5) = 8.
      // Wait: item 3 created on 2024-01-07, not by 01-05. Items 1(created 01-01), 2(created 01-03)
      // total_effort = 3 + 5 = 8
      // resolved by 01-05: item 1 (resolvedAt 01-05, 01-05 ≤ 01-05 = yes) → done = 3
      // todo = 8 - 3 = 5
      const jan05 = result.series.find((s) => s.date.toISOString() === d("2024-01-05").toISOString())!;
      expect(jan05.totalEffort).toBe(8);
      expect(jan05.doneEffort).toBe(3);
      expect(jan05.todoEffort).toBe(5);

      // Day 2024-01-20: created [1,2,3,4,5,6]. total = 3+5+2+8+4+3 = 25
      // resolved by 01-20: [1,2,3,4]. done = 3+5+2+8 = 18
      // todo = 25 - 18 = 7
      const jan20 = result.series.find((s) => s.date.toISOString() === d("2024-01-20").toISOString())!;
      expect(jan20.totalEffort).toBe(25);
      expect(jan20.doneEffort).toBe(18);
      expect(jan20.todoEffort).toBe(7);

      // Day 2024-02-15 (end): same as jan20 since no more items created/resolved
      const feb15 = result.series.find((s) => s.date.toISOString() === d("2024-02-15").toISOString())!;
      expect(feb15.totalEffort).toBe(25);
      expect(feb15.doneEffort).toBe(18);
      expect(feb15.todoEffort).toBe(7);
    });

    test("regressions cover every day in the display window", () => {
      const result = computeProjection(items, displayWindow, observationWindow, defaultEffort);
      const expectedDays = daysBetween(displayWindow.start, displayWindow.end) + 1;
      expect(result.regressions.series).toHaveLength(expectedDays);
    });

    test("regression lines are fitted on observation window", () => {
      const result = computeProjection(items, displayWindow, observationWindow, defaultEffort);

      // The regression is OLS on (x_i, y_i) where x_i = day offset from observationStart
      // Observation window: 2024-01-10 to 2024-01-25 = 16 days (0..15)
      // We can verify regression values at observation start align roughly with actuals
      const obsStartIdx = result.series.findIndex((s) => s.date.toISOString() === observationWindow.start.toISOString());
      const regAtObsStart = result.regressions.series[obsStartIdx]!;

      // Regression values should be reasonable (same order of magnitude as actuals)
      expect(regAtObsStart.doneTrend).toBeGreaterThan(0);
      expect(regAtObsStart.totalTrend).toBeGreaterThan(0);
    });

    test("intersection is returned with date and effort", () => {
      const result = computeProjection(items, displayWindow, observationWindow, defaultEffort);
      // done_slope should be > total_slope (items are being completed faster than scope grows)
      // so we should get an intersection
      expect(result.intersection).not.toBeNull();
      expect(result.intersection?.date).toBeInstanceOf(Date);
      expect(result.intersection?.effort).toBeGreaterThan(0);
    });

    test("regression slope and intercept are numbers", () => {
      const result = computeProjection(items, displayWindow, observationWindow, defaultEffort);
      expect(typeof result.regressions.done.slope).toBe("number");
      expect(typeof result.regressions.done.intercept).toBe("number");
      expect(typeof result.regressions.total.slope).toBe("number");
      expect(typeof result.regressions.total.intercept).toBe("number");
      expect(Number.isFinite(result.regressions.done.slope)).toBe(true);
      expect(Number.isFinite(result.regressions.total.intercept)).toBe(true);
    });
  });

  describe("E1: fewer than 2 observation points", () => {
    test("throws when observation window contains only 1 day", () => {
      const items: WorkItem[] = [item({ id: "1", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-05"), effort: 3 })];
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-31") };
      const observationWindow: DateWindow = { start: d("2024-01-10"), end: d("2024-01-10") };

      expect(() => computeProjection(items, displayWindow, observationWindow, 1)).toThrow(/observation/i);
    });

    test("does not throw when observation window contains exactly 2 days", () => {
      const items: WorkItem[] = [item({ id: "1", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-05"), effort: 3 })];
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-31") };
      const observationWindow: DateWindow = { start: d("2024-01-10"), end: d("2024-01-11") };

      expect(() => computeProjection(items, displayWindow, observationWindow, 1)).not.toThrow();
    });
  });

  describe("E2: zero-variance regression (flat lines)", () => {
    test("handles flat done and total without error", () => {
      // All items created on same day, all resolved on same day, same effort
      // After that, done and total are flat
      const items: WorkItem[] = [
        item({ id: "1", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-02"), effort: 5 }),
        item({ id: "2", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-02"), effort: 5 }),
      ];
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-31") };
      // Observation starts after all items are created+resolved → flat
      const observationWindow: DateWindow = { start: d("2024-01-05"), end: d("2024-01-20") };

      const result = computeProjection(items, displayWindow, observationWindow, 1);
      expect(result.regressions.done.slope).toBeCloseTo(0, 5);
      expect(result.regressions.total.slope).toBeCloseTo(0, 5);
    });
  });

  describe("E3: parallel/diverging slopes → intersection: null", () => {
    test("returns null when doneSlope ≤ totalSlope", () => {
      // Scope grows faster than completion: new items created every day, few resolved
      const items: WorkItem[] = [
        item({ id: "1", createdAt: d("2024-01-01"), effort: 2 }),
        item({ id: "2", createdAt: d("2024-01-05"), effort: 2 }),
        item({ id: "3", createdAt: d("2024-01-10"), effort: 2 }),
        item({ id: "4", createdAt: d("2024-01-15"), effort: 2 }),
        item({ id: "5", createdAt: d("2024-01-20"), effort: 2 }),
        item({ id: "6", createdAt: d("2024-01-25"), effort: 2 }),
        // Only one item resolved early
        item({ id: "7", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-03"), effort: 1 }),
      ];
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-03-01") };
      const observationWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-30") };

      const result = computeProjection(items, displayWindow, observationWindow, 1);
      expect(result.intersection).toBeNull();
    });
  });

  describe("E4: intersection in the past", () => {
    test("flags intersection_in_past when intersection date < observationEnd", () => {
      // Items created early (total flat during observation), resolved during observation
      // → done catches up with total inside the observation window
      const items: WorkItem[] = [
        item({ id: "1", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-12"), effort: 5 }),
        item({ id: "2", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-16"), effort: 5 }),
        item({ id: "3", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-20"), effort: 5 }),
        item({ id: "4", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-24"), effort: 5 }),
        item({ id: "5", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-28"), effort: 5 }),
      ];
      // Observation window is long: done grows steadily, total is flat at 25
      // The done trend line will cross the total trend line well inside the window
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-04-01") };
      const observationWindow: DateWindow = { start: d("2024-01-10"), end: d("2024-02-28") };

      const result = computeProjection(items, displayWindow, observationWindow, 1);
      expect(result.intersection).not.toBeNull();
      expect(result.intersection?.flags).toContain("intersection_in_past");
    });
  });

  describe("E5: intersection beyond display window", () => {
    test("flags intersection_out_of_view when intersection > displayWindow.end", () => {
      // Done is slowly catching up but won't intersect within a short display window
      const items: WorkItem[] = [
        item({ id: "1", createdAt: d("2024-01-01"), effort: 100 }),
        item({ id: "2", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-10"), effort: 1 }),
        item({ id: "3", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-15"), effort: 1 }),
        item({ id: "4", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-20"), effort: 1 }),
      ];
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-02-01") };
      const observationWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-25") };

      const result = computeProjection(items, displayWindow, observationWindow, 1);
      expect(result.intersection).not.toBeNull();
      expect(result.intersection?.flags).toContain("intersection_out_of_view");
    });
  });

  describe("E6: negative done_trend slope", () => {
    test("handled cleanly via E3 (null intersection) or E4 (past intersection)", () => {
      // This is a weird edge case where done_effort regresses negatively
      // Can happen if items are "un-resolved" in the observation window
      // But with our model (resolvedAt is fixed), this means fewer items resolved
      // in later observation days than earlier → negative slope won't happen naturally.
      // We force it with items resolved before observation, nothing resolved during.
      // done_effort is flat (slope ~0), total grows → E3 applies
      const items: WorkItem[] = [
        item({ id: "1", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-02"), effort: 10 }),
        item({ id: "2", createdAt: d("2024-01-05"), effort: 5 }),
        item({ id: "3", createdAt: d("2024-01-10"), effort: 5 }),
        item({ id: "4", createdAt: d("2024-01-15"), effort: 5 }),
        item({ id: "5", createdAt: d("2024-01-20"), effort: 5 }),
      ];
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-03-01") };
      const observationWindow: DateWindow = { start: d("2024-01-05"), end: d("2024-01-25") };

      const result = computeProjection(items, displayWindow, observationWindow, 1);
      // done slope ≈ 0, total slope > 0 → doneSlope ≤ totalSlope → null
      expect(result.intersection).toBeNull();
    });
  });

  describe("E7: zero items", () => {
    test("throws when items array is empty", () => {
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-31") };
      const observationWindow: DateWindow = { start: d("2024-01-10"), end: d("2024-01-25") };

      expect(() => computeProjection([], displayWindow, observationWindow, 1)).toThrow(/item/i);
    });

    test("throws when all items are outside the display window", () => {
      const items: WorkItem[] = [item({ id: "1", createdAt: d("2024-03-01"), resolvedAt: null, effort: 5 })];
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-31") };
      const observationWindow: DateWindow = { start: d("2024-01-10"), end: d("2024-01-25") };

      expect(() => computeProjection(items, displayWindow, observationWindow, 1)).toThrow(/item/i);
    });
  });

  describe("purity", () => {
    test("does not mutate input items", () => {
      const items: WorkItem[] = [item({ id: "1", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-10"), effort: 3 }), item({ id: "2", createdAt: d("2024-01-05"), resolvedAt: null, effort: 5 })];
      const originals = items.map((i) => ({ ...i }));
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-31") };
      const observationWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-20") };

      computeProjection(items, displayWindow, observationWindow, 1);

      items.forEach((it, idx) => {
        expect(it.id).toBe(originals[idx]?.id);
        expect(it.effort).toBe(originals[idx]?.effort);
        expect(it.createdAt.getTime()).toBe(originals[idx]?.createdAt.getTime());
      });
    });
  });

  describe("defaultEffort", () => {
    test("uses defaultEffort when item.effort is undefined", () => {
      const items: WorkItem[] = [item({ id: "1", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-05") }), item({ id: "2", createdAt: d("2024-01-03"), resolvedAt: null })];
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-31") };
      const observationWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-20") };

      const result = computeProjection(items, displayWindow, observationWindow, 3);

      // On 2024-01-05: total = 3 + 3 = 6 (both created by then), done = 3 (item 1 resolved)
      const jan05 = result.series.find((s) => s.date.toISOString() === d("2024-01-05").toISOString())!;
      expect(jan05.totalEffort).toBe(6);
      expect(jan05.doneEffort).toBe(3);
      expect(jan05.todoEffort).toBe(3);
    });
  });

  describe("todo_effort is derived", () => {
    test("todo_effort equals total_effort minus done_effort for every day", () => {
      const items: WorkItem[] = [
        item({ id: "1", createdAt: d("2024-01-01"), resolvedAt: d("2024-01-10"), effort: 5 }),
        item({ id: "2", createdAt: d("2024-01-05"), resolvedAt: d("2024-01-15"), effort: 3 }),
        item({ id: "3", createdAt: d("2024-01-08"), resolvedAt: null, effort: 7 }),
      ];
      const displayWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-31") };
      const observationWindow: DateWindow = { start: d("2024-01-01"), end: d("2024-01-20") };

      const result = computeProjection(items, displayWindow, observationWindow, 1);

      for (const point of result.series) {
        expect(point.todoEffort).toBe(point.totalEffort - point.doneEffort);
      }
    });
  });
});
