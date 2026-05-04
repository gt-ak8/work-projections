export type WorkItem = {
  id: string;
  createdAt: Date;
  resolvedAt: Date | null;
  status: string;
  type: string;
  labels: string[];
  effort?: number;
};

export type SourceDescriptor = {
  type: string;
  [key: string]: unknown;
};

export type Snapshot = {
  version: string;
  fetchedAt: Date;
  source: SourceDescriptor;
  items: WorkItem[];
};
