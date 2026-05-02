#!/usr/bin/env bash
# Push host Claude Code credentials into a DevPod workspace, and inject GH_TOKEN.
#
# Reads the Claude Code credential from the macOS Keychain, ensures the workspace
# is up with GH_TOKEN sourced from `gh auth token` via process substitution (no
# on-disk file), and writes the credential to /home/node/.claude/.credentials.json
# inside.
#
# Prerequisites:
#   - macOS host (uses `security`)
#   - Logged into Claude Code on the host at least once: `claude` then /login
#   - Logged into gh on the host: `gh auth login`
#   - `devpod`, `gh`, and `jq` on PATH
#
# Usage:
#   ./.devcontainer/push-credentials.sh                  # current directory
#   ./.devcontainer/push-credentials.sh <workspace-path> # explicit workspace folder

set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
WORKSPACE_PATH="${1:-}"
if [ -z "$WORKSPACE_PATH" ]; then
    WORKSPACE_PATH=$("$SCRIPT_DIR/ws-resolve.sh" resolve)
fi

CREDS=$(security find-generic-password -s "Claude Code-credentials" -w 2>/dev/null || true)
[ -n "$CREDS" ] || { echo "No Claude Code creds in macOS Keychain. Run 'claude' and login on host first." >&2; exit 1; }

gh auth token >/dev/null 2>&1 || { echo "gh not logged in on host. Run 'gh auth login' first." >&2; exit 1; }

devpod up "$WORKSPACE_PATH" --open-ide=false \
    --workspace-env-file <(gh auth token | sed 's/^/GH_TOKEN=/')

WS=$(devpod list --output json \
    | jq -r --arg path "$WORKSPACE_PATH" '.[] | select(.source.localFolder == $path) | .id' \
    | head -1)
[ -n "$WS" ] || { echo "Workspace not found after devpod up" >&2; exit 1; }

ssh -T -o LogLevel=ERROR "$WS.devpod" 'umask 077 && cat > /home/node/.claude/.credentials.json' <<<"$CREDS"
unset CREDS
