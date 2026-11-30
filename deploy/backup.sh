#!/bin/bash
# 本番の DB を毎日バックアップする（#76）。cron で 1 日 1 回（docs/operations.md）。
#   backups/cometrix-YYYYMMDD-HHMM.sql.gz を作り、14 日より古いものを消す。失敗したら Discord に知らせる。
# 戻すときは deploy/restore.sh。
set -euo pipefail

DIR="${COMETRIX_DIR:-/srv/cometrix}"
cd "$DIR"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
mkdir -p backups
chmod 700 backups
TAG=$(cat current 2>/dev/null || echo none)
export TAG
out="backups/cometrix-$(date +%Y%m%d-%H%M).sql.gz"

fail() {
  set +e
  local url
  url=$(sed -n 's/^DISCORD_WEBHOOK_URL=//p' .env | tail -1)
  rm -f "$out.tmp"
  if [ -n "$url" ]; then
    curl -fsS --max-time 10 -H 'content-type: application/json' \
      -d '{"content":"[Cometrix] ⚠ DB のバックアップに失敗しました。VPS の /srv/cometrix で backup.sh を確かめてください。"}' \
      "$url" >/dev/null
  fi
}
# 失敗したら知らせて、そこで止める（古いバックアップを消す手前まで進ませない）
trap 'fail; exit 1' ERR

docker compose -f compose.prod.yaml --env-file .env exec -T db \
  pg_dump -U cometrix -d cometrix --no-owner --clean --if-exists | gzip -9 > "$out.tmp"
# 壊れた・途中で切れたファイルを残さない（pg_dump は最後に完了の行を書く）
gzip -t "$out.tmp"
gzip -dc "$out.tmp" | tail -n 5 | grep -q 'PostgreSQL database dump complete'
mv "$out.tmp" "$out"
chmod 600 "$out"
find backups -name 'cometrix-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
echo "OK: $out ($(du -h "$out" | cut -f1))"
