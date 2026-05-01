# Workspace lifecycle scripts

Templates: `templates/new-devpod.sh`, `templates/list-devpods.sh`, `templates/remove-devpod.sh`, `templates/workspace.justfile`.

## Why

By default `devpod up .` binds the workspace to the current clone. For multiple parallel branches in their own devpods (one per task, no stash dance), each needs its own on-disk clone. These scripts manage that lifecycle: an isolated clone under `$DEVPODS_ROOT/<name>` (default `~/dev/devpods/<name>`), a same-named devpod, push credentials in one shot.

## Drop locations

All four at `.devcontainer/`. `chmod +x` the three `.sh` files.

- `new-devpod.sh <name> [<branch>]`: shallow clone (`--filter=blob:none`) of `origin` into `$DEVPODS_ROOT/<name>`, creates branch `<name>` from main if no branch given, then `devpod up` + push credentials.
- `list-devpods.sh`: filters `devpod list` to only workspaces whose folder is a clone of the current repo's `origin`.
- `remove-devpod.sh <name>`: prompts, then `devpod delete --force` + `rm -rf` the on-disk clone.
- `workspace.justfile`: `just` module exposing `new`, `up`, `ssh`, `list`, `remove`, `claude` recipes that call the scripts. `ssh` uses the `<name>.devpod` SSH alias with `cd /workspace && exec $SHELL -l` to work around `devpod ssh` landing in `$HOME` instead of `workspaceFolder`. `claude <name> [branch]` chains new-or-resume with an SSH that execs `claude` directly: zero-to-REPL in one command.

## Wire into project `justfile`

```make
# Manage devpod workspaces (run `just ws` for subcommands)
mod ws '.devcontainer/workspace.justfile'
```

User runs `just ws new feat-x`, `just ws up feat-x`, `just ws ssh feat-x`, `just ws list`, `just ws remove feat-x`, or `just ws claude feat-x` to jump straight into a Claude session.

Without `just`: invoke the `.sh` scripts directly. Don't fabricate a Make/Taskfile equivalent without confirming.

## Constraints

- **Run from inside an existing clone.** Scripts read `git remote get-url origin` to know what to clone.
- `jq` required on host for `list`/`remove`.
- The clones live OUTSIDE the source tree (`$DEVPODS_ROOT`), so `git status` in the original clone never sees them.
