#!/bin/sh
# Scheduled jobs for the self-hosted deployment (docs/deployment.md §5,
# docs/SECURITY_MONITORING_OPERATIONS.md). Runs in the `cron` container.
#   every minute      email:drain, blasts:run
#   every 15 minutes  security:run   (live security emails stay off unless SECURITY_ALERTS_ENABLED=true)
#   once per UTC day  maintenance    (also once at container start)
# Every job is idempotent, so a restart or a missed tick is harmless.
set -u

run() {
  if ! pnpm -s "$1"; then
    printf '{"level":"error","msg":"cron.job_failed","job":"%s","at":"%s"}\n' "$1" "$(date -u +%FT%TZ)"
  fi
}

tick=0
last_day=""
while :; do
  started=$(date +%s)
  run email:drain
  run blasts:run
  [ $((tick % 15)) -eq 0 ] && run security:run
  day=$(date -u +%F)
  if [ "$day" != "$last_day" ]; then
    run maintenance
    last_day=$day
  fi
  tick=$((tick + 1))
  elapsed=$(($(date +%s) - started))
  [ "$elapsed" -lt 60 ] && sleep $((60 - elapsed))
done
