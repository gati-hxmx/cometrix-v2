#!/bin/bash
# 本番（VPS）で新しい版に入れ替える（#12）。GitHub Actions の release が SSH で呼ぶ。手でも使える。
#
#   deploy/deploy.sh <TAG>        # TAG はイメージの版（main のコミット SHA）
#   deploy/deploy.sh --rollback   # 1つ前に動いていた版に戻す
#
# 入れ替えたあと /api/health が 60 秒以内に ok を返さなければ、前の版に戻して失敗で終わる。
# 置き場所：/srv/cometrix（compose.prod.yaml・.env・この台本）。版の記録は current と previous。
set -euo pipefail

DIR="${COMETRIX_DIR:-/srv/cometrix}"
cd "$DIR"
COMPOSE=(docker compose -f compose.prod.yaml --env-file .env)
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3100/api/health}"

current=$(cat current 2>/dev/null || true)
previous=$(cat previous 2>/dev/null || true)

if [ "${1:-}" = "--rollback" ]; then
  [ -n "$previous" ] || { echo "戻す版がありません" >&2; exit 1; }
  target="$previous"
else
  target="${1:?使い方: deploy.sh <TAG> | --rollback}"
fi
[[ "$target" =~ ^[0-9a-f]{7,40}$ ]] || { echo "TAG の形が違います: $target" >&2; exit 1; }

healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS --max-time 3 "$HEALTH_URL" | grep -q '"ok":true'; then return 0; fi
    sleep 2
  done
  return 1
}

up() {
  TAG="$1" "${COMPOSE[@]}" pull web worker migrate
  TAG="$1" "${COMPOSE[@]}" up -d --remove-orphans
}

echo "入れ替え: ${current:-なし} → $target"
up "$target"
if healthy; then
  if [ "$target" != "$current" ]; then
    [ -n "$current" ] && echo "$current" > previous
    echo "$target" > current
  fi
  docker image prune -f >/dev/null
  echo "OK: $target"
  exit 0
fi

echo "ヘルスチェックに失敗しました: $target" >&2
if [ -n "$current" ] && [ "$current" != "$target" ]; then
  echo "前の版に戻します: $current" >&2
  up "$current"
  healthy && echo "戻しました: $current" >&2 || echo "戻した版も応答しません。手で確かめてください" >&2
fi
exit 1
