#!/usr/bin/env bash
# Destroy a devpod workspace and remove its host clone folder.
#
# Stops and deletes the devpod workspace (--force, even if running), then
# removes $DEVPODS_ROOT/<name> from disk. Prompts for confirmation before
# either destructive step. No-op if neither exists.
#
# Usage:
#   ./.devcontainer/remove-devpod.sh <name>
#
# Env:
#   DEVPODS_ROOT  Workspace root (default: ~/dev/devpods)

set -euo pipefail

NAME="${1:-}"
DEVPODS_ROOT="${DEVPODS_ROOT:-$HOME/dev/devpods}"

[ -n "$NAME" ] || { echo "usage: $0 <name>" >&2; exit 2; }
[ "$NAME" != "main" ] || { echo "refusing to remove main: it is the original clone, not a devpod-managed workspace. delete the clone manually if you really want to." >&2; exit 2; }

command -v devpod >/dev/null || { echo "devpod CLI not found on PATH" >&2; exit 1; }
command -v jq >/dev/null || { echo "jq not found on PATH (brew install jq)" >&2; exit 1; }

WORKSPACE="$DEVPODS_ROOT/$NAME"

WS_EXISTS=0
devpod list --output json | jq -e --arg id "$NAME" '.[] | select(.id == $id)' >/dev/null && WS_EXISTS=1 || true

FOLDER_EXISTS=0
[ -d "$WORKSPACE" ] && FOLDER_EXISTS=1

if [ "$WS_EXISTS" -eq 0 ] && [ "$FOLDER_EXISTS" -eq 0 ]; then
    echo "Nothing to remove for '$NAME': no devpod workspace and no folder at $WORKSPACE" >&2
    exit 1
fi

echo "Will destroy:"
[ "$WS_EXISTS" -eq 1 ] && echo "  - devpod workspace: $NAME"
[ "$FOLDER_EXISTS" -eq 1 ] && echo "  - folder:           $WORKSPACE"
read -p "Continue? [y/N] " -r REPLY
[[ "$REPLY" =~ ^[Yy]$ ]] || { echo "Aborted."; exit 0; }

if [ "$WS_EXISTS" -eq 1 ]; then
    echo "Deleting devpod workspace..."
    devpod delete "$NAME" --force
fi

if [ "$FOLDER_EXISTS" -eq 1 ]; then
    echo "Removing $WORKSPACE..."
    rm -rf "$WORKSPACE"
fi

echo "Removed $NAME"
