# Each run produces a self-contained, timestamped run directory

Every `forecast run` creates `./projections/<YYYY-MM-DD_HH-MM-SS>[_<label>]/` containing three files: `snapshot.json` (source data), `projection.json` (the **projection** — run config, daily series with regression trends, and intersection; everything the viewer needs to render the chart), and `viewer.html` (interactive chart, data inlined from the projection at write time). Nothing is written elsewhere; nothing in the directory references a path outside it.

## Why

A run is a unit of analysis the user wants to keep, share, compare against, and re-open weeks later. Self-contained directories mean: zip and email it, commit it as evidence, diff two runs to see how a projection drifted, replay the engine from `snapshot.json` without re-fetching. The timestamped name avoids collisions and gives natural chronological sorting.

## Consequences

- The viewer inlines its data and depends only on uPlot from CDN — opening the HTML works as long as the network is available the first time.
- Any future artifact (logs, alternative renderings) goes inside the run directory, not in a separate global location.
- Cleaning up disk usage is the user's responsibility (we never delete old runs).
