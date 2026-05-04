# Display window and observation window are distinct, with smart defaults

The chart's date range (**display window**, `[start, end]`) and the regression's fitting range (**observation window**, `[observationStart, observationEnd]`) are two independent inputs. Default observation: the last 21 days ending today. Default `observationEnd`: the day of the run.

## Why

Most projection tools conflate "what to show" with "what to fit on", which forces the user to choose between a long meaningful chart (many months of history visible) and a responsive regression (only the recent past, where the team's current pace lives). Separating them lets the chart tell the historical story while the regression reflects only recent velocity. The 21-day default smooths out the day-to-day volatility seen with shorter windows while still tracking recent pace.

## Consequences

- The `projection.json` records both windows explicitly, so a replay reconstructs the exact projection.
- The viewer draws a vertical marker at `observationEnd` so the reader can see where the data-driven curve ends and the extrapolation begins.
- A user wanting the simpler "fit on everything visible" behavior must override `observationStart`/`observationEnd` explicitly.
