#!/bin/bash
# 本番（VPS）で新しい版に入れ替える（#12）。GitHub Actions の release が SSH で呼ぶ。手でも使える。
#
#   deploy.sh <TAG>        # TAG はイメージの版（main のコミット SHA）。GHCR にログインした状態で呼ぶ
#   deploy.sh --rollback   # 1つ前に動いていた版に戻す（VPS に残っているイメージを使い、取得しない）
#
# 入れ替え（マイグレーション → web・worker の起動）に失敗するか、ヘルスチェック（web が DB に届き、
# worker が動いている）が通らなければ、前の版に戻して失敗で終わる。最初の公開には戻す版がない。
# 置き場所：/srv/cometrix（compose.prod.yaml・.env・この台本）。版の記録は current と previous。
set -euo pipefail

DIR="${COMETRIX_DIR:-/srv/cometrix}"
cd "$DIR"
COMPOSE=(docker compose -f compose.prod.yaml --env-file .env)
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3100/api/health}"
IMAGES=(ghcr.io/gati-hxmx/cometrix-v2-web ghcr.io/gati-hxmx/cometrix-v2-worker)

current=$(cat current 2>/dev/null || true)
previous=$(cat previous 2>/dev/null || true)

if [ "${1:-}" = "--rollback" ]; then
  [ -n "$previous" ] || { echo "戻す版がありません" >&2; exit 1; }
  target="$previous"
  pull=false
else
  target="${1:?使い方: deploy.sh <TAG> | --rollback}"
  pull=true
fi
[[ "$target" =~ ^[0-9a-f]{7,40}$ ]] || { echo "TAG の形が違います: $target" >&2; exit 1; }

# web が DB まで届き、worker が動いているか。30 回まで確かめる（最大で数分）
healthy() {
  local body
  for _ in $(seq 1 30); do
    body=$(curl -fsS --max-time 3 "$HEALTH_URL" 2>/dev/null || true)
    # worker は 5 秒あけて 2 回続けて動いているときだけ通す（起動直後に落ちて再起動を繰り返す場合を見逃さない）
    if [[ "$body" == *'"ok":true'* ]] &&
      [ -n "$(TAG="$1" "${COMPOSE[@]}" ps --status running -q worker)" ] &&
      sleep 5 &&
      [ -n "$(TAG="$1" "${COMPOSE[@]}" ps --status running -q worker)" ]; then
      return 0
    fi
    sleep 2
  done
  return 1
}

# 取得していないイメージは取らずに、VPS にあるものだけで起動する（手での戻しは GHCR に入れないため）
start() {
  TAG="$1" "${COMPOSE[@]}" up -d --pull never --remove-orphans
}

# 取得は何も変える前に済ませる。失敗してもそのままの版で動き続ける
if $pull; then
  TAG="$target" "${COMPOSE[@]}" pull web worker migrate
fi

echo "入れ替え: ${current:-なし} → $target"
if start "$target" && healthy "$target"; then
  if [ "$target" != "$current" ]; then
    [ -n "$current" ] && echo "$current" > previous
    echo "$target" > current
  fi
  # 今と1つ前の版のイメージだけ残す（ディスクを使い切らないため）
  keep="$target ${current:-}"
  for img in "${IMAGES[@]}"; do
    docker image ls "$img" --format '{{.Tag}}' | while read -r t; do
      [[ " $keep " == *" $t "* ]] || docker image rm "$img:$t" >/dev/null 2>&1 || true
    done
  done
  docker image prune -f >/dev/null
  echo "OK: $target"
  exit 0
fi

echo "入れ替えかヘルスチェックに失敗しました: $target" >&2
if [ -n "$current" ] && [ "$current" != "$target" ]; then
  echo "前の版に戻します: $current" >&2
  if start "$current" && healthy "$current"; then
    echo "戻しました: $current" >&2
  else
    echo "戻した版も応答しません。手で確かめてください" >&2
  fi
else
  echo "戻す版がありません（最初の公開）。手で確かめてください" >&2
fi
exit 1
