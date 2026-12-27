#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -x "$ROOT/.venv/bin/python" ] || [ ! -d "$ROOT/frontend/node_modules" ]; then
  "$ROOT/scripts/install.sh"
fi

if [ ! -f "$ROOT/backend/greenwood/static/webui/.vite/manifest.json" ]; then
  "$ROOT/scripts/build.sh"
fi

if [ -z "${DATABASE_URL:-}" ]; then
  "$ROOT/scripts/ensure_postgres.sh"
  export DATABASE_URL="postgres://postgres@127.0.0.1:5432/greenwood"
fi

cd "$ROOT/backend"
"$ROOT/.venv/bin/python" manage.py migrate --noinput
"$ROOT/.venv/bin/python" manage.py ensure_roles
if [ ! -f "$ROOT/backend/staticfiles/webui/.vite/manifest.json" ]; then
  "$ROOT/.venv/bin/python" manage.py collectstatic --noinput >/dev/null
fi

HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-8000}"
exec "$ROOT/.venv/bin/gunicorn" greenwood_admin.wsgi:application \
  --bind "${HOST}:${PORT}" \
  --workers "${WEB_CONCURRENCY:-2}" \
  --access-logfile - \
  --error-logfile -
