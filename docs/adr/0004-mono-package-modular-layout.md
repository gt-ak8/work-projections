# Mono-package with strict modular folder layout (no workspaces)

The repo is a single `package.json` with a strict folder convention (`src/engine`, `src/classifier`, `src/sources/{jira,snapshot}`, `src/output`, `src/cli`, `src/viewer`, `src/index.ts`) and a single public-API barrel at `src/index.ts`. We do not use Bun workspaces or split into multiple packages.

## Why

Workspaces add real friction (lockfile coordination, inter-package versioning, duplicate scripts) that pays off only when packages are consumed independently. We have one consumer (the CLI) plus the future programmatic API exposed from the same package. A folder-layout discipline gives us 90% of the modularity benefit at 10% of the cost. We can migrate to workspaces the day a separate consumer wants `engine` without the Jira deps.

## Consequences

- `src/index.ts` is the only public surface; deep imports from outside the package are forbidden by convention.
- Module boundaries are enforced by review and naming, not by package.json walls.
- Splitting into workspaces later is a non-breaking change for any consumer that imports from the package root.
