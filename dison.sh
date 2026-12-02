#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

if [ ! -f "$ROOT/packages/cli/dist/main.js" ]; then
  printf '%s\n' 'DISON is not built. Run installer.sh first.' >&2
  exit 1
fi

if [ -e "$ROOT/.install-lock" ]; then
  printf '%s\n' 'Installation lock exists. Finish installation before running DISON.' >&2
  exit 1
fi

exec node "$ROOT/packages/cli/dist/main.js" --root "$ROOT/.runtime" "$@"
