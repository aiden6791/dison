# Installation

The source installer supports macOS/Linux via installer.sh and Windows Command Prompt via installer.cmd. The Installer workflow tests these entry points on GitHub-hosted operating systems. This is a development installation, not a released binary or a system service.

## Prerequisites

- Node.js 22.12 or later within the Node 22 series, with npm.
- A complete DISON source checkout and access to the npm registry.
- No global pnpm installation is required. The installer invokes the exact workspace packageManager pin through npm exec.

Clone the repository, change into it and run the appropriate installer. The scripts resolve paths relative to their own location.

```sh
git clone https://github.com/aiden6791/dison.git
cd dison
./installer.sh
```

On Windows Command Prompt, run installer.cmd instead.

The installer checks prerequisites, installs the frozen workspace lockfile, builds the four runtime packages, initializes .runtime/ and runs the CLI doctor. It does not build the website, install globally, elevate privileges, request credentials or automatically start Core. A nonzero exit means installation failed.

## Running

Use ./dison.sh (macOS/Linux) or dison.cmd (Windows) with start --mock, status, plugin list, plugin reload, stop or version. The launchers default to .runtime/. Run start in a foreground terminal and control it from a separate terminal. Configure .runtime/.env and dison.yml before live use; see LIVE-QA.md.

## Reinstallation

Stop all DISON processes using the checkout before running the installer again. A .runtime/runtime/core.lock prevents installation while the default runtime appears active. Bootstrap does not overwrite existing configuration, environment files or plugin data. The installer does not fetch newer source, remove existing plugins, perform transactional upgrades, or roll back partially completed builds. It is not an online updater.

## Troubleshooting

- Node missing or unsupported: install Node 22 LTS from nodejs.org.
- Registry/install failure: verify npm registry access and retry from the same checkout; do not disable frozen-lockfile verification.
- Existing Core lock: verify that Core has stopped before removing a stale lock.
- Existing .install-lock directory: verify no installer is running before removing the empty stale directory.
- CLI not built: rerun the installer and inspect the first error.
- On POSIX, if executable bits were lost, run bash installer.sh and bash dison.sh.

For manual development builds, see RUNNING.md. npm package publication is pending.
