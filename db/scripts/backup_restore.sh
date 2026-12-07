#!/usr/bin/env bash
set -euo pipefail

DB_URL="${DATABASE_URL:-postgresql://routesphere:devpass@localhost:5432/routesphere}"
BACKUP_DIR="${1:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP=$(date +%Y%m%d_%H%M%S)
DUMP_FILE="$BACKUP_DIR/routesphere_${STAMP}.dump"

echo "[1/3] Creating PostgreSQL custom-format backup -> $DUMP_FILE"
pg_dump "$DB_URL" -Fc -f "$DUMP_FILE"

echo "[2/3] Verifying archive integrity via pg_restore --list"
pg_restore --list "$DUMP_FILE" >/dev/null

echo "[3/3] Backup verified successfully ($DUMP_FILE)"
