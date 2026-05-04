# Distribute via git install with a `prepare` build step

`forecast` is installed by colleagues with `bun install -g github:gt-ak8/work-projections` (or the `npm` equivalent). The repo is public on GitHub. There is no npm publish step; the `bin` field points to `dist/cli.js`, which a `prepare` script (`tsc -p tsconfig.build.json`) builds at install time. Users only need plain Node ≥22 — no Bun, no global build tools.

## Why

The audience is engineers in our org. We want one copy-pasteable install command, no release flow, and no Bun prereq for end users (most have Node, few have Bun). Git installs let `npm`/`bun` clone the repo and run `prepare` against the installer's local `node_modules`, so `tsc` and `commander` are available transparently. The maintainer pushes to `main`; new installers get the new version on their next install.

## Considered alternatives

- **Ship raw `.ts` as the bin** — rejected: would require every user to have Bun or Node ≥23.6 on their machine. Today's source happens to have no Bun-specific APIs, so this constraint is purely about the file extension.
- **Commit `dist/` to git** — rejected: built output drifts from source between commits, and reviewers have to skim large generated diffs.
- **Publish to npm (public or GitHub Packages)** — rejected: introduces the release flow we explicitly want to avoid (versioning discipline, release notes, registry auth) for marginal benefit on an internal tool.
- **Compiled standalone binary via `bun build --compile` + GitHub Releases** — rejected: per-platform binaries, manual release uploads, and a separate update channel; overkill for the audience.

## Consequences

- Every install runs `tsc` locally, so installs are a few seconds slower than fetching a pre-built tarball.
- `main` must always build cleanly — a broken `prepare` breaks every new installer. CI runs the same `tsc -p tsconfig.build.json` on every PR and on push to `main` to catch this before it ships.
- There is no version channel. Users upgrade by re-running the install command; there are no tags or release notes. Acceptable for an internal tool with a small user base.
- The shebang on the built `dist/cli.js` is `#!/usr/bin/env node`; nothing in the runtime path requires Bun.
