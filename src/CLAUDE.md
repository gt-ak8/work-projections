# CLI tests

`cli.test.ts` spawns the CLI binary once per case. Always invoke it with `bun <cliPath>`, never `npx tsx`/`node`/`tsx`. `npx tsx` boots npm + node + tsx every call (~700ms each), which turns the suite from ~2s into ~30s.

When adding a new spawn helper in this folder, use:

```ts
execFileAsync("bun", [cliPath, ...args], { timeout: 30_000 });
```
