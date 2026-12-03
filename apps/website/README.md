# DISON website

React + TypeScript + Vite. Public product homepage with the existing NEWLINES wordmark and restrained charcoal, ivory and muted green palette. The site reuses the actual NativeDiscord.ts and ControlPanel.ts source examples through Vite raw imports. Installation commands match the repository source installers; npm publication and live Discord QA remain pending.

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm website:dev
pnpm website:build
pnpm website:preview
```

One responsive content tree places installation before the expandable example on smaller screens. Platform controls select macOS/Linux or Windows commands. Documentation links resolve to repository guides.

The build writes apps/website/dist. Static hosting can serve this folder without a Node backend. The Website workflow builds and exercises the production output in Chromium at desktop, tablet and mobile widths, including navigation, OS selection, copy and example tabs. Screenshots are retained as workflow artifacts. Deployment is not configured; no DNS, runtime credentials or administrative endpoints are exposed.

## API reference and languages

The hash route #api and #api/<entry-id> provides a searchable API reference generated from TypeScript declarations. EN, JA, KO, RU and ES are supported via the language selector and ?lang= locale parameter. Code examples and identifiers remain in TypeScript; external GitHub guides are currently English. Internal runtime entry points are excluded. The build, typecheck and dev scripts run the TypeScript AST generator first. Update content/api-index.json only to select documented symbols; method signatures and source links are extracted from the SDK/protocol. Localized prose lives in locales/{en,ja,ko,ru,es}.json, examples in content/snippets. Missing or ambiguous symbols and mismatched locale keys fail generation. Restart the dev server after editing SDK declarations. All website-local imports use @/; @/examples/ points to repository examples. No external translation service is called.

## Integrated documentation

The website bundles the repository's Markdown documentation and license at build time. Navigate through `#docs` or `#docs/docs/INSTALLATION.md`. Relative links to bundled Markdown stay within the website; source-code and release links still open GitHub. The original English text is retained. The renderer supports headings, lists, tables, code fences, blockquotes and ordinary Markdown links, not arbitrary HTML or Mermaid diagram rendering. No runtime GitHub API or additional package is required.

Production deployment: build from the workspace root with `pnpm website:build` and upload `apps/website/dist/` to the Nginx `/dison/` directory. Relative assets and hash routes work under that prefix.

## Reference and translations

The documentation landing page opens a localized getting-started guide. Five languages cover the five curated guides (installation, development, architecture, DevTools/CLI, security) and the existing API group descriptions and UI. Full original Markdown specifications, ADRs and engineering records remain available in English, with an explicit language notice. Translated guides are maintained separately in content/guides.json and must be reviewed when upstream specifications change.

API generation preserves group descriptions and original examples, and adds per-symbol metadata extracted from the TypeScript AST. Parameters, explicit return annotations and JSDoc exception contracts are source-derived. A missing annotation or exception contract does not establish a type or guarantee that a call cannot fail. Examples remain group-level. Reference pages have a desktop index and on-page outline, with independently collapsible navigation on narrow screens.

## Social sharing and localized metadata

The website build generates `dist/og/dison-v1.png` (1200×630, existing DISON favicon centered on white) and `dist/_meta/{en,ja,ko,ru,es}.html` from `src/content/metadata.json`. The default index is English. The title and image use DISON branding; description and locale follow language preferences. No runtime GitHub access or image package is required.

Install `deploy/nginx/dison-language.conf` in `/etc/nginx/conf.d/` and include `deploy/nginx/dison-locations.conf` in the existing NEWLINES HTTPS server. Remove any older DISON location blocks before including the new snippet. Run `nginx -t` before reloading. The existing NEWLINES routes and TLS remain unchanged.

An explicit supported `?lang=ko` (or en/ja/ru/es) overrides the crawler's Accept-Language. Otherwise the first supported header token in listed order is used, ignoring q=0; English is the default. Hash routes are client-side, so social crawlers receive the DISON homepage preview. Messenger preview caches may require a refresh.
