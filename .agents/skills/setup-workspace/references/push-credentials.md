# Push credentials script (`push-credentials.sh`)

Template: `templates/push-credentials.sh`.

## What it does

DevPod workspace starts without host Claude login or `gh` token. Script:

1. Pulls Claude cred from macOS Keychain (`security find-generic-password -s "Claude Code-credentials"`).
2. Runs `devpod up` with `--workspace-env-file <(gh auth token | sed 's/^/GH_TOKEN=/')` so `GH_TOKEN` is injected into the workspace env via process substitution (no on-disk file). `gh` reads `GH_TOKEN` with highest precedence, so `gh auth status` works inside the workspace without `hosts.yml`.
3. Writes Claude cred to `/home/node/.claude/.credentials.json` over SSH via the workspace's `devpod` SSH alias.

Nothing touches host FS.

## Drop location

`.devcontainer/push-credentials.sh`, `chmod +x`.

- Accepts an optional workspace path argument so lifecycle scripts can target out-of-tree clones; defaults to `$PWD`.
- The lifecycle `justfile` module (see `lifecycle-scripts.md`) wraps it as `just ws up [name]`.

## Manual wiring (no lifecycle scripts)

If lifecycle scripts not in scope, wire as a single recipe in the project task runner. With `just`:

```make
push-credentials:
    ./.devcontainer/push-credentials.sh
```

Skip if no runner.

## Constraints

- **macOS only.** Uses `security` CLI. Linux/Windows need different source (e.g. read `~/.claude/.credentials.json`).
- **Host must `/login` first.** Else Keychain entry missing, script exits.
- **Host must `gh auth login` first.** Else `gh auth token` fails, script exits.
- **Rerun after workspace recreate.** Creds and `GH_TOKEN` live only in workspace.
- **Rerun after host token rotation.** `--workspace-env` values persist across `devpod up` calls; re-pass on every `up` to refresh.

## Scope

Do NOT expand into general dotfile sync. Git identity and SSH keys have own mechanisms (`.gitconfig` bind-mount, SSH agent forwarding).
