# External proxy hostname via Traefik

**Not a generated file.** A `devcontainer.json` add-on for users running a Traefik reverse proxy on the host (e.g. `*.localhost` -> Docker). Gives every workspace a stable, IDE-independent external URL like `http://astro.<project>.localhost/`.

## Patch `runArgs` in `devcontainer.json`

```json
"runArgs": [
    "--cap-add=NET_ADMIN",
    "--cap-add=NET_RAW",
    "--network=traefik",
    "--label=traefik.enable=true",
    "--label=traefik.docker.network=traefik",
    "--label=traefik.http.routers.<svc>-${devcontainerId}.rule=Host(`<svc>.${localWorkspaceFolderBasename}.localhost`)",
    "--label=traefik.http.routers.<svc>-${devcontainerId}.entrypoints=web",
    "--label=traefik.http.services.<svc>-${devcontainerId}.loadbalancer.server.port=<DEV_SERVER_PORT>"
]
```

Add to `containerEnv` so the dev server can log its public URL:

```json
"<SVC>_PROXY_HOST": "<svc>.${localWorkspaceFolderBasename}.localhost"
```

## Notes

- `<svc>` is the service name (e.g. `astro`, `api`); one router/service block per port.
- `devcontainer.json` has no shared-variable mechanism between `runArgs` labels and `containerEnv`, so the literal hostname appears twice. Add a comment near the block.
- Requires the user to run a Traefik instance attached to a `traefik` Docker network. Out of scope for this skill.
- Dev server must still bind to `0.0.0.0:<port>`.
