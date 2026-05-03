import { describe, it } from "node:test";
import assert from "node:assert/strict";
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
    assert.ok(html.startsWith("<!doctype html>"), "should start with doctype");
    assert.ok(html.includes("</html>"), "should end with closing html tag");
    assert.ok(html.includes("<head>"), "should have head");
    assert.ok(html.includes("<body>"), "should have body");
  });

  it("loads uPlot from a public CDN", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    assert.ok(
      html.includes("uPlot") && html.includes("cdn"),
      "should load uPlot from CDN"
    );
    assert.ok(html.includes(".min.css"), "should include uPlot CSS from CDN");
    assert.ok(html.includes(".min.js"), "should include uPlot JS from CDN");
  });

  it("inlines projection data in a script tag", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    assert.ok(
      html.includes("<script>") || html.includes('<script type='),
      "should have an inline script tag"
    );
    assert.ok(
      html.includes("done_effort") || html.includes("doneEffort"),
      "should inline series data"
    );
    assert.ok(
      html.includes("2026-03-15"),
      "should inline date data from projection"
    );
  });

  it("renders five series labels", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    assert.ok(html.includes("Done Effort"), "should have done effort series");
    assert.ok(html.includes("Total Effort"), "should have total effort series");
    assert.ok(html.includes("Todo Effort"), "should have todo effort series");
    assert.ok(html.includes("Done Trend"), "should have done trend series");
    assert.ok(html.includes("Total Trend"), "should have total trend series");
  });

  it("renders observation window boundary", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    assert.ok(
      html.includes("2026-04-15"),
      "should reference observationEnd date"
    );
  });

  it("renders intersection marker when intersection exists and is in view", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    assert.ok(
      html.includes("2026-05-02"),
      "should show intersection date on chart"
    );
    assert.ok(
      html.includes("85"),
      "should show intersection effort value"
    );
  });

  it("does not render on-chart marker when intersection is out of view", () => {
    const html = renderViewer(
      outOfViewIntersectionRunConfig,
      sampleProjection
    );
    assert.ok(
      html.includes("2026-07-01"),
      "should show intersection date in metadata"
    );
  });

  it("renders warning banner when intersection is in the past", () => {
    const html = renderViewer(pastIntersectionRunConfig, sampleProjection);
    assert.ok(
      html.includes("warning") || html.includes("Warning"),
      "should have a warning element"
    );
    assert.ok(
      html.includes("past") || html.includes("Past"),
      "should mention past intersection"
    );
  });

  it("handles null intersection gracefully", () => {
    const html = renderViewer(nullIntersectionRunConfig, sampleProjection);
    assert.ok(
      html.includes("<!doctype html>"),
      "should still produce valid HTML"
    );
    assert.ok(
      html.includes("No intersection") || html.includes("no intersection") || html.includes("N/A"),
      "should indicate no intersection"
    );
  });

  it("populates metadata banner from run config", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    assert.ok(html.includes("PROJ-100"), "should show epic key");
    assert.ok(
      html.includes("acme.atlassian.net"),
      "should show Jira instance"
    );
    assert.ok(html.includes("2026-03-15"), "should show display window start");
    assert.ok(html.includes("2026-05-15"), "should show display window end");
    assert.ok(
      html.includes("2026-04-01"),
      "should show observation window start"
    );
    assert.ok(
      html.includes("2026-04-15"),
      "should show observation window end"
    );
    assert.ok(
      html.includes("deprecated"),
      "should show applied filter values"
    );
  });

  it("is a pure function (no side effects)", () => {
    const config = { ...sampleRunConfig };
    const projection = [...sampleProjection];
    const html1 = renderViewer(config, projection);
    const html2 = renderViewer(config, projection);
    assert.equal(html1, html2, "should return identical output for same input");
  });

  it("snapshot test: rendered HTML matches saved snapshot", () => {
    const html = renderViewer(sampleRunConfig, sampleProjection);
    const snapshotPath = new URL(
      "./__snapshots__/viewer.snap.html",
      import.meta.url
    );
    const expected = readFileSync(snapshotPath, "utf-8");
    assert.equal(
      html,
      expected,
      "rendered HTML diverged from snapshot — if intentional, regenerate with: npx tsx -e \"import {renderViewer} from './src/viewer/viewer.ts'; import {sampleRunConfig, sampleProjection} from './src/viewer/fixtures.ts'; process.stdout.write(renderViewer(sampleRunConfig, sampleProjection));\" > src/viewer/__snapshots__/viewer.snap.html"
    );
  });
});
