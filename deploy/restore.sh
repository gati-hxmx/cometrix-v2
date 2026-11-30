#!/bin/bash
# バックアップから DB を戻す（#76）。web と worker を止めてから流し込み、終わったら起動し直す。
#
#   deploy/restore.sh backups/cometrix-YYYYMMDD-HHMM.sql.gz            # 本番の DB に戻す（今の中身は消える）
#   deploy/restore.sh --check backups/cometrix-YYYYMMDD-HHMM.sql.gz    # 別の空の DB に戻して件数だけ見る（練習）
set -euo pipefail

DIR="${COMETRIX_DIR:-/srv/cometrix}"
cd "$DIR"
TAG=$(cat current 2>/dev/null || echo none)
export TAG
COMPOSE=(docker compose -f compose.prod.yaml --env-file .env)

check=false
if [ "${1:-}" = "--check" ]; then check=true; shift; fi
file="${1:?使い方: restore.sh [--check] <バックアップの .sql.gz>}"
[ -f "$file" ] || { echo "ありません: $file" >&2; exit 1; }
gzip -t "$file"

psql_db() { "${COMPOSE[@]}" exec -T db psql -U cometrix -v ON_ERROR_STOP=1 -q "$@"; }

if $check; then
  trap 'psql_db -d postgres -c "drop database if exists cometrix_restore_check" >/dev/null 2>&1' EXIT
  psql_db -d postgres -c "drop database if exists cometrix_restore_check" -c "create database cometrix_restore_check"
  gzip -dc "$file" | psql_db -1 -d cometrix_restore_check
  echo "戻した DB の件数："
  psql_db -d cometrix_restore_check -At -c \
    "select 'jobs', count(*) from jobs union all select 'users', count(*) from users union all select 'chat_messages', count(*) from chat_messages"
  echo "OK（練習。本番の DB は変えていません）"
  exit 0
fi

read -r -p "本番の DB を $file の中身で置き換えます。今の中身は消えます。続けるなら yes: " ans
[ "$ans" = "yes" ] || { echo "やめました"; exit 1; }
"${COMPOSE[@]}" stop web worker
trap 'echo "戻せませんでした。DB は元のままです（1つの取引の中で行うため）。web と worker を起こすには: TAG=$TAG docker compose -f compose.prod.yaml --env-file .env up -d --pull never web worker" >&2' ERR
# 今の表をすべて消してから流し込む。全体を1つの取引にし、途中で失敗したら元のまま残す。
# バックアップのあとに足された表やマイグレーションの記録も消えるので、起動時の migrate が今の版の形まで進め直す
{
  echo "drop schema if exists drizzle cascade; drop schema public cascade; create schema public;"
  gzip -dc "$file"
} | psql_db -1 -d cometrix
trap - ERR
# 起動すると migrate が先に動き、今の版（current）のマイグレーションまで進める
"${COMPOSE[@]}" up -d --pull never web worker
echo "戻しました: $file"
