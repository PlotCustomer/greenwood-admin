#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -x "$ROOT/.venv/bin/python" ]; then
  "$ROOT/scripts/install.sh"
fi

if [ ! -d "$ROOT/frontend/node_modules" ]; then
  cd "$ROOT/frontend"
  if [ -f package-lock.json ]; then npm ci; else npm install; fi
fi

cd "$ROOT/frontend"
npm run build

cd "$ROOT/backend"
"$ROOT/.venv/bin/python" manage.py collectstatic --noinput
