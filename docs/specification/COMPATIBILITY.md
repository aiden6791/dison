# Compatibility

Separate Core, SDK, Plugin API and IPC protocol versions. Reject incompatible plugins without crashing Core. Use explicit SemVer ranges; document any shorthand. Patch fixes, minor additive changes, major breaking changes; publish migration guide and deprecation notices. Pre-1.0 contracts may change with documented migration. Test old fixture plugins against new Core. No npm publication without approval.

## Package-manager compatibility

Repository development uses pnpm 10.11.0 and workspace links. Public Core, SDK, CLI and Protocol packages must install from ordinary registry tarballs with both npm and pnpm. The initial packages use lockstep versions. Keep `@dison/cli` as the sole bin owner and install it explicitly in consumer applications and plugin development projects, rather than depending on transitive bin hoisting. The source workspace does not promise npm install compatibility.

Before release, build and pack with pnpm, check that no workspace/link/file dependency remains in published manifests, and install the exact archives in isolated npm and pnpm projects. Verify plugin project scaffolding, installed CLI, plugin build/validation, mock Core startup, enabled plugin state, status and graceful shutdown. No public registry publication is necessary to run this check. Both CI jobs must pass; live Discord and additional OS tests remain separate release gates.
