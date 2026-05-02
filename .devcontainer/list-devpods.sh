#!/usr/bin/env bash
# List workspaces backed by clones of the current repo's origin.
#
# Output columns: NAME, PATH, DEVPOD.
#
# - The main row (NAME=main) is shown when ws-resolve.sh has a registered main
#   path for this origin. PATH is the registered main path; DEVPOD is the
#   devpod id whose localFolder matches that path, or empty if none.
# - Other rows show devpod workspaces whose localFolder is a clone of this
#   origin: NAME and DEVPOD are both the devpod id; PATH is the localFolder.
#
# Usage:
#   ./.devcontainer/list-devpods.sh

set -euo pipefail

command -v devpod >/dev/null || { echo "devpod CLI not found on PATH" >&2; exit 1; }
command -v jq >/dev/null || { echo "jq not found on PATH (brew install jq)" >&2; exit 1; }

ORIGIN=$(git remote get-url origin 2>/dev/null || true)
[ -n "$ORIGIN" ] || { echo "run from inside a clone of the target repo (no origin remote found)" >&2; exit 1; }

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
MAIN_PATH=$("$SCRIPT_DIR/ws-resolve.sh" read-main 2>/dev/null || true)
DEVPOD_LIST=$(devpod list --output json)

main_devpod_id_for() {
    local path="$1"
    [ -n "$path" ] || { echo ""; return 0; }
    jq -r --arg path "$path" '.[] | select(.source.localFolder == $path) | .id' <<<"$DEVPOD_LIST" | head -1
}

{
    printf 'NAME\tPATH\tDEVPOD\n'

    if [ -n "$MAIN_PATH" ]; then
        MAIN_DEVPOD=$(main_devpod_id_for "$MAIN_PATH")
        printf 'main\t%s\t%s\n' "$MAIN_PATH" "$MAIN_DEVPOD"
    fi

    jq -r '.[] | select(.source.localFolder != null) | "\(.id)\t\(.source.localFolder)"' <<<"$DEVPOD_LIST" \
        | while IFS=$'\t' read -r id folder; do
            ws_origin=$(git -C "$folder" remote get-url origin 2>/dev/null || true)
            [ "$ws_origin" = "$ORIGIN" ] || continue
            [ "$folder" != "$MAIN_PATH" ] || continue
            printf '%s\t%s\t%s\n' "$id" "$folder" "$id"
        done
} | column -t -s $'\t'
