# Plugin formats

All loaders normalize to PluginManifest before executing code. Required name, version (SemVer), api (supported range), main (directory/archive), optional author, description, depend, softdepend, permissions. Names restricted to safe identifiers; duplicate names rejected. Required dependencies topologically sorted; cycles rejected; optional missing dependencies allowed.

## Archive

ZIP with .dison extension: plugin.yml, manifest.json, dist/Main.mjs, resources/, LICENSES/. CLI bundles pure JS dependencies via esbuild, excludes @dison/sdk, generates hashes and format version. Hashes detect corruption, not authenticity. Reject absolute paths, traversal, symlinks, duplicate entries, excessive file counts, decompressed sizes and compression ratios. Extract into temporary directory then atomically promote content-addressed cache. Validate entrypoint inside root.

## Directory

plugins/Example/plugin.yml, src/Main.ts or compiled entry, resources/. Development dependencies installed by developer only. Never auto-install at runtime.

## Script

plugins/HelloWorld.ts, .js or .mjs. Parse leading DocBlock without executing source. Required @name, @version, @api; repeatable @depend, @softdepend, @permission; reject duplicate singleton tags. Compile TS with esbuild; typecheck separately for packaging. Cache key includes source/dependency content, compiler settings, SDK/API and compiler version. Reject unresolved dependencies. Native addons deferred. Loader toggles configurable. Resolve SDK through canonical worker-controlled import mapping or staged package layout; prove with installed-package integration tests before choosing. No source mutation.
