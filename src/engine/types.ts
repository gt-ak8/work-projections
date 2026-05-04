export type WorkItem = {
  id: string;
  createdAt: Date;
  resolvedAt: Date | null;
  status: string;
  type: string;
  labels: string[];
  effort?: number;
};

export type DateWindow = {
  start: Date;
  end: Date;
};

export type DayPoint = {
  date: Date;
  doneEffort: number;
  totalEffort: number;
  todoEffort: number;
};

export type RegressionLine = {
  slope: number;
  intercept: number;
};

export type RegressionDayPoint = {
  date: Date;
  doneTrend: number;
  totalTrend: number;
};

export type Intersection = {
  date: Date;
  effort: number;
  flags: string[];
};

export type ProjectionResult = {
  series: DayPoint[];
  regressions: {
    done: RegressionLine;
    total: RegressionLine;
    series: RegressionDayPoint[];
  };
  intersection: Intersection | null;
};
