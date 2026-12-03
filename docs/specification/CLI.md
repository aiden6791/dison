# CLI

The single bin owner is @dison/cli. CLI resolves Core dynamically. Use --root to select an operating directory.

## Runtime

- start [--mock], stop, status, version, doctor
- console: interactive local console; help, status, plugin list/info/enable/disable/reload, logs [count], stop, exit
- logs [count]: last 1–200 lines from core.log

## Plugin management

- plugin list / plugin info <name>: live state and metadata
- plugin enable <name> / plugin disable <name>: persist operator policy
- plugin reload [name]: reload a single worker, or the full set if omitted
- plugin install <archive> / plugin update <archive>: validated managed .dison files, Core stopped
- plugin backups <name>: available backup versions and SHA-256 digests, Core stopped
- plugin rollback <name> <digest>: restore a backed-up archive, Core stopped
- plugin uninstall <name>: remove managed active archive after backup, Core stopped

Required active dependents block disable/reload. Enable requires enabled dependencies. Single reload cannot change dependency metadata. The package manager never removes loose scripts/directories or plugin data. Updates are not live transactions and do not imply successful activation; start Core and inspect status. See ADR 0025.

## Development

init [name], build [directory], validate [path], pack [directory]. Build bundles the plugin with @dison/sdk and discord.js externalized. No automatic runtime npm install. Public publication requires approval.

## DevTools

Use `dison devtools --help` for the local developer toolkit. Commands cover scaffolding, build-and-pack from a source directory or DocBlock script, verified archive extraction and inspection, active capability grants, and event subscriptions. The existing built-in directory and script loaders are reused. See [DevTools](../DEVTOOLS.md) for examples and limits.

## Plugin repository

`dison repository search catalog.json [query]` lists exact versions from an operator-provided JSON catalog. `dison repository download catalog.json Name 1.0.0 -o Name.dison` downloads one pinned version over HTTPS, validates the bounded archive, SHA-256 and manifest, and does not overwrite files. Use the existing stopped-Core `plugin install/update/rollback` commands to activate archives. No central registry, publisher trust/signature service or automatic updates are provided. A catalog is trusted operator input; a checksum alone is not publisher authentication.
