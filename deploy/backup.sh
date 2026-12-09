#!/bin/sh
# Daily logical backup (docs/runbook.md). Runs in the `backup` container.
# Writes /backups/divafans-YYYY-MM-DD.dump (custom format) and keeps
# BACKUP_KEEP_DAYS days. Copy /backups off the server: a backup on the same disk
# as the database does not survive losing the VPS.
set -eu
KEEP=${BACKUP_KEEP_DAYS:-14}
while :; do
  f="/backups/divafans-$(date -u +%F).dump"
  if pg_dump --format=custom --file "$f.part" && mv "$f.part" "$f"; then
    echo "backup ok $f $(du -h "$f" | cut -f1)"
  else
    rm -f "$f.part"
    echo "backup FAILED $f" >&2
  fi
  find /backups -name 'divafans-*.dump' -mtime +"$KEEP" -delete
  sleep 86400
done
