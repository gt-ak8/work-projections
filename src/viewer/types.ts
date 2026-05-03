export type IntersectionFlags =
  | "intersection_in_past"
  | "intersection_out_of_view";

export type Intersection = {
  date: string;
  effort: number;
  flags: IntersectionFlags[];
};

export type DateWindow = {
  start: string;
  end: string;
};

export type ObservationWindow = {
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
  jql?: string;
  keys?: string[];
  jiraInstance?: string;
  effortFieldId?: string;
  snapshotPath?: string;
};

export type RunConfig = {
  version: string;
  computedAt: string;
  source: SourceDescriptor;
  displayWindow: DateWindow;
  observationWindow: ObservationWindow;
  filters: AppliedFilter[];
  defaultEffort: number;
  intersection: Intersection | null;
};

export type ProjectionRow = {
  date: string;
  done_effort: number;
  total_effort: number;
  todo_effort: number;
  done_trend: number;
  total_trend: number;
};

export type Projection = ProjectionRow[];
