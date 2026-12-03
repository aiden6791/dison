# DISON DevTools

Inspired by the developer workflow of [PocketMine-MP DevTools](https://github.com/pmmp/DevTools), implemented independently using DISON's existing CLI, bundler and archive validator. No extra package or runtime plugin is required. All commands run locally as the operator, not through Discord chat.

## Commands

- `dison devtools genplugin Example "Author"` — generate a TypeScript plugin project.
- `dison devtools makeplugin Example -o Example.dison` — build and pack a directory project.
- `dison devtools makeplugin Example.ts -o Example.dison` — compile and pack a DocBlock script.
- `dison devtools inspect Example.dison` — validate and display manifest, SHA-256 and file inventory.
- `dison devtools extractplugin Example.dison Extracted` — extract verified compiled contents to a new directory.
- `dison --root .runtime devtools listperms Example` — declared and active Core capability grants.
- `dison --root .runtime devtools checkperm Example discord.message.reply` — check one Core grant.
- `dison --root .runtime devtools handlers message` — active event subscriptions matching a partial event name.
- `dison --root .runtime devtools handlersbyplugin Example` — event subscriptions for one plugin.

Build-and-pack uses the existing format 1 archive. Extraction cannot recover original TypeScript source because DISON archives carry bundled JavaScript, resources, licenses and metadata. It never overwrites an existing output directory or archive. SHA-256 validates archive integrity, not publisher identity. Directory and single-script loaders are already built into Core; use ordinary plugin reload after compiling changes. No automatic dependency installation, arbitrary remote filesystem command, or Discord chat-based build is added.

Permission diagnostics query the existing authenticated local control endpoint. They report declared and active framework grants, not a Discord member's effective channel permissions. Event diagnostics report one Core subscription per plugin and event, not individual callbacks inside a worker. Disabled or revoked generations have no active grants or subscriptions.

## Watch and test

`dison --root .runtime devtools watch plugins/Example` polls source and manifest changes, builds with the existing atomic compiler, and reloads the selected installed directory plugin. Use a disposable development runtime, not production. Failed builds do not request reload; runtime activation can still fail and is not automatically rolled back. Ctrl-C stops watching. `dison devtools test Example.ts scenario.json` uses a disposable worker, actual IPC, and assertions on message/interaction replies or event dispatch. No live Gateway is connected. Only DocBlock scripts and compiled archives are supported. Scenarios are trusted local code and cannot validate Discord REST permissions.
