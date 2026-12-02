# ADR 0010 — Public website foundation

Use React, TypeScript and Vite in apps/website, independently of the Discord runtime. Preserve the approved V3 wordmark, favicon, editorial design and separate mobile reading order. No status badge or misleading published install command. Vite produces static assets; no backend, login, Discord token or control API is included. Existing repository documentation is linked until a versioned documentation system is selected. Prerendering and search are future work, not implied by a static SPA build. A separate authenticated console is deferred. Build and browser verification are required before deployment.

Node 22.12+ is the recommended development baseline; the repository already targets Node 22. Vite 6.4 is selected for compatibility with the existing toolchain. Dependencies must be installed and checked; the workspace lockfile is not yet committed.
