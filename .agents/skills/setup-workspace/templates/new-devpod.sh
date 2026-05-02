#!/usr/bin/env bash
# Create a fresh devpod workspace with an isolated clone of this repo.
#
# Each invocation produces a self-contained checkout under $DEVPODS_ROOT/<name>,
# clones origin with --filter=blob:none for fast startup, optionally checks out
# (or creates) a branch, then brings the devpod up without launching an IDE.
#
# Usage:
#   ./.devcontainer/new-devpod.sh <name>                # new branch <name> from main
#   ./.devcontainer/new-devpod.sh <name> <branch>       # check out existing <branch>
#
# Env:
#   DEVPODS_ROOT  Workspace root (default: ~/dev/devpods)
#
# Requires: git, devpod (must be run from inside an existing clone of this repo).

set -euo pipefail

NAME="${1:-}"
BRANCH="${2:-}"
DEVPODS_ROOT="${DEVPODS_ROOT:-$HOME/dev/devpods}"

[ -n "$NAME" ] || { echo "usage: $0 <name> [<branch>]" >&2; exit 2; }
[[ "$NAME" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "name must be DNS-safe ([a-z0-9-], start alphanumeric): $NAME" >&2; exit 2; }
[ "$NAME" != "main" ] || { echo "name 'main' is reserved (the main clone is the original repo, not a devpod workspace)" >&2; exit 2; }

command -v devpod >/dev/null || { echo "devpod CLI not found on PATH" >&2; exit 1; }

ORIGIN=$(git remote get-url origin 2>/dev/null || true)
[ -n "$ORIGIN" ] || { echo "run from inside a clone of the target repo (no origin remote found)" >&2; exit 1; }

WORKSPACE="$DEVPODS_ROOT/$NAME"
[ ! -e "$WORKSPACE" ] || { echo "workspace already exists: $WORKSPACE" >&2; exit 1; }

mkdir -p "$DEVPODS_ROOT"

if [ -n "$BRANCH" ]; then
    echo "Cloning $ORIGIN ($BRANCH) into $WORKSPACE..."
    git clone --filter=blob:none --single-branch --branch "$BRANCH" "$ORIGIN" "$WORKSPACE"
else
    echo "Cloning $ORIGIN (main) into $WORKSPACE..."
    git clone --filter=blob:none --single-branch --branch main "$ORIGIN" "$WORKSPACE"
    git -C "$WORKSPACE" checkout -b "$NAME"
fi

echo "Bringing up devpod workspace and pushing Claude credentials..."
"$(dirname "$0")/push-credentials.sh" "$WORKSPACE"

echo
echo "Workspace ready: $WORKSPACE"
echo "Enter container:  just ws ssh $NAME"
