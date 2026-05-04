import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderViewer } from "./viewer.ts";
import {
  sampleRunConfig,
  sampleProjection,
  pastIntersectionRunConfig,
  outOfViewIntersectionRunConfig,
  nullIntersectionRunConfig,
} from "./fixtures.ts";

describe("renderViewer", () => {
  it("returns a complete HTML document", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html.includes("</html>")).toBe(true);
    expect(html.includes("<head>")).toBe(true);
    expect(html.includes("<body>")).toBe(true);
  });

  it("loads uPlot from a public CDN", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    expect(html.includes("uPlot") && html.includes("cdn")).toBe(true);
    expect(html.includes(".min.css")).toBe(true);
    expect(html.includes(".min.js")).toBe(true);
  });

  it("inlines projection data in a script tag", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    expect(
      html.includes("<script>") || html.includes('<script type=')
    ).toBe(true);
    expect(
      html.includes("done_effort") || html.includes("doneEffort")
    ).toBe(true);
    expect(html.includes("2026-03-15")).toBe(true);
  });

  it("renders four series labels (todo effort excluded from chart)", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    expect(html.includes("Done Effort")).toBe(true);
    expect(html.includes("Total Effort")).toBe(true);
    expect(html.includes("Done Trend")).toBe(true);
    expect(html.includes("Total Trend")).toBe(true);
    expect(html.includes("Todo Effort")).toBe(false);
  });

  it("renders observation window boundary", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    expect(html.includes("2026-04-15")).toBe(true);
  });

  it("renders intersection marker when intersection exists and is in view", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    expect(html.includes("2026-05-02")).toBe(true);
    expect(html.includes("85")).toBe(true);
  });

  it("does not render on-chart marker when intersection is out of view", () => {
    const html = renderViewer(
      outOfViewIntersectionRunConfig,
      sampleProjection
    );
    expect(html.includes("2026-07-01")).toBe(true);
  });

  it("renders warning banner when intersection is in the past", () => {
    const html = renderViewer(pastIntersectionRunConfig, sampleProjection);
    expect(
      html.includes("warning") || html.includes("Warning")
    ).toBe(true);
    expect(
      html.includes("past") || html.includes("Past")
    ).toBe(true);
  });

  it("handles null intersection gracefully", () => {
    const html = renderViewer(nullIntersectionRunConfig, sampleProjection);
    expect(html.includes("<!doctype html>")).toBe(true);
    expect(
      html.includes("No intersection") || html.includes("no intersection") || html.includes("N/A")
    ).toBe(true);
  });

  it("populates metadata banner from run config", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    expect(html.includes("PROJ-100")).toBe(true);
    expect(html.includes("acme.atlassian.net")).toBe(true);
    expect(html.includes("2026-03-15")).toBe(true);
    expect(html.includes("2026-05-15")).toBe(true);
    expect(html.includes("2026-04-01")).toBe(true);
    expect(html.includes("2026-04-15")).toBe(true);
    expect(html.includes("deprecated")).toBe(true);
  });

  it("is a pure function (no side effects)", () => {
    const config = { ...sampleRunConfig };
    const projection = [...sampleProjection];
    const html1 = renderViewer(config, projection);
    const html2 = renderViewer(config, projection);
    expect(html1).toBe(html2);
  });

  it("snapshot test: rendered HTML matches saved snapshot", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    const snapshotPath = new URL(
      "./__snapshots__/viewer.snap.html",
      import.meta.url
    );
    const expected = readFileSync(snapshotPath, "utf-8");
    expect(html).toBe(expected);
  });
});
