# Firewall (`init-firewall.sh`)

Template: `templates/init-firewall.sh`. Restricts outbound traffic to a whitelist.

## Always-included core domains

`api.anthropic.com`, `claude.ai`, `registry.npmjs.org`, `sentry.io`, `statsig.anthropic.com`, `statsig.com`, `mcp.<vendor>.com`, GitHub IPs (resolved at runtime).

Baked into the template. Don't list these in user-facing prompts: invites questions.

## Per-ecosystem additions

| Ecosystem | Domains |
|---|---|
| Gradle/Maven | `services.gradle.org`, `plugins.gradle.org`, `repo.maven.apache.org`, `repo1.maven.org` |
| npm/Node | `registry.npmjs.org` (core) |
| Bun | `bun.sh`, `bun.com` |
| PyPI | `pypi.org`, `files.pythonhosted.org` |
| crates.io | `crates.io`, `static.crates.io` |
| Go | `proxy.golang.org`, `sum.golang.org`, `storage.googleapis.com` |
| Docker Hub | `registry-1.docker.io`, `auth.docker.io`, `production.cloudflare.docker.com` |
| GHCR | `ghcr.io`, `pkg-containers.githubusercontent.com` |
| Adoptium | `api.adoptium.net` |
| Claude MCP | `mcp.atlassian.com`, `mcp.slack.com`, `mcp.figma.com`, `mcp.wiz.io`, `mcp.maxio.com`, `mcp.netsuite.com` (default; prune if MCP off) |

## Key behaviors (already in template; check before editing)

- **Docker DNS preservation**: extracts 127.0.0.11 rules before flush, restores after. Else DNS breaks.
- **GitHub IPs**: from `api.github.com/meta`, aggregated with `aggregate -q`.
- **host.docker.internal**: resolved + whitelisted for DooD+Testcontainers.
- **DNS failure**: WARN + continue (not exit). CDN CNAME chains not fully resolved by `dig +noall +answer A`.
- **FORWARD**: ACCEPT for DinD (nested containers route through host). DROP OK for DooD.
- **Verify**: `example.com` blocked, `api.github.com` reachable. Exit error on fail.

## Wiring in `devcontainer.json`

- `runArgs`: `--cap-add=NET_ADMIN`, `--cap-add=NET_RAW` (DooD/no-Docker) or `--privileged` (DinD; iptables in DinD needs it).
- `postStartCommand`: runs firewall every start.
- `waitFor`: `postStartCommand` so shell waits on firewall.
- Sudoers block from Dockerfile template stays in (already there when firewall packages are installed).
