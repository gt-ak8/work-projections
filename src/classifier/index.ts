import type { WorkItem } from "../types.ts";

export type DeclarativeFilter = {
  kind: "label" | "type" | "status";
  values: string[];
};

export type PredicateFilter = (item: WorkItem) => boolean;

export type Filter = DeclarativeFilter | PredicateFilter;

function isDeclarative(filter: Filter): filter is DeclarativeFilter {
  return typeof filter === "object" && "kind" in filter;
}

function matchesDeclarative(item: WorkItem, filter: DeclarativeFilter): boolean {
  if (filter.values.length === 0) return false;
  const valuesSet = new Set(filter.values);
  switch (filter.kind) {
    case "label":
      return item.labels.some((l) => valuesSet.has(l));
    case "type":
      return valuesSet.has(item.type);
    case "status":
      return valuesSet.has(item.status);
  }
}

function accepts(item: WorkItem, filter: Filter): boolean {
  if (isDeclarative(filter)) {
    return !matchesDeclarative(item, filter);
  }
  return filter(item);
}

export function applyFilters(items: WorkItem[], filters: Filter[]): WorkItem[] {
  if (filters.length === 0) return items;
  return items.filter((item) => filters.every((f) => accepts(item, f)));
}
