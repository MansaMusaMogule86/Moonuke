#!/bin/sh
# Daily logical backup (docs/runbook.md). Runs in the `backup` container.
# Writes /backups/divafans-YYYY-MM-DD.dump (custom format) and keeps
# BACKUP_KEEP_DAYS days. When the creator-upload volume is mounted at /data/media,
# also writes /backups/media-YYYY-MM-DD.tar and keeps MEDIA_KEEP_DAYS days (short
# on purpose: a file taken down for safety must not live on in old backups). Copy /backups off the server: a backup on the same disk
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
  if [ -d /data/media ]; then
    m="/backups/media-$(date -u +%F).tar"
    need=$(( $(du -sk /data/media | cut -f1) + 2097152 ))  # media size + 2 GB margin, in KB
    free=$(df -Pk /backups | awk 'NR==2 {print $4}')
    if [ "$free" -lt "$need" ]; then
      echo "media backup SKIPPED $m: ${free} KB free, need ${need} KB" >&2
    elif tar -cf "$m.part" -C /data/media --exclude=./tmp . && mv "$m.part" "$m"; then
      echo "media backup ok $m $(du -h "$m" | cut -f1)"
    else
      rm -f "$m.part"
      echo "media backup FAILED $m" >&2
    fi
    find /backups -name 'media-*.tar' -mtime +"${MEDIA_KEEP_DAYS:-3}" -delete
  fi
  sleep 86400
done
