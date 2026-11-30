#!/bin/bash
# 主な操作の回数（#81）を見る。日ごと・操作ごとの数だけで、だれが使ったかは入っていない。
#   usage.sh [日数]            # 直近の合計を表示（既定 7 日）
#   usage.sh --notify [日数]   # 同じ内容を Discord に送る（cron で週 1 回、docs/operations.md）
# 操作の名前の意味は src/lib/usage.ts の USAGE_EVENTS。
set -euo pipefail

DIR="${COMETRIX_DIR:-/srv/cometrix}"
cd "$DIR"
NOTIFY=0
if [ "${1:-}" = "--notify" ]; then NOTIFY=1; shift; fi
DAYS="${1:-7}"
[[ "$DAYS" =~ ^[0-9]{1,3}$ ]] || { echo "日数は数字で指定してください" >&2; exit 2; }
TAG=$(cat current 2>/dev/null || echo none)
export TAG

rows=$(timeout 30 docker compose -f compose.prod.yaml --env-file .env exec -T db \
  psql -U cometrix -d cometrix -At -F ' ' -c \
  "select name, sum(count) from usage_counts
   where day >= (now() at time zone 'Asia/Tokyo')::date - ($DAYS - 1)
   group by name order by sum(count) desc, name")
text="直近 ${DAYS} 日の操作の回数
${rows:-（まだありません）}"

if [ "$NOTIFY" = 0 ]; then echo "$text"; exit 0; fi
URL=$(sed -n 's/^DISCORD_WEBHOOK_URL=//p' .env | tail -1)
[ -n "$URL" ] || { echo "$text"; exit 0; }
body=$(python3 -c 'import json,sys; print(json.dumps({"content": "[Cometrix] " + sys.argv[1][:1900], "allowed_mentions": {"parse": []}}))' "$text")
curl -fsS --max-time 15 -H 'content-type: application/json' -d "$body" "$URL" >/dev/null
