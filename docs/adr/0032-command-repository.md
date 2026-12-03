# ADR 0032 — Command expansion and pinned repository client

Subcommands are one level deep. Autocomplete is a dedicated scoped response, not a regular interaction or an actor-authorized REST invocation. The same grant and generation rules apply. Validate choice count and type in Core. A slow autocomplete may yield an empty response; do not submit a second response.

Catalog input is local and operator-approved. Downloads require an exact version, HTTPS without redirects, bounded bytes, expected SHA-256 and a validated archive matching name and version. Installation and updates remain separate stopped-Core operations. Never imply checksum validation proves a publisher is trustworthy. Packaged resources are copied only to the owning plugin resource directory without overwrites.
