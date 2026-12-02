#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' 'DISON requires Node.js 22 LTS. Install it from https://nodejs.org/' >&2
  exit 1
fi

exec node "$ROOT/scripts/install.mjs" "$@"
