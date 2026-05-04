import type { Projection } from "./types.ts";

export function renderViewer(projection: Projection): string {
  const { source, displayWindow, observationWindow, filters, intersection, computedAt, version, series } = projection;

  const sourceParts = formatSource(source);
  const filterSummary = formatFilters(filters);
  const intersectionInPast = intersection?.flags.includes("intersection_in_past") ?? false;
  const intersectionOutOfView = intersection?.flags.includes("intersection_out_of_view") ?? false;

  const dates = series.map((r) => r.date);
  const timestamps = series.map((r) => dateToUnixSeconds(r.date));
  const doneEffort = series.map((r) => r.doneEffort);
  const totalEffort = series.map((r) => r.totalEffort);
  const doneTrend = series.map((r) => r.doneTrend);
  const totalTrend = series.map((r) => r.totalTrend);

  const observationEndTs = dateToUnixSeconds(observationWindow.end);
  const intersectionTs = intersection ? dateToUnixSeconds(intersection.date) : null;

  const inlinedData = JSON.stringify({
    timestamps,
    dates,
    doneEffort,
    totalEffort,
    doneTrend,
    totalTrend,
    observationEndTs,
    intersectionTs,
    intersectionEffort: intersection?.effort ?? null,
    intersectionDate: intersection?.date ?? null,
    intersectionOutOfView,
  });

  const intersectionLabel = !intersection
    ? "No intersection"
    : intersectionInPast
      ? `${intersection.date} · ${intersection.effort} pts (in past)`
      : intersectionOutOfView
        ? `${intersection.date} · ${intersection.effort} pts (out of view)`
        : `${intersection.date} · ${intersection.effort} pts`;

  const intersectionTone = !intersection ? "muted" : intersectionInPast ? "warn" : intersectionOutOfView ? "muted" : "ok";

  const filterText = filterSummary || "none";

  const warningBanner = intersectionInPast
    ? `<div class="banner banner--warn"><strong>Warning</strong> intersection in past (${escapeHtml(intersection?.date ?? "")}) — data may be suspicious or observation window unrepresentative.</div>\n  `
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Forecast · ${escapeHtml(sourceParts.subject)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/uplot@1.6.31/dist/uPlot.min.css">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@300..700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  :root {
    --bg: #fafafa;
    --surface: #ffffff;
    --ink: #09090b;
    --ink-soft: #27272a;
    --muted: #71717a;
    --muted-soft: #a1a1aa;
    --border: #e4e4e7;
    --border-soft: #f1f1f3;
    --done: #2a9d8f;
    --total: #1f2937;
    --warn: #dc2626;
    --ok: #10b981;
    --grid: rgba(228, 228, 231, 0.55);
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; overflow: hidden; }
  body {
    background: var(--bg);
    color: var(--ink);
    font-family: "Geist", system-ui, -apple-system, "Segoe UI", sans-serif;
    font-size: 14px;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
  .app { height: 100vh; display: flex; flex-direction: column; }

  .header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 16px 32px;
    align-items: end;
    padding: 18px 24px 16px;
    border-bottom: 1px solid var(--border);
  }
  .header__left { min-width: 0; }
  .header__kicker {
    display: flex; gap: 6px; align-items: center; flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 9px;
    border: 1px solid var(--border);
    border-radius: 999px;
    font-family: "Geist Mono", ui-monospace, "SFMono-Regular", monospace;
    font-size: 11px;
    color: var(--ink-soft);
    background: var(--surface);
    letter-spacing: -0.005em;
  }
  .pill--soft { color: var(--muted); border-color: var(--border-soft); background: transparent; }
  .header__title {
    font-family: "Geist", sans-serif;
    font-weight: 600;
    font-size: 26px;
    letter-spacing: -0.025em;
    line-height: 1.15;
    color: var(--ink);
    word-break: break-word;
  }
  .header__title-sep {
    margin: 0 10px;
    color: var(--muted-soft);
    font-weight: 400;
  }
  .header__title-name {
    font-weight: 500;
    color: var(--ink-soft);
  }
  .header__right {
    display: flex; flex-direction: column; gap: 4px;
    align-items: flex-end; min-width: 200px;
    text-align: right;
  }
  .header__intersection-label {
    font-family: "Geist Mono", monospace;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.14em;
    color: var(--muted);
  }
  .header__intersection-value {
    font-family: "Geist Mono", monospace;
    font-weight: 500;
    font-size: 14px;
    color: var(--ink);
    display: inline-flex; align-items: center; gap: 8px;
    font-feature-settings: "tnum";
  }
  .pip {
    display: inline-block;
    width: 7px; height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .header__intersection-value--ok    { color: var(--ink); }
  .header__intersection-value--ok    .pip { background: var(--ok); box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.14); }
  .header__intersection-value--muted { color: var(--muted); }
  .header__intersection-value--muted .pip { background: var(--muted-soft); }
  .header__intersection-value--warn  { color: var(--warn); }
  .header__intersection-value--warn  .pip { background: var(--warn); box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.14); }

  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    padding: 10px 24px;
    border-bottom: 1px solid var(--border-soft);
    background: var(--surface);
    font-family: "Geist Mono", ui-monospace, monospace;
    font-size: 12px;
    column-gap: 22px;
    row-gap: 4px;
  }
  .meta__cell { display: inline-flex; align-items: center; gap: 8px; }
  .meta__label {
    color: var(--muted);
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.14em;
  }
  .meta__value { color: var(--ink); font-feature-settings: "tnum"; }
  .meta__value--muted { color: var(--muted); }
  .meta__sep {
    width: 1px; height: 12px; background: var(--border);
  }
  .meta__spacer { flex: 1; }

  .banner {
    padding: 10px 24px;
    font-family: "Geist Mono", monospace;
    font-size: 12px;
    border-bottom: 1px solid var(--border-soft);
  }
  .banner--warn {
    background: rgba(220, 38, 38, 0.05);
    color: var(--warn);
    border-bottom-color: rgba(220, 38, 38, 0.15);
  }
  .banner strong {
    font-weight: 500;
    text-transform: uppercase;
    font-size: 10px;
    letter-spacing: 0.16em;
    margin-right: 8px;
    padding: 2px 6px;
    border: 1px solid currentColor;
    border-radius: 3px;
  }

  .chart-area {
    flex: 1;
    min-height: 0;
    padding: 16px 16px;
    display: flex;
    flex-direction: column;
  }
  .chart-frame {
    flex: 1;
    min-height: 0;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 14px 18px 10px;
    display: flex;
    flex-direction: column;
    box-shadow: 0 1px 0 rgba(0,0,0,0.02);
  }
  #chart-host { flex: 1; min-height: 0; position: relative; }
  #chart-host > .uplot { width: 100%; }

  /* uPlot overrides — keep the live legend visible on hover */
  .u-title { display: none; }
  .u-wrap { background: transparent; }
  .u-legend {
    font-family: "Geist Mono", ui-monospace, monospace !important;
    font-size: 11px !important;
    color: var(--muted) !important;
    padding: 8px 0 0 !important;
    margin-top: 8px !important;
    border-top: 1px solid var(--border-soft);
    text-align: left !important;
  }
  .u-legend table { width: 100%; }
  .u-legend th { font-weight: 400 !important; padding: 0 !important; }
  .u-legend .u-marker {
    width: 10px !important;
    height: 10px !important;
    border-radius: 2px !important;
    margin-right: 6px !important;
  }
  .u-legend .u-label { color: var(--muted); letter-spacing: 0.02em; }
  .u-legend .u-value {
    color: var(--ink);
    font-feature-settings: "tnum";
    padding-left: 6px;
    font-weight: 500;
  }
  .u-legend .u-series > * { padding: 2px 8px !important; }
  .u-legend .u-series.u-off .u-label,
  .u-legend .u-series.u-off .u-value { color: var(--muted-soft) !important; }
  .u-cursor-pt { box-shadow: none !important; }

  @media (max-width: 760px) {
    .header { grid-template-columns: 1fr; align-items: flex-start; padding: 14px 16px; }
    .header__right { align-items: flex-start; min-width: 0; text-align: left; }
    .header__title { font-size: 22px; }
    .meta { padding: 10px 16px; column-gap: 14px; }
    .chart-area { padding: 12px; }
    .chart-frame { padding: 12px 14px 8px; }
  }
