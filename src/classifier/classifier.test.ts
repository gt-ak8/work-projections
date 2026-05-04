import { describe, expect, it } from "vitest";
import type { WorkItem } from "../types.ts";
import { type DeclarativeFilter, type Filter, applyFilters } from "./index.ts";

function makeItem(overrides: Partial<WorkItem> & { id: string }): WorkItem {
  return {
    createdAt: new Date("2025-01-01"),
    resolvedAt: null,
    status: "To Do",
    type: "Story",
    labels: [],
    effort: 1,
    ...overrides,
  };
}

const items: WorkItem[] = [
  makeItem({ id: "A", labels: ["deprecated", "backend"], type: "Bug", status: "Done", resolvedAt: new Date("2025-03-01") }),
  makeItem({ id: "B", labels: ["frontend"], type: "Story", status: "In Progress" }),
  makeItem({ id: "C", labels: [], type: "Task", status: "To Do" }),
  makeItem({ id: "D", labels: ["deprecated"], type: "Epic", status: "Done", resolvedAt: new Date("2025-02-15") }),
  makeItem({ id: "E", labels: ["backend"], type: "Bug", status: "Blocked" }),
];

describe("applyFilters", () => {
  describe("empty chain", () => {
    it("returns the input unchanged when filters array is empty", () => {
      const result = applyFilters(items, []);
      expect(result).toEqual(items);
    });

    it("returns empty array unchanged when input is empty", () => {
      const result = applyFilters([], []);
      expect(result).toEqual([]);
    });
  });

  describe("declarative label filter", () => {
    it("excludes items that have any of the listed labels", () => {
      const filter: DeclarativeFilter = { kind: "label", values: ["deprecated"] };
      const result = applyFilters(items, [filter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["B", "C", "E"]);
    });

    it("excludes items matching any value in the values array", () => {
      const filter: DeclarativeFilter = { kind: "label", values: ["deprecated", "frontend"] };
      const result = applyFilters(items, [filter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["C", "E"]);
    });

    it("keeps items with no labels when filtering by label", () => {
      const filter: DeclarativeFilter = { kind: "label", values: ["backend"] };
      const result = applyFilters(items, [filter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["B", "C", "D"]);
    });

    it("passes all items when values array is empty", () => {
      const filter: DeclarativeFilter = { kind: "label", values: [] };
      const result = applyFilters(items, [filter]);
      expect(result).toEqual(items);
    });
  });

  describe("declarative type filter", () => {
    it("excludes items whose type matches any listed value", () => {
      const filter: DeclarativeFilter = { kind: "type", values: ["Bug"] };
      const result = applyFilters(items, [filter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["B", "C", "D"]);
    });

    it("excludes items matching multiple type values", () => {
      const filter: DeclarativeFilter = { kind: "type", values: ["Bug", "Epic"] };
      const result = applyFilters(items, [filter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["B", "C"]);
    });
  });

  describe("declarative status filter", () => {
    it("excludes items whose status matches any listed value", () => {
      const filter: DeclarativeFilter = { kind: "status", values: ["Done"] };
      const result = applyFilters(items, [filter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["B", "C", "E"]);
    });

    it("excludes items matching multiple status values", () => {
      const filter: DeclarativeFilter = { kind: "status", values: ["Done", "Blocked"] };
      const result = applyFilters(items, [filter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["B", "C"]);
    });
  });

  describe("predicate filter", () => {
    it("excludes items for which the predicate returns false", () => {
      const filter: Filter = (item: WorkItem) => item.effort !== undefined && item.effort > 0;
      const zeroEffortItems = [makeItem({ id: "X", effort: 0 }), makeItem({ id: "Y", effort: 5 }), makeItem({ id: "Z" })];
      const result = applyFilters(zeroEffortItems, [filter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["Y", "Z"]);
    });

    it("can filter by resolvedAt", () => {
      const filter: Filter = (item: WorkItem) => item.resolvedAt === null;
      const result = applyFilters(items, [filter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["B", "C", "E"]);
    });
  });

  describe("mixed chain (declarative + predicate)", () => {
    it("applies all filters — item must pass every one", () => {
      const labelFilter: DeclarativeFilter = { kind: "label", values: ["deprecated"] };
      const statusFilter: DeclarativeFilter = { kind: "status", values: ["Blocked"] };
      const predicateFilter: Filter = (item: WorkItem) => item.type !== "Task";

      const result = applyFilters(items, [labelFilter, statusFilter, predicateFilter]);
      const ids = result.map((i) => i.id);
      expect(ids).toEqual(["B"]);
    });

    it("filter order does not affect result", () => {
      const labelFilter: DeclarativeFilter = { kind: "label", values: ["deprecated"] };
      const typeFilter: DeclarativeFilter = { kind: "type", values: ["Bug"] };

      const result1 = applyFilters(items, [labelFilter, typeFilter]);
      const result2 = applyFilters(items, [typeFilter, labelFilter]);
      expect(result1).toEqual(result2);
    });
  });

  describe("all-eliminating chain", () => {
    it("returns empty array when all items are excluded", () => {
      const filter: DeclarativeFilter = {
        kind: "type",
        values: ["Bug", "Story", "Task", "Epic"],
      };
      const result = applyFilters(items, [filter]);
      expect(result).toEqual([]);
    });

    it("returns empty array when predicate rejects everything", () => {
      const filter: Filter = () => false;
      const result = applyFilters(items, [filter]);
      expect(result).toEqual([]);
    });
  });
});
