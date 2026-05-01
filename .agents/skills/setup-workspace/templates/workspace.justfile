# Workspace lifecycle commands (devpod + on-disk clone).
# Mounted as the `ws` module by the project root justfile:
#     mod ws '.devcontainer/workspace.justfile'

set working-directory := '..'

# Show available workspace commands
[private]
default:
    @just --list ws

# Create a fresh workspace with an isolated clone (new branch <name> from main, or check out <branch>)
new name branch="":
    @./.devcontainer/new-devpod.sh {{ name }} {{ branch }}

# Start (or restart) a workspace and push Claude creds. <name> resolves to $DEVPODS_ROOT/<name>; no <name> uses current folder
up name="":
    #!/usr/bin/env bash
    set -euo pipefail
    if [ -n "{{ name }}" ]; then
        ./.devcontainer/push-credentials.sh "${DEVPODS_ROOT:-$HOME/dev/devpods}/{{ name }}"
    else
        ./.devcontainer/push-credentials.sh
    fi

# SSH into a workspace, landing in /workspace. <name> resolves to a devpod workspace; no <name> uses current folder
ssh name="":
    #!/usr/bin/env bash
    set -euo pipefail
    if [ -n "{{ name }}" ]; then
        WS="{{ name }}"
    else
        WS=$(devpod list --output json | jq -r --arg pwd "$PWD" '.[] | select(.source.localFolder == $pwd) | .id' | head -1)
        [ -n "$WS" ] || { echo "No devpod workspace found for $PWD. Run 'just ws up' first." >&2; exit 1; }
    fi
    exec ssh -t "$WS.devpod" 'cd /workspace && exec $SHELL -l'

# List workspaces backed by clones of this repo
list:
    @./.devcontainer/list-devpods.sh

# Destroy a workspace (devpod + on-disk clone). Prompts for confirmation
remove name:
    @./.devcontainer/remove-devpod.sh {{ name }}

# Create or resume a workspace and jump straight into a Claude session
claude name branch="":
    #!/usr/bin/env bash
    set -euo pipefail
    DEVPODS_DIR="${DEVPODS_ROOT:-$HOME/dev/devpods}"
    if [ -d "$DEVPODS_DIR/{{ name }}" ]; then
        ./.devcontainer/push-credentials.sh "$DEVPODS_DIR/{{ name }}"
    else
        ./.devcontainer/new-devpod.sh {{ name }} {{ branch }}
    fi
    exec ssh -t "{{ name }}.devpod" 'cd /workspace && exec $SHELL -lic claude'
