# Node/Bun `node_modules` OS mismatch

## Symptom

Container dev server/build fails with `esbuild` / native module errors (wrong ELF class, exec format error, `Cannot find module '@esbuild/linux-...'`, esbuild crash on stdin). Sometimes only visible as "port X already in use" from a retry loop.

## Cause

`npm install` / `bun install` ran on **host** (macOS). Workspace bind-mounted -> host's `node_modules/` inside Linux container. Native deps (`esbuild`, `@swc/core`, `sharp`, `better-sqlite3`) ship OS-specific binaries (`darwin-arm64` vs `linux-arm64`). Linux loads macOS binary -> crash. Multi-arch base does NOT fix: mismatch is OS not arch.

## Fix

Mask each `node_modules/` with a container-owned named Docker volume. Source tree stays bind-mounted (live edits work); `node_modules/` is container-native.

For **any Node/Bun/npm/pnpm/yarn project**, one volume per `node_modules/`. Monorepo: one per subpackage that installs (root, `web/`, `checks/`, each workspace pkg):

```json
"mounts": [
    "source=<project>-node-modules-root-${devcontainerId},target=/workspace/node_modules,type=volume",
    "source=<project>-node-modules-web-${devcontainerId},target=/workspace/web/node_modules,type=volume"
]
```

Fresh named volumes owned by `root`. Non-root `node` user can't write until chown. Add chown to `postCreateCommand` **before** other logic, runs once on first creation:

```json
"postCreateCommand": "sudo chown -R node:node /workspace/node_modules /workspace/web/node_modules && <rest>"
```

Needs sudoers setup from Dockerfile template.

## Why not "just don't install on host"

One forgotten `bun install` reintroduces the bug. Volume overlay = immune.
