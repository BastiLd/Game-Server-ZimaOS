#!/usr/bin/env bash
# Starts the panel locally with a fake Docker and a fake Modrinth (no daemon,
# no internet needed). Panel: http://localhost:8899
set -euo pipefail
cd "$(dirname "$0")/.."
PY="${PY:-python3}"
rm -rf /tmp/fakedocker /tmp/cc-state && mkdir -p /tmp/cc-state
"$PY" -m uvicorn dev.fake_modrinth:app --port 8898 --log-level warning &
MOD_PID=$!
trap 'kill $MOD_PID 2>/dev/null || true' EXIT
CRAFTCONTROL_WEB_DIR="$PWD/web" CRAFTCONTROL_BACKUP_ROOT=/tmp/cc-state \
CRAFTCONTROL_VAULT_DIR="${CRAFTCONTROL_VAULT_DIR:-$PWD/vault-os/web/out}" \
CRAFTCONTROL_MODRINTH_BASE=http://127.0.0.1:8898/v2 NO_PROXY=127.0.0.1,localhost \
PYTHONPATH="dev/fakedocker" "$PY" -m uvicorn backend.main:app --port 8899