</style>
</head>
<body>
<div class="app">
  <header class="header">
    <div class="header__left">
      <div class="header__kicker">
        <span class="pill">${escapeHtml(sourceParts.kind)}</span>
        ${sourceParts.provenance ? `<span class="pill pill--soft">${escapeHtml(sourceParts.provenance)}</span>` : ""}
      </div>
      <h1 class="header__title">
        <span class="header__title-id">${escapeHtml(sourceParts.subject)}</span>${sourceParts.subtitle ? `<span class="header__title-sep" aria-hidden="true">·</span><span class="header__title-name">${escapeHtml(sourceParts.subtitle)}</span>` : ""}
      </h1>
    </div>
    <div class="header__right">
      <span class="header__intersection-label">Projected completion</span>
      <span class="header__intersection-value header__intersection-value--${intersectionTone}">
        <span class="pip" aria-hidden="true"></span>${escapeHtml(intersectionLabel)}
      </span>
    </div>
  </header>
  <div class="meta">
    <div class="meta__cell"><span class="meta__label">Display</span><span class="meta__value">${escapeHtml(displayWindow.start)} → ${escapeHtml(displayWindow.end)}</span></div>
    <span class="meta__sep" aria-hidden="true"></span>
    <div class="meta__cell"><span class="meta__label">Observation</span><span class="meta__value">${escapeHtml(observationWindow.start)} → ${escapeHtml(observationWindow.end)}</span></div>
    <span class="meta__sep" aria-hidden="true"></span>
    <div class="meta__cell"><span class="meta__label">Filters</span><span class="meta__value${filterSummary ? "" : " meta__value--muted"}">${escapeHtml(filterText)}</span></div>
    <span class="meta__spacer"></span>
    <div class="meta__cell"><span class="meta__label">Computed</span><span class="meta__value">${escapeHtml(formatComputedAt(computedAt))}</span></div>
    <span class="meta__sep" aria-hidden="true"></span>
    <div class="meta__cell"><span class="meta__label">Version</span><span class="meta__value">${escapeHtml(version)}</span></div>
    <span class="meta__sep" aria-hidden="true"></span>
    <div class="meta__cell"><span class="meta__label">Datapoints</span><span class="meta__value">${series.length}</span></div>
  </div>
  ${warningBanner}<div class="chart-area">
    <div class="chart-frame">
      <div id="chart-host"></div>
    </div>
  </div>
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
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 4]);
          ctx.moveTo(cx, u.bbox.top);
          ctx.lineTo(cx, u.bbox.top + u.bbox.height);
          ctx.stroke();
          if (label) {
            ctx.fillStyle = color;
            ctx.font = "600 20px 'Geist Mono', ui-monospace, monospace";
            ctx.textAlign = "center";
            ctx.fillText(label, cx, u.bbox.top - 12);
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
          ctx.arc(cx, cy, 8, 0, 2 * Math.PI);
          ctx.fillStyle = "rgba(220, 38, 38, 0.15)";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, 2 * Math.PI);
          ctx.fillStyle = "#dc2626";
          ctx.fill();
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.font = "600 20px 'Geist Mono', ui-monospace, monospace";
          ctx.textAlign = "left";
          var labelText = dateLabel + "  ·  " + effort + " pts";
          ctx.lineWidth = 5;
          ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
          ctx.lineJoin = "round";
          ctx.strokeText(labelText, cx + 14, cy - 14);
          ctx.fillStyle = "#dc2626";
          ctx.fillText(labelText, cx + 14, cy - 14);
          ctx.restore();
        }]
      }
    };
  }

  var plugins = [
    verticalLinePlugin(observationEndTs, "#a1a1aa", "OBSERVATION END")
  ];
  if (intersectionTs != null) {
    plugins.push(intersectionMarkerPlugin(intersectionTs, intersectionEffort, intersectionDate));
  }

  var host = document.getElementById("chart-host");
  var LEGEND_RESERVE = 44;

  function getSize() {
    return {
      width: host.clientWidth || 800,
      height: Math.max((host.clientHeight || 400) - LEGEND_RESERVE, 180)
    };
  }

  function fmtPts(u, v) { return v == null ? "—" : (Math.round(v * 10) / 10) + " pts"; }
  function fmtDate(u, v) { return v == null ? "" : new Date(v * 1000).toISOString().slice(0, 10); }

  var s = getSize();

  var opts = {
    width: s.width,
    height: s.height,
    plugins: plugins,
    cursor: {
      show: true,
      points: {
        size: 8,
        width: 2,
        fill: function(u, i) { return u.series[i].stroke; },
        stroke: function(u, i) { return u.series[i].stroke; }
      }
    },
    legend: { show: true, live: true },
    series: [
      { label: "Date", value: fmtDate },
      { label: "Done Effort",  stroke: "#2a9d8f", width: 2,   fill: "rgba(42,157,143,0.06)", value: fmtPts },
      { label: "Total Effort", stroke: "#1f2937", width: 2,   value: fmtPts },
      { label: "Done Trend",   stroke: "#2a9d8f", width: 1.5, dash: [5, 4], value: fmtPts },
      { label: "Total Trend",  stroke: "#1f2937", width: 1.5, dash: [5, 4], value: fmtPts }
    ],
    axes: [
      {
        stroke: "#71717a",
        grid: { stroke: "rgba(228, 228, 231, 0.55)", width: 1 },
        ticks: { stroke: "#e4e4e7", width: 1, size: 4 },
        font: "11px 'Geist Mono', ui-monospace, monospace",
        values: function(u, vals) {
          return vals.map(function(v) {
            var d = new Date(v * 1000);
            return d.toISOString().slice(5, 10);
          });
        }
      },
      {
        stroke: "#71717a",
        grid: { stroke: "rgba(228, 228, 231, 0.55)", width: 1 },
        ticks: { stroke: "#e4e4e7", width: 1, size: 4 },
        font: "11px 'Geist Mono', ui-monospace, monospace",
        size: 52
      }
    ]
  };

  var data = [
    DATA.timestamps,
    DATA.doneEffort,
    DATA.totalEffort,
    DATA.doneTrend,
    DATA.totalTrend
  ];

  var u = new uPlot(opts, data, host);

  var rafId = null;
  function resize() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(function() {
      u.setSize(getSize());
    });
  }
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(resize).observe(host);
  } else {
    window.addEventListener("resize", resize);
  }
})();
</script>
</body>
</html>`;
}

type SourceParts = { kind: string; subject: string; subtitle?: string; provenance?: string };

function formatSource(source: Projection["source"]): SourceParts {
  if (source.epicKey) {
    return {
      kind: "jira-epic",
      subject: source.epicKey,
      subtitle: source.epicName,
      provenance: source.jiraInstance,
    };
  }
  if (source.jql) {
    return { kind: "jql", subject: source.jql, provenance: source.jiraInstance };
  }
  if (source.keys) {
    return { kind: "keys", subject: source.keys.join(", "), provenance: source.jiraInstance };
  }
  if (source.snapshotPath) {
    return { kind: "snapshot", subject: source.snapshotPath };
  }
  return { kind: source.type, subject: source.type };
}

function formatFilters(filters: Projection["filters"]): string {
  if (filters.length === 0) return "";
  return filters.map((f) => `${f.dimension}: ${f.excluded.join(", ")}`).join("; ");
}

function formatComputedAt(iso: string): string {
  return `${iso.slice(0, 16).replace("T", " ")} UTC`;
}

function dateToUnixSeconds(dateStr: string): number {
  return new Date(`${dateStr}T00:00:00Z`).getTime() / 1000;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
