# Workspace lifecycle commands (devpod + on-disk clone).
# Mounted as the `ws` module by the project root justfile.

set working-directory := '..'

# Show available workspace commands
[private]
default:
    @just --list ws

# Create a fresh workspace with an isolated clone (new branch <name> from main, or check out <branch>)
new name branch="":
    @./.devcontainer/new-devpod.sh {{ name }} {{ branch }}

# Start (or restart) a workspace and push Claude creds. <name> resolves to $DEVPODS_ROOT/<name> (or 'main'); no <name> uses cwd
up name="":
    #!/usr/bin/env bash
    set -euo pipefail
    if [ -n "{{ name }}" ]; then
        WS_PATH=$(./.devcontainer/ws-resolve.sh resolve "{{ name }}")
        ./.devcontainer/push-credentials.sh "$WS_PATH"
    else
        ./.devcontainer/push-credentials.sh
    fi

# SSH into a workspace, landing in /workspace. Refreshes creds first. <name> resolves to a workspace (incl. 'main'); no <name> uses cwd
ssh name="":
    #!/usr/bin/env bash
    set -euo pipefail
    if [ -n "{{ name }}" ]; then
        WS_PATH=$(./.devcontainer/ws-resolve.sh resolve "{{ name }}")
    else
        WS_PATH=$(./.devcontainer/ws-resolve.sh resolve)
    fi
    ./.devcontainer/push-credentials.sh "$WS_PATH"
    WS=$(devpod list --output json | jq -r --arg path "$WS_PATH" '.[] | select(.source.localFolder == $path) | .id' | head -1)
    [ -n "$WS" ] || { echo "no devpod workspace for $WS_PATH" >&2; exit 1; }
    exec ssh -t "$WS.devpod" 'cd /workspace && exec $SHELL -l'

# List workspaces backed by clones of this repo (includes 'main' row when registered)
list:
    @./.devcontainer/list-devpods.sh

# Destroy a workspace (devpod + on-disk clone). Prompts for confirmation. 'main' is rejected
remove name:
    @./.devcontainer/remove-devpod.sh {{ name }}

# Record a path as the main workspace for this repo (defaults to repo top-level of cwd)
set-main path="":
    @./.devcontainer/ws-resolve.sh set-main {{ path }}

# Create or resume a workspace and jump straight into a Claude session. No <name> uses cwd; 'main' targets the registered main clone
claude name="" branch="":
    #!/usr/bin/env bash
    set -euo pipefail
    DEVPODS_DIR="${DEVPODS_ROOT:-$HOME/dev/devpods}"
    NAME="{{ name }}"
    if [ -z "$NAME" ] || [ "$NAME" = "main" ]; then
        WS_PATH=$(./.devcontainer/ws-resolve.sh resolve $NAME)
        ./.devcontainer/push-credentials.sh "$WS_PATH"
        WS=$(devpod list --output json | jq -r --arg path "$WS_PATH" '.[] | select(.source.localFolder == $path) | .id' | head -1)
        [ -n "$WS" ] || { echo "no devpod workspace for $WS_PATH" >&2; exit 1; }
        exec ssh -t "$WS.devpod" 'cd /workspace && exec $SHELL -lic claude'
    fi
    if [ -d "$DEVPODS_DIR/$NAME" ]; then
        ./.devcontainer/push-credentials.sh "$DEVPODS_DIR/$NAME"
    else
        ./.devcontainer/new-devpod.sh "$NAME" "{{ branch }}"
    fi
    exec ssh -t "$NAME.devpod" 'cd /workspace && exec $SHELL -lic claude'
