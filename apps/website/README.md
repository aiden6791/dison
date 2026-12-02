# DISON website

React + TypeScript + Vite. This private workspace is the public product homepage, not the runtime or the administration console. Its initial layout and PNG brand assets come from the approved V3 mockup. Desktop and mobile content order are separate; installation precedes the expandable code example on mobile. No promotional status badges.

From the repository root (Node 22, pnpm 10.11.0):

```sh
pnpm install
pnpm website:dev
pnpm website:build
pnpm website:preview
```

The build writes apps/website/dist. Static hosting can serve that folder without a Node backend. No deployment is configured. Existing documentation links point to the repository; a dedicated versioned static documentation site and SEO/prerendering are future decisions. Keep the documentation source in docs/ until its contracts are verified. Do not expose runtime credentials or control endpoints here. The console belongs to a separate authenticated application when implemented.

The site uses the approved raster wordmark and favicon, not a newly generated brand. Vector master assets and actual mobile browser tests remain pending. Validate source commands against the runtime before public release.
