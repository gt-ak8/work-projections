---
name: setup-workspace
description: Set up a DevPod workspace for the current project, based on the official Anthropic Claude Code devcontainer. Produces a Dockerfile, devcontainer.json, firewall script, optional credential/proxy plumbing, and workspace lifecycle commands (new/list/remove/up) wired into the project's task runner. Use when the user says "setup workspace", "create devcontainer", "setup devcontainer", "setup devpod", or wants a containerized AI-assisted dev environment.
---

# Setup Workspace

Create `.devcontainer/` for DevPod CLI (no VS Code) plus on-disk workspace lifecycle scripts. Optional firewall restricts outbound traffic to a whitelist.

Templates live in `templates/`. Detail for opt-in features lives in `references/`: load each one only when the matching feature is enabled.

## Phase 1: Discover

1. **Languages/runtimes**:
   - Java/Kotlin: `build.gradle.kts`, `gradle.properties`, `gradle/libs.versions.toml`, `build-logic/` (look for `JavaLanguageVersion.of(...)` or `sourceCompatibility`)
   - Node.js: `package.json` `engines.node`, `.nvmrc`, `.node-version`
   - Python: `pyproject.toml`, `.python-version`, `Pipfile`
   - Go: `go.mod`
   - Rust: `rust-toolchain.toml`, `Cargo.toml`
2. **Build tools**: `gradlew`/`mvnw` = self-bootstrapping, no global install. npm/pnpm/yarn: check lockfiles.
3. **Task runners**: `justfile`, `Makefile`, `Taskfile.yml`. Lifecycle scripts integrate cleanly with `just` via a module; otherwise wire manually.
4. **Docker**: `docker-compose.yml`, Testcontainers, container build tasks.
5. **Registries**: Maven Central, npm, PyPI, crates.io. For firewall.
6. **Dev servers**: Astro/Vite/Next/Nuxt/Storybook/backend API. Check `package.json` scripts, framework configs (`astro.config.*`, `vite.config.*`, `next.config.*`), README. Note ports.
7. **Timezone**: default `Europe/Paris`.

## Phase 2: Ask user

1. **Docker strategy**: none / DooD (shares host daemon, lighter) / DinD (isolated, privileged). Default none if no Docker detected. DinD only if multiple parallel devpods.
2. **Firewall**: include or not. If yes, ask only for project-specific adds (e.g. `bun.sh`, Maven Central). Core Claude/GitHub domains always included automatically: don't list them. Detail in `references/firewall.md`.
3. **Dev server access**: confirm detected ports. Per port: `forwardPorts` only (auto-mapped to free host port via IDE Ports panel) or external Traefik proxy hostname (stable URL, see `references/traefik-proxy.md`).
4. **Claude credentials transfer**: macOS-only push-credentials script. Default yes on macOS. See `references/push-credentials.md`.
5. **Workspace lifecycle scripts**: new/list/remove on-disk clones + devpods, optionally wired as a `ws` module in the project's `justfile`. Default yes. See `references/lifecycle-scripts.md`.
6. **Extra tools**: CLIs, DB clients, cloud SDKs.

## Phase 3: Generate

### 3.1 `Dockerfile`

Template: `templates/Dockerfile`.

- **Base**: `node:20`. Needed for Claude Code even if project is not Node.
- **Runtimes**: replace `--- LANGUAGE RUNTIMES ---` with installs (JDK via Adoptium API, Python via deadsnakes, Go via tarball). Arch-aware: detect `dpkg --print-architecture`.
- **Task runners**: replace `--- TASK RUNNERS ---`.
- **Build caches**: add dirs to `mkdir -p` and `chown` (e.g. `/home/node/.gradle`, `/home/node/.cargo`).
- **No firewall**: drop `iptables ipset iproute2 dnsutils aggregate` from apt-get, drop firewall COPY + sudoers block.

Don't change unless asked:

| Pattern | Why |
|---|---|
| Starship prompt | Light, no git indexing in big repos |
| Claude native installer w/ retry | More reliable than npm; retry handles flaky CDN |
| Inline `.zshrc` | Full control: fzf, Starship, locale, history, terminfo fallback |
| UTF-8 locale | Avoids encoding issues in builds/tests |
| `ncurses-term` | Terminfo for ghostty/kitty/alacritty |
| `DEVCONTAINER=true` | Detection flag |
| `EDITOR=nano`, `VISUAL=nano` | Git editor default |
| npm global in `/usr/local/share/npm-global` | Avoids perm issues |
| `git` apt package | In-container git for branch ops, fresh-clone helpers |
| `alias claude='claude --allow-dangerously-skip-permissions'` | Surfaces bypass-permissions ("yolo") as a Shift+Tab toggle in-session. Safe because the container is the trust boundary (firewall, isolated network). Escape with `\claude` or `command claude`. |
| `COPY claude-user-memory.md /usr/local/share/claude/CLAUDE.md` | Stages a default user-level `CLAUDE.md` outside the `.claude` volume so `postCreateCommand` can copy it in on first start, surviving volume-shadowing. Edit `templates/claude-user-memory.md` to set the per-project default. |

