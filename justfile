# Project task runner. Run `just` to list recipes.

# Manage devpod workspaces (run `just ws` for subcommands)
mod ws '.devcontainer/workspace.justfile'

[private]
default:
    @just --list
