#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGDATA="${PLOT_PGDATA:-$ROOT/.plot/pgdata}"
PGPORT="${PLOT_PG_PORT:-5432}"
PGHOST="127.0.0.1"

run_pg() {
  if [ "$(id -u)" -eq 0 ]; then
    su -s /bin/bash postgres -c "$*"
  else
    bash -lc "$*"
  fi
}

if ! pg_isready -h "$PGHOST" -p "$PGPORT" >/dev/null 2>&1; then
  mkdir -p "$PGDATA" "$ROOT/.plot"
  if [ "$(id -u)" -eq 0 ]; then
    chown -R postgres:postgres "$PGDATA"
  fi
  if [ ! -f "$PGDATA/PG_VERSION" ]; then
    run_pg "initdb -D '$PGDATA' --auth=trust --username=postgres" >/dev/null
    {
      echo "listen_addresses = '127.0.0.1'"
      echo "port = $PGPORT"
      echo "unix_socket_directories = '/tmp'"
    } >> "$PGDATA/postgresql.conf"
  fi
  if [ "$(id -u)" -eq 0 ]; then
    touch "$ROOT/.plot/postgres.log"
    chown postgres:postgres "$ROOT/.plot/postgres.log"
  fi
  run_pg "pg_ctl -D '$PGDATA' -l '$ROOT/.plot/postgres.log' -o '-p $PGPORT -k /tmp' start" >/dev/null
  for _ in $(seq 1 30); do
    if pg_isready -h "$PGHOST" -p "$PGPORT" >/dev/null 2>&1; then
      break
    fi
    sleep 0.5
  done
fi

if ! psql -h "$PGHOST" -p "$PGPORT" -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='greenwood'" 2>/dev/null | grep -q 1; then
  createdb -h "$PGHOST" -p "$PGPORT" -U postgres greenwood 2>/dev/null || true
fi
