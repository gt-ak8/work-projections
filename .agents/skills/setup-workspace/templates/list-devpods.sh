#!/usr/bin/env bash
# List devpod workspaces backed by clones of the current repo's origin.
#
# Filters `devpod list` to only show workspaces whose local folder is a git
# clone with the same origin URL as the repo this script is run from.
#
# Usage:
#   ./.devcontainer/list-devpods.sh

set -euo pipefail

command -v devpod >/dev/null || { echo "devpod CLI not found on PATH" >&2; exit 1; }
command -v jq >/dev/null || { echo "jq not found on PATH (brew install jq)" >&2; exit 1; }

ORIGIN=$(git remote get-url origin 2>/dev/null || true)
[ -n "$ORIGIN" ] || { echo "run from inside a clone of the target repo (no origin remote found)" >&2; exit 1; }

{
    printf 'NAME\tPATH\n'
    devpod list --output json \
        | jq -r '.[] | select(.source.localFolder != null) | "\(.id)\t\(.source.localFolder)"' \
        | while IFS=$'\t' read -r id folder; do
            ws_origin=$(git -C "$folder" remote get-url origin 2>/dev/null || true)
            if [ "$ws_origin" = "$ORIGIN" ]; then
                printf '%s\t%s\n' "$id" "$folder"
            fi
        done
} | column -t -s $'\t'
