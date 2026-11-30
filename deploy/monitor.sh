#!/bin/bash
# 本番（VPS）の見張り（#76）。cron で 5 分ごとに動かす（docs/operations.md）。
#   - web の /api/health（DB まで届くか）と、worker が動いているか
#   - 取得の待ち行列の詰まり（30 分以上 queued のジョブ、または running が 2 時間を超える）
#   - web・worker のログに出たエラー（同じ内容は 24 時間に 1 回だけ知らせる）
# 知らせは Discord（.env の DISCORD_WEBHOOK_URL）。落ちたときは 1 回、直ったときも 1 回知らせる。
set -uo pipefail

DIR="${COMETRIX_DIR:-/srv/cometrix}"
cd "$DIR" || exit 1
STATE="$DIR/monitor-state"
mkdir -p "$STATE"
# .env は docker の書き方（値を引用符で囲まない）なので、シェルで読み込まずに必要な行だけ取り出す
DISCORD_WEBHOOK_URL=$(sed -n 's/^DISCORD_WEBHOOK_URL=//p' .env | tail -1)
TAG=$(cat current 2>/dev/null || echo none)
export TAG
COMPOSE=(docker compose -f compose.prod.yaml --env-file .env)
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3100/api/health}"

notify() {
  local text="[Cometrix] $1"
  if [ -z "${DISCORD_WEBHOOK_URL:-}" ]; then echo "$text"; return; fi
  local body
  body=$(python3 -c 'import json,sys; print(json.dumps({"content": sys.argv[1][:1900]}))' "$text")
  curl -fsS --max-time 10 -H 'content-type: application/json' -d "$body" "$DISCORD_WEBHOOK_URL" >/dev/null || true
}

# 状態が変わったときだけ知らせる（down → 1 回、up に戻ったら 1 回）
edge() {
  local name="$1" ok="$2" downmsg="$3" upmsg="$4" f="$STATE/$1.down"
  if [ "$ok" = 1 ]; then
    if [ -f "$f" ]; then rm -f "$f"; notify "✅ $upmsg"; fi
  else
    if [ ! -f "$f" ]; then date -u +%FT%TZ > "$f"; notify "⚠ $downmsg"; fi
  fi
}

# 1. 死活
body=$(curl -fsS --max-time 5 "$HEALTH_URL" 2>/dev/null || true)
[[ "$body" == *'"ok":true'* ]] && web_ok=1 || web_ok=0
edge web "$web_ok" "画面・API が応答しません（/api/health）。incident スキルで対応します。" "画面・API が戻りました。"

worker_running=$("${COMPOSE[@]}" ps --status running -q worker 2>/dev/null)
[ -n "$worker_running" ] && worker_ok=1 || worker_ok=0
edge worker "$worker_ok" "ワーカーが止まっています。分析が進みません。" "ワーカーが戻りました。"

# 2. 待ち行列の詰まり
q=$("${COMPOSE[@]}" exec -T db psql -U cometrix -d cometrix -At -c \
  "select count(*) filter (where status='queued' and created_at < now() - interval '30 minutes'),
          count(*) filter (where status='running' and updated_at < now() - interval '2 hours')
   from jobs" 2>/dev/null || echo "")
if [ -n "$q" ]; then
  IFS='|' read -r old_queued long_running <<<"$q"
  [ "${old_queued:-0}" -eq 0 ] && [ "${long_running:-0}" -eq 0 ] && queue_ok=1 || queue_ok=0
  edge queue "$queue_ok" "取得の待ち行列が詰まっています（30 分以上待ち ${old_queued} 件、2 時間以上進んでいない取得 ${long_running} 件）。" "取得の待ち行列が流れ始めました。"
fi

# 3. エラーのまとめ（直近 6 分。cron の間隔より少し長く見て取りこぼさない。同じ内容は 24 時間に 1 回）
find "$STATE" -name 'err-*' -mmin +1440 -delete 2>/dev/null
new=()
while IFS= read -r line; do
  [ -z "$line" ] && continue
  # 時刻や ID の数字を消して、同じ種類のエラーを 1 つにまとめる
  key=$(printf '%s' "$line" | sed -E 's/[0-9a-f]{8}-[0-9a-f-]{27}/<id>/g; s/[0-9]+/<n>/g' | sha1sum | cut -c1-16)
  [ -f "$STATE/err-$key" ] && continue
  touch "$STATE/err-$key"
  new+=("$line")
done < <("${COMPOSE[@]}" logs --no-color --no-log-prefix --since 6m web worker 2>/dev/null |
  grep -E '(^|[^a-z])(error|Error|ERROR|failed|Unhandled)' | cut -c1-300 | sort -u | head -20)
if [ "${#new[@]}" -gt 0 ]; then
  notify "新しいエラー ${#new[@]} 種類（同じものは 24 時間知らせません）:
$(printf -- '- %s\n' "${new[@]:0:5}")"
fi
exit 0
