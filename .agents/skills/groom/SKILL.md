---
name: groom
description: 毎日の定期実行で、エラーログ・失敗テスト・TODO・保留中の Issue からタスクを起こし、自走を止めないようにする。
---

# タスク発掘（groom）

## 手順

1. `blocked` の Issue を確かめる。利用上限が戻っていれば `blocked` を外し、最後のコメントの「次に呼ぶスキル」から再開する。
2. `codex` ラベルが付いて24時間以上たつのに、Codex の PR（`codex/…` ブランチ）がない Issue を探す。`codex` ラベルを外し、「Codex が始めなかったため Claude が引き継ぐ」とコメントして、Claude が chore の手順で直し ship まで進める。
3. `in-progress` のまま24時間以上動きがない Issue を探し、引き継ぎメモから再開するか、止まった理由を書く。
4. 次からタスクの候補を集める。
   - エラー監視で増えているエラー
   - main で不安定なテスト
   - コード中の TODO・FIXME
   - 遅い処理、古くなった依存
   - 依存の脆弱性（`npm audit --omit=dev` で moderate 以上。開発用だけのものは `npm audit` で見て、直せないものは理由を Issue に書く）
5. 重複を除き、価値が高いものから Issue を起こす（1日5件まで）。根拠（ログ・件数・該当箇所）を本文に書き、`agent` ラベルを付ける。
6. 何をしたかを通知する（`scripts/notify`。件数と Issue へのリンクだけ）。

## 次に呼ぶスキル

- 起こした Issue ごとに triage
