# ADR 0024 — Source installers and local launchers

Before registry publication, provide root installer.sh and installer.cmd entry points to a common Node installer. Require Node 22.12+ within the Node 22 series and npm. Use npm exec with the exact pnpm workspace pin; verify its version and install the frozen lockfile. Build runtime packages only and bootstrap .runtime/ without overwriting existing files. Check the default Core lock and serialize installer invocations. Do not install globally, elevate privileges, start a bot or obtain credentials.

Local dison.sh and dison.cmd launchers invoke the built CLI with .runtime/ as the default operating directory. Installation requires a complete source checkout. Stop all running instances before rebuilding; this is not a transactional updater. A dedicated CI matrix tests the actual platform entry points, config/data preservation and mock startup/shutdown. Public package installation remains a separate release gate.
