# DISON

**Discord Integration and Service Orchestration Network**

Object-oriented Discord plugin framework and runtime by NEWLINES. One Core manages the Discord connection while independent Worker processes execute plugins. The name describes service orchestration; it does not imply multi-host clustering or a security sandbox.

## Development

TypeScript · Node.js 22 · pnpm workspace. Consumer packages target npm and pnpm; Bun and Yarn are outside the supported scope.

```sh
pnpm install
pnpm build
pnpm dison init
pnpm dison start --mock
```

See [running DISON](docs/RUNNING.md), [architecture](docs/ARCHITECTURE.md) and [roadmap](docs/ROADMAP.md). The project is pre-alpha; runtime code exists but full CI, consumer installation and live Discord verification are not yet confirmed. Packages are unpublished.

Apache-2.0.
