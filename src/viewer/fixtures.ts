import type { RunConfig, Projection } from "./types.ts";

export const sampleRunConfig: RunConfig = {
  version: "v1",
  computedAt: "2026-04-15T10:30:00Z",
  source: {
    type: "jira-epic",
    epicKey: "PROJ-100",
    jiraInstance: "https://acme.atlassian.net",
    effortFieldId: "customfield_10024",
  },
  displayWindow: {
    start: "2026-03-15",
    end: "2026-05-15",
  },
  observationWindow: {
    start: "2026-04-01",
    end: "2026-04-15",
  },
  filters: [
    { dimension: "label", excluded: ["deprecated"] },
    { dimension: "status", excluded: ["Won't Do"] },
  ],
  defaultEffort: 1,
  intersection: {
    date: "2026-05-02",
    effort: 85,
    flags: [],
  },
};

export const sampleProjection: Projection = generateSampleProjection();

function generateSampleProjection(): Projection {
  const rows: Projection = [];
  const start = new Date("2026-03-15");
  const end = new Date("2026-05-15");
  const totalDays =
    (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);

  for (let i = 0; i <= totalDays; i++) {
    const date = new Date(start);
    date.setDate(date.getDate() + i);
    const dateStr = date.toISOString().slice(0, 10);

    const done = Math.min(10 + i * 1.3, 100);
    const total = 60 + i * 0.5;
    const todo = Math.max(total - done, 0);

    const doneTrend = 10 + i * 1.25;
    const totalTrend = 60 + i * 0.45;

    rows.push({
      date: dateStr,
      done_effort: Math.round(done * 100) / 100,
      total_effort: Math.round(total * 100) / 100,
      todo_effort: Math.round(todo * 100) / 100,
      done_trend: Math.round(doneTrend * 100) / 100,
      total_trend: Math.round(totalTrend * 100) / 100,
    });
  }

  return rows;
}

export const pastIntersectionRunConfig: RunConfig = {
  ...sampleRunConfig,
  intersection: {
    date: "2026-03-20",
    effort: 40,
    flags: ["intersection_in_past"],
  },
};

export const outOfViewIntersectionRunConfig: RunConfig = {
  ...sampleRunConfig,
  intersection: {
    date: "2026-07-01",
    effort: 120,
    flags: ["intersection_out_of_view"],
  },
};

export const nullIntersectionRunConfig: RunConfig = {
  ...sampleRunConfig,
  intersection: null,
};
