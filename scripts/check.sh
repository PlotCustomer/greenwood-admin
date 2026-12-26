#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -x "$ROOT/.venv/bin/python" ]; then
  "$ROOT/scripts/install.sh"
fi

cd "$ROOT/backend"
"$ROOT/.venv/bin/python" manage.py check

cd "$ROOT/frontend"
npm run check
