# CLI

Single bin owner @dison/cli; SDK and Core depend on CLI. CLI resolves installed Core at runtime without a static dependency.

Implemented development commands: start (--mock optional), stop, status, version, doctor, init [name], build [directory], validate [path], pack [directory], plugin list, plugin reload. Use --root to select an operating directory. Start runs in the foreground; status/stop use authenticated loopback control, not arbitrary process IDs. Build emits a bundled .mjs entry with @dison/sdk externalized. Validate checks directory manifests and entry points, or compiles a single-file script, without executing plugin code.

Planned commands: dev, plugin install/enable/disable/update/rollback. These require the archive loader and lifecycle management contracts before exposure. No global install or automatic runtime npm install. Verify npm and pnpm installed tarballs before publishing.
