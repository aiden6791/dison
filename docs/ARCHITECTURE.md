# Architecture

DISON is an object-oriented Discord plugin framework and runtime inspired by PMMP/Bukkit. One Core owns Discord Gateway and token; each plugin runs in a separate Node child process. SDK exposes resource proxies and a scoped DiscordAdapter; IPC transports validated DTOs, never discord.js objects. Native discord.js builders, constants and types are reused directly in plugins. The Core supplies the pinned runtime dependency, owns the Gateway and delegates Discord operations to discord.js.

## Packages

- protocol: schemas, DTOs, version negotiation, errors; no other workspace dependencies.
- cli: protocol + tooling; resolves installed Core entry point at runtime, no static SDK/Core dependency.
- sdk: protocol + CLI dependency for developer command availability; no Core dependency.
- core: SDK + protocol + CLI; Discord gateway, loaders, supervision.
  Use a single CLI bin owner; verify npm and pnpm installed tarballs, not only workspace symlinks. Scope @dison is provisional until ownership verified.

## Runtime

Bootstrap → configuration → lock → discovery → validation/dependency ordering → compile/extract → worker handshake → onLoad → gateway ready → onEnable → command sync → ready. Shutdown reverses dependency order, drains requests, cleans resources, terminates workers and releases lock. Failed plugin does not prevent unrelated plugins running. Required dependents are disabled. No automatic npm install.
