#!/usr/bin/env bash
# Workspace name/path resolver and state-file owner for `just ws` recipes.
#
# Subcommands:
#   resolve [<name>]   Print absolute path of the resolved workspace.
#                      With <name>: $DEVPODS_ROOT/<name> (or registered main path for "main").
#                      Without: derive from cwd via git rev-parse --show-toplevel.
#                      Auto-registers main on first run from a main-eligible cwd.
#   name [<name>]      Print canonical short name ("main" or "<X>") for the resolved workspace.
#   set-main [<path>]  Record <path> (default: repo top-level of cwd) as main for this origin.
#   state-path         Print absolute path of the state file.
#   read-main          Print the registered main path for this origin (empty if unset).
#
# State file: $DEVPODS_ROOT/.ws-state.json, keyed by origin URL:
#   { "<origin>": { "main": "<absolute-path>" } }
#
# Env:
#   DEVPODS_ROOT  Workspace root (default: ~/dev/devpods).
#
# Requires: git, jq.

set -euo pipefail

DEVPODS_ROOT="${DEVPODS_ROOT:-$HOME/dev/devpods}"
STATE_FILE="$DEVPODS_ROOT/.ws-state.json"
NAME_RE='^[a-z0-9][a-z0-9-]*$'

die() { echo "$*" >&2; exit 1; }

require_jq() { command -v jq >/dev/null || die "jq not found on PATH (brew install jq)"; }

# Portable absolute-path: cd+pwd for existing paths, readlink fallback otherwise.
abs_path() {
    local p="$1"
    if [ -e "$p" ]; then
        (cd "$p" 2>/dev/null && pwd) || readlink -f "$p"
    else
        echo "$p"
    fi
}

# Repo top-level of the directory the user is currently in.
cwd_top_level() {
    git -C "$PWD" rev-parse --show-toplevel 2>/dev/null
}

# Origin of a given repo path.
origin_of() {
    git -C "$1" remote get-url origin 2>/dev/null
}

# Origin of the project this ws helper belongs to. In production, this is the
# origin of the repo containing this script. Tests may override via
# WS_PROJECT_ORIGIN to pin an expected origin without depending on a real
# remote. Used both as the state-file key and to validate cwd origin matches.
project_origin() {
    if [ -n "${WS_PROJECT_ORIGIN:-}" ]; then echo "$WS_PROJECT_ORIGIN"; return 0; fi
    local script_dir
    script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
    git -C "$script_dir" remote get-url origin 2>/dev/null
}

ensure_state_file() {
    require_jq
    mkdir -p "$DEVPODS_ROOT"
    [ -f "$STATE_FILE" ] || echo '{}' > "$STATE_FILE"
}

read_main_for_origin() {
    local origin="$1"
    [ -f "$STATE_FILE" ] || { echo ""; return 0; }
    require_jq
    jq -r --arg o "$origin" '.[$o].main // ""' "$STATE_FILE"
}

write_main_for_origin() {
    local origin="$1" path="$2"
    ensure_state_file
    local tmp
    tmp=$(mktemp "$STATE_FILE.XXXXXX")
    jq --arg o "$origin" --arg p "$path" '.[$o] = ((.[$o] // {}) + { main: $p })' "$STATE_FILE" > "$tmp"
    mv "$tmp" "$STATE_FILE"
}

# Is the absolute path exactly $DEVPODS_ROOT/<single-component>?
devpods_child_name() {
    local abs="$1"
    local root_abs
    root_abs=$(abs_path "$DEVPODS_ROOT")
    case "$abs" in
        "$root_abs"/*)
            local rest="${abs#"$root_abs"/}"
            case "$rest" in
                */*) echo "" ;;
                *) echo "$rest" ;;
            esac
            ;;
        *) echo "" ;;
    esac
}

