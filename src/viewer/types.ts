export type IntersectionFlags = "intersection_in_past" | "intersection_out_of_view";

export type Intersection = {
  date: string;
  effort: number;
  flags: IntersectionFlags[];
};

export type DateWindow = {
  start: string;
  end: string;
};

export type AppliedFilter = {
  dimension: "label" | "type" | "status";
  excluded: string[];
};

export type SourceDescriptor = {
  type: string;
  epicKey?: string;
  epicName?: string;
  jql?: string;
  keys?: string[];
  jiraInstance?: string;
  effortFieldId?: string;
  snapshotPath?: string;
};

export type ProjectionRow = {
  date: string;
  doneEffort: number;
  totalEffort: number;
  todoEffort: number;
  doneTrend: number;
  totalTrend: number;
};

export type Projection = {
  version: string;
  computedAt: string;
  source: SourceDescriptor;
  displayWindow: DateWindow;
  observationWindow: DateWindow;
  filters: AppliedFilter[];
  defaultEffort: number;
  intersection: Intersection | null;
  series: ProjectionRow[];
};
