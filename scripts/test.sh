#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -x "$ROOT/.venv/bin/python" ]; then
  "$ROOT/scripts/install.sh"
fi

if [ -z "${DATABASE_URL:-}" ]; then
  "$ROOT/scripts/ensure_postgres.sh"
  export DATABASE_URL="postgres://postgres@127.0.0.1:5432/greenwood"
fi

cd "$ROOT/backend"
"$ROOT/.venv/bin/python" manage.py test