Claude is installed via the **native installer** (`curl -fsSL https://claude.ai/install.sh | bash`), not npm. More reliable; retry handles flaky CDN.

### 3.2 `devcontainer.json`

Template: `templates/devcontainer.json`.

- **`name`**: project name.
- **`features`**: `docker-outside-of-docker:1` or `docker-in-docker:2`. **Omit block if none**.
- **`runArgs`**: `--cap-add=NET_ADMIN,NET_RAW` for no-Docker-feature or DooD+firewall. `--privileged` for DinD+firewall. Traefik proxy adds more, see `references/traefik-proxy.md`.
- **`mounts`**: replace `<project>`. Add build caches (Gradle, Cargo registry, pip, bun at `/home/node/.bun/install/cache`). Use `${devcontainerId}` for per-instance; omit for shared caches. Bind-mount `${localEnv:HOME}/.gitconfig` read-only, `${localEnv:HOME}/.config/gh` read-only, and `/run/host-services/ssh-auth.sock` for git identity + GitHub CLI auth + SSH agent forwarding. The `gh` mount requires the user to be logged in on the host (`gh auth login`); `gh auth login`/`refresh` from inside the container will fail because the mount is read-only. Node/Bun projects need extra `node_modules` volumes, see `references/node-modules-volume.md`.
- **`containerEnv`**: project env (`GRADLE_USER_HOME`, `GOPATH`, `CARGO_HOME`, `SSH_AUTH_SOCK=/ssh-agent`). Keep `TESTCONTAINERS_HOST_OVERRIDE` if DooD+Testcontainers. **Drop if no Docker feature**.
- **`postCreateCommand`**: inits Claude onboarding config + seeds `~/.ssh/known_hosts` for github.com so the first `git push` doesn't prompt + copies the staged `/usr/local/share/claude/CLAUDE.md` into `~/.claude/CLAUDE.md` (the `.claude` volume mount shadows the image-baked file, hence the copy on every create). Keep.
- **`postStartCommand`**: runs firewall every start. Drop if no firewall.
- **`waitFor`**: `postStartCommand` so shell waits on firewall. Drop if no firewall.
- **`forwardPorts` + `portsAttributes`**: one entry per confirmed port:
  ```json
  "forwardPorts": [4321],
  "portsAttributes": {
      "4321": { "label": "Astro dev", "onAutoForward": "notify" }
  }
  ```
  IDEs (VS Code, Cursor, JetBrains) auto-map to free host port per workspace. **Remind: bind dev server to `0.0.0.0`** (`astro dev --host`, `vite --host`, `next dev -H 0.0.0.0`). `localhost` inside container = unreachable from host.

Don't include `customizations.vscode` unless asked. Target is DevPod CLI.

### 3.3 Optional add-ons

Load the matching reference and apply it.

| Feature | Reference | Load when |
|---|---|---|
| Firewall (`init-firewall.sh`) | `references/firewall.md` | Phase 2 Q2 = yes |
| Push credentials script | `references/push-credentials.md` | Phase 2 Q4 = yes |
| Workspace lifecycle scripts | `references/lifecycle-scripts.md` | Phase 2 Q5 = yes |
| Traefik external proxy hostname | `references/traefik-proxy.md` | Phase 2 Q3 = traefik on any port |
| Node/Bun `node_modules` volume overlay | `references/node-modules-volume.md` | Project uses npm/pnpm/yarn/bun |

## Phase 4: Verify

Tell the user:

```
devpod up . --ide none
```

DevPod defaults to auto-launching VS Code. To disable: per-command `--ide none`, or globally `devpod ide use none`. Attach: `devpod ssh <workspace>`.

`devcontainer.json` omits `customizations.vscode` on purpose: no VS Code extensions even if user attaches VS Code later.

Verify inside container:

1. Runtime version (`java -version`, `node --version`, `python --version`)
2. `docker info` (if Docker feature)
3. Task runner (`just --version`)
4. `claude --version`
5. `curl https://example.com` rejected (if firewall)
6. Build (`./gradlew tasks`, `npm install`, `cargo build`) succeeds through firewall
7. `git fetch` succeeds (SSH agent forwarded, github.com in known_hosts)
8. `gh auth status` shows host login (config bind-mount working)

If dev server forward:

9. Start dev server bound to `0.0.0.0`. Attach IDE + check Ports panel, OR (if proxy) hit `http://<svc>.<project>.localhost/`.

If credentials script:

10. From host: `just ws up` (or `.devcontainer/push-credentials.sh`). Inside workspace: `claude` should be logged in (no `/login`).

If lifecycle scripts:

11. `just ws new test-1` from host. Confirm `$DEVPODS_ROOT/test-1` exists, devpod is up, `git status` inside shows branch `test-1`. Then `just ws remove test-1` to clean up.
