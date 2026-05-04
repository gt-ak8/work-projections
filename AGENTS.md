# Agents

How AI coding agents should work in this repo.

## Runtime

Always use `bun` to run scripts, tests, and the CLI. Do not use `npm`/`npx`/`node`/`tsx` — bun is the project's runtime, handles `.ts` natively, and boots ~10× faster, which matters for the CLI e2e tests that spawn the binary per case.

Examples: `bun run src/cli.ts ...`, `bun install`. For the test suite, use `bun run test` (wraps `vitest run`) — never `npm test`. To run a single test file, use `bun run vitest run path/to/file.test.ts` (or `bunx vitest run ...`) — never `npx vitest`.

## Agent skills

### Issue tracker

GitHub Issues at `gt-ak8/work-projections` (via `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
