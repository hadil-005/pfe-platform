#!/usr/bin/env bash
# =====================================================
# ops/restore.sh <backup folder>: REPLACES the database and the documents
# with the content of a backup. Example:  ./ops/restore.sh backups/20270105-021500
# Rehearse it on a test machine BEFORE you need it.
# =====================================================
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="${1:?Usage: ./ops/restore.sh <backup folder>}"
set -a; . ./.env; set +a

read -r -p "This REPLACES the database and the documents with $SRC. Type RESTORE to continue: " answer
[ "$answer" = "RESTORE" ] || { echo "Cancelled."; exit 1; }

( cd "$SRC" && sha256sum -c SHA256SUMS )   # refuses a damaged backup

docker compose stop web api
docker compose exec -T mongo mongorestore \
  --username pfe_admin --password "$MONGO_MIGRATE_PASSWORD" --authenticationDatabase pfe \
  --nsInclude 'pfe.*' --drop --archive --gzip < "$SRC/mongo.archive.gz"

docker run --rm -v pfe_uploads:/data -v "$PWD/$SRC":/backup:ro alpine sh -c \
  'rm -rf /data/* /data/.[!.]* 2>/dev/null; tar xzf /backup/uploads.tar.gz -C /data && chown -R 1000:1000 /data'

docker compose --profile tools run --rm migrate
docker compose up -d api web
echo "[RESTORE] Done."