# Resolve a workspace from cwd. Echoes the absolute path. Auto-registers main when applicable.
resolve_from_cwd() {
    local top
    top=$(cwd_top_level) || die "not inside a git repo. pass <name> explicitly (or 'main')."
    [ -n "$top" ] || die "not inside a git repo. pass <name> explicitly (or 'main')."
    top=$(abs_path "$top")

    local name
    name=$(devpods_child_name "$top")
    if [ -n "$name" ]; then
        echo "$top"
        return 0
    fi

    local origin proj
    origin=$(origin_of "$top" || true)
    proj=$(project_origin || true)
    [ -n "$origin" ] || die "cwd has no git origin. pass <name> explicitly (or 'main')."
    [ -n "$proj" ] || die "could not determine this repo's origin."
    [ "$origin" = "$proj" ] || die "cwd is a clone of '$origin', not this project ('$proj'). pass <name> explicitly (or 'main')."

    ensure_state_file
    local registered
    registered=$(read_main_for_origin "$origin")
    if [ -z "$registered" ]; then
        write_main_for_origin "$origin" "$top"
        echo "$top"
        return 0
    fi
    if [ "$registered" = "$top" ]; then
        echo "$top"
        return 0
    fi
    die "main is registered at $registered; run 'just ws set-main' from the desired main clone to re-point."
}

resolve_with_name() {
    local name="$1"
    if [ "$name" = "main" ]; then
        local origin registered
        origin=$(project_origin || true)
        [ -n "$origin" ] || die "could not determine this repo's origin."
        registered=$(read_main_for_origin "$origin")
        [ -n "$registered" ] || die "main is not registered. run 'just ws set-main' from the main clone, or invoke a ws command from there first."
        echo "$registered"
        return 0
    fi
    [[ "$name" =~ $NAME_RE ]] || die "name must be DNS-safe ([a-z0-9-], start alphanumeric): $name"
    echo "$DEVPODS_ROOT/$name"
}

cmd_resolve() {
    local name="${1:-}"
    if [ -n "$name" ]; then resolve_with_name "$name"; else resolve_from_cwd; fi
}

cmd_name() {
    local name="${1:-}"
    local path
    path=$(cmd_resolve "$name")
    if [ -n "$name" ]; then
        echo "$name"
        return 0
    fi
    # No name passed: derive from path. Either it's $DEVPODS_ROOT/<X> or registered main.
    local child
    child=$(devpods_child_name "$path")
    if [ -n "$child" ]; then echo "$child"; else echo "main"; fi
}

cmd_set_main() {
    local path="${1:-}"
    if [ -z "$path" ]; then
        local top
        top=$(cwd_top_level) || die "not inside a git repo. pass <path> explicitly."
        [ -n "$top" ] || die "not inside a git repo. pass <path> explicitly."
        path="$top"
    fi
    [ -d "$path" ] || die "not a directory: $path"
    path=$(abs_path "$path")

    local origin proj
    origin=$(origin_of "$path" || true)
    proj=$(project_origin || true)
    [ -n "$origin" ] || die "$path is not a git repo with an origin."
    [ -n "$proj" ] || die "could not determine this repo's origin."
    [ "$origin" = "$proj" ] || die "$path is a clone of '$origin', not this project ('$proj')."

    local root_abs
    root_abs=$(abs_path "$DEVPODS_ROOT")
    case "$path" in
        "$root_abs"/*) die "refusing to set-main to a path under DEVPODS_ROOT ($DEVPODS_ROOT): $path" ;;
        "$root_abs") die "refusing to set-main to DEVPODS_ROOT itself" ;;
    esac

    write_main_for_origin "$origin" "$path"
    echo "main set to $path"
}

cmd_state_path() { echo "$STATE_FILE"; }

cmd_read_main() {
    local origin
    origin=$(project_origin || true)
    [ -n "$origin" ] || die "could not determine this repo's origin."
    read_main_for_origin "$origin"
}

main() {
    local sub="${1:-}"
    [ -n "$sub" ] || die "usage: $0 {resolve|name|set-main|state-path|read-main} [args]"
    shift
    case "$sub" in
        resolve)    cmd_resolve "$@" ;;
        name)       cmd_name "$@" ;;
        set-main)   cmd_set_main "$@" ;;
        state-path) cmd_state_path ;;
        read-main)  cmd_read_main ;;
        *) die "unknown subcommand: $sub" ;;
    esac
}

main "$@"
