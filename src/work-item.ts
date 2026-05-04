export type WorkItem = {
  id: string;
  createdAt: Date;
  resolvedAt: Date | null;
  status: string;
  type: string;
  labels: string[];
  effort?: number;
};
