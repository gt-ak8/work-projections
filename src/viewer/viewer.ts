import type { RunConfig, Projection } from "./types.ts";

export function renderViewer(runConfig: RunConfig, projection: Projection): string {
  const { source, displayWindow, observationWindow, filters, intersection } = runConfig;

  const sourceLabel = formatSource(source);
  const filterSummary = formatFilters(filters);
  const intersectionSummary = formatIntersection(intersection);
  const intersectionInPast = intersection?.flags.includes("intersection_in_past") ?? false;
  const intersectionOutOfView = intersection?.flags.includes("intersection_out_of_view") ?? false;

  const dates = projection.map((r) => r.date);
  const timestamps = projection.map((r) => dateToUnixSeconds(r.date));
  const doneEffort = projection.map((r) => r.done_effort);
  const totalEffort = projection.map((r) => r.total_effort);
  const todoEffort = projection.map((r) => r.todo_effort);
  const doneTrend = projection.map((r) => r.done_trend);
  const totalTrend = projection.map((r) => r.total_trend);

  const observationEndTs = dateToUnixSeconds(observationWindow.end);
  const intersectionTs = intersection
    ? dateToUnixSeconds(intersection.date)
    : null;

  const inlinedData = JSON.stringify({
    timestamps,
    dates,
    doneEffort,
    totalEffort,
    todoEffort,
    doneTrend,
    totalTrend,
    observationEndTs,
    intersectionTs,
    intersectionEffort: intersection?.effort ?? null,
    intersectionDate: intersection?.date ?? null,
    intersectionOutOfView,
  });

  const warningBanner = intersectionInPast
    ? `<div class="warning-banner">Warning: Intersection is in the past (${escapeHtml(intersection!.date)}). The data may be suspicious or the observation window unrepresentative.</div>\n`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Forecast — ${escapeHtml(sourceLabel)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/uplot@1.6.31/dist/uPlot.min.css">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: system-ui, -apple-system, sans-serif; background: #f8f9fa; color: #1a1a2e; padding: 20px; }
  .metadata-banner { background: #fff; border: 1px solid #dee2e6; border-radius: 8px; padding: 16px 20px; margin-bottom: 16px; }
  .metadata-banner h1 { font-size: 18px; margin-bottom: 8px; }
  .metadata-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px 24px; font-size: 13px; }
  .metadata-grid dt { color: #6c757d; font-weight: 500; }
  .metadata-grid dd { margin: 0 0 4px; }
  .warning-banner { background: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 12px 20px; margin-bottom: 16px; color: #856404; font-weight: 500; }
  .chart-container { background: #fff; border: 1px solid #dee2e6; border-radius: 8px; padding: 16px; }
  .intersection-summary { margin-top: 8px; font-size: 13px; color: #495057; }
</style>
</head>
<body>
<div class="metadata-banner">
  <h1>Forecast: ${escapeHtml(sourceLabel)}</h1>
  <dl class="metadata-grid">
    <dt>Source</dt>
    <dd>${escapeHtml(sourceLabel)}</dd>
    <dt>Display Window</dt>
    <dd>${escapeHtml(displayWindow.start)} → ${escapeHtml(displayWindow.end)}</dd>
    <dt>Observation Window</dt>
    <dd>${escapeHtml(observationWindow.start)} → ${escapeHtml(observationWindow.end)}</dd>
    <dt>Filters</dt>
    <dd>${filterSummary ? escapeHtml(filterSummary) : "None"}</dd>
    <dt>Intersection</dt>
    <dd>${escapeHtml(intersectionSummary)}</dd>
  </dl>
</div>
${warningBanner}<div class="chart-container">
  <div id="chart"></div>
</div>
<script src="https://cdn.jsdelivr.net/npm/uplot@1.6.31/dist/uPlot.iife.min.js"></script>
<script>
(function() {
  var DATA = ${inlinedData};

  var observationEndTs = DATA.observationEndTs;
  var intersectionTs = DATA.intersectionTs;
  var intersectionEffort = DATA.intersectionEffort;
  var intersectionDate = DATA.intersectionDate;
  var intersectionOutOfView = DATA.intersectionOutOfView;

  function verticalLinePlugin(ts, color, label) {
    return {
      hooks: {
        draw: [function(u) {
          var cx = u.valToPos(ts, "x", true);
          if (cx < u.bbox.left || cx > u.bbox.left + u.bbox.width) return;
          var ctx = u.ctx;
          ctx.save();
          ctx.beginPath();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.moveTo(cx, u.bbox.top);
          ctx.lineTo(cx, u.bbox.top + u.bbox.height);
          ctx.stroke();
          if (label) {
            ctx.fillStyle = color;
            ctx.font = "11px system-ui";
            ctx.textAlign = "center";
            ctx.fillText(label, cx, u.bbox.top - 6);
          }
          ctx.restore();
        }]
      }
    };
  }

  function intersectionMarkerPlugin(ts, effort, dateLabel) {
    if (ts == null || intersectionOutOfView) return { hooks: {} };
    return {
      hooks: {
        draw: [function(u) {
          var cx = u.valToPos(ts, "x", true);
          var cy = u.valToPos(effort, "y", true);
          if (cx < u.bbox.left || cx > u.bbox.left + u.bbox.width) return;
          var ctx = u.ctx;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, 6, 0, 2 * Math.PI);
          ctx.fillStyle = "#e63946";
          ctx.fill();
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#e63946";
          ctx.font = "bold 12px system-ui";
          ctx.textAlign = "left";
          ctx.fillText(dateLabel + " (" + effort + " pts)", cx + 10, cy - 8);
          ctx.restore();
        }]
      }
    };
  }

  var plugins = [
    verticalLinePlugin(observationEndTs, "#6c757d", "Observation End")
  ];
  if (intersectionTs != null) {
    plugins.push(intersectionMarkerPlugin(intersectionTs, intersectionEffort, intersectionDate));
  }

  var opts = {
    width: Math.min(document.body.clientWidth - 72, 1200),
    height: 400,
    title: "Effort Projection",
    plugins: plugins,
    cursor: { show: true },
    series: [
      { label: "Date" },
      { label: "Done Effort", stroke: "#2a9d8f", width: 2, fill: "rgba(42,157,143,0.05)" },
      { label: "Total Effort", stroke: "#264653", width: 2 },
      { label: "Todo Effort", stroke: "#e9c46a", width: 2 },
      { label: "Done Trend", stroke: "#2a9d8f", width: 2, dash: [8, 4] },
      { label: "Total Trend", stroke: "#264653", width: 2, dash: [8, 4] }
    ],
    axes: [
      {
        values: function(u, vals) {
          return vals.map(function(v) {
            var d = new Date(v * 1000);
            return d.toISOString().slice(5, 10);
          });
        }
      },
      { label: "Effort" }
    ]
  };

  var data = [
    DATA.timestamps,
    DATA.doneEffort,
    DATA.totalEffort,
    DATA.todoEffort,
    DATA.doneTrend,
    DATA.totalTrend
  ];

  new uPlot(opts, data, document.getElementById("chart"));
})();
</script>
</body>
</html>`;
}

function formatSource(source: RunConfig["source"]): string {
  if (source.epicKey) {
    return `${source.type}: ${source.epicKey} @ ${source.jiraInstance ?? "unknown"}`;
  }
  if (source.jql) {
    return `${source.type}: ${source.jql}`;
  }
  if (source.keys) {
    return `${source.type}: ${source.keys.join(", ")}`;
  }
  if (source.snapshotPath) {
    return `snapshot: ${source.snapshotPath}`;
  }
  return source.type;
}

function formatFilters(filters: RunConfig["filters"]): string {
  if (filters.length === 0) return "";
  return filters
    .map((f) => `${f.dimension}: ${f.excluded.join(", ")}`)
    .join("; ");
}

function formatIntersection(intersection: RunConfig["intersection"]): string {
  if (!intersection) return "N/A — no intersection found";
  const flags = intersection.flags.length > 0 ? ` [${intersection.flags.join(", ")}]` : "";
  return `${intersection.date} at ${intersection.effort} pts${flags}`;
}

function dateToUnixSeconds(dateStr: string): number {
  return new Date(dateStr + "T00:00:00Z").getTime() / 1000;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
