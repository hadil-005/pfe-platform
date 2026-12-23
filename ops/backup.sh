#!/usr/bin/env bash
# =====================================================
# ops/backup.sh: a complete backup (database + documents) with checksums.
# Run it every night from the server's crontab:
#   15 2 * * * cd /opt/pfe && ./ops/backup.sh >> backups/backup.log 2>&1
# Then COPY the "backups" folder to another machine: a backup that lives on the
# same disk as the platform does not survive the loss of that disk.
# =====================================================
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a

KEEP_DAYS="${KEEP_DAYS:-30}"
ROOT="${BACKUP_DIR:-./backups}"
DEST="$ROOT/$(date +%Y%m%d-%H%M%S)"
umask 077
mkdir -p "$DEST"

echo "[BACKUP] Database..."
docker compose exec -T mongo mongodump \
  --username pfe_backup --password "$MONGO_BACKUP_PASSWORD" --authenticationDatabase pfe \
  --db pfe --archive --gzip > "$DEST/mongo.archive.gz"

echo "[BACKUP] Documents..."
docker run --rm -v pfe_uploads:/data:ro -v "$PWD/$DEST":/backup alpine \
  tar czf /backup/uploads.tar.gz -C /data .

( cd "$DEST" && sha256sum mongo.archive.gz uploads.tar.gz > SHA256SUMS )

# Old backups are deleted after KEEP_DAYS days
find "$ROOT" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -exec rm -rf {} +
echo "[BACKUP] Done: $DEST"