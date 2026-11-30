# 本番の見張りとバックアップ（#76）

公開したあと、止まったことに利用者より先に気づき、戻せるようにする仕組みです。知らせはすべて Discord に届きます。

| 何を | どこで | 間隔 | 知らせ |
| --- | --- | --- | --- |
| 外からの死活（VPS ごと止まった） | GitHub Actions `.github/workflows/uptime.yml` | 10 分（遅れることがある。60 日動きのないリポジトリでは GitHub が止める） | 落ちたら Issue「本番が応答しません」（`incident`）と Discord、戻ったら Issue を閉じて Discord |
| 画面・API の死活（DB まで届くか）・ワーカーが動いているか | VPS の `deploy/monitor.sh` | 5 分 | 落ちたとき 1 回、戻ったとき 1 回 |
| 取得の待ち行列の詰まり（取れる状態になって 30 分以上待ち、30 分以上進まない取得） | 同上 | 5 分 | 同上 |
| web・worker のログのエラー | 同上 | 5 分 | 新しい種類だけ（同じものは 24 時間知らせない） |
| DB のバックアップ | VPS の `deploy/backup.sh` | 毎日 4:30 | 失敗したときだけ |
| 主な操作の回数（#81、だれが使ったかは数えない） | VPS の `deploy/usage.sh --notify` | 毎週月曜 9:00 | 前の 7 日（月〜日）の操作ごとの回数 |

## 最初に一度だけ（オーナー、[本番への公開](deploy.md) の準備のあと）

1. `/srv/cometrix/.env` に `DISCORD_WEBHOOK_URL` を入れる（GitHub の Secret と同じ URL でよい）。
2. 台本（`monitor.sh`・`backup.sh`・`restore.sh`・`usage.sh`）は、公開のたびに release が `/srv/cometrix/` へ写します。最初の公開が済んでいれば置いてあります。
3. docker グループに入っているユーザー（デプロイと同じユーザー）で `crontab -e` を開き、次を足す（時刻は VPS の時刻。日本時間なら 4:30）。

   ```cron
   */5 * * * * /srv/cometrix/monitor.sh >> /srv/cometrix/monitor.log 2>&1
   30 4 * * * /srv/cometrix/backup.sh >> /srv/cometrix/backup.log 2>&1
   0 9 * * 1 /srv/cometrix/usage.sh --notify >> /srv/cometrix/usage.log 2>&1
   ```

4. 戻す練習を一度する：`/srv/cometrix/restore.sh --check backups/<一番新しいファイル>`。別の空の DB に戻して件数を出すだけで、本番の DB は変えません。結果（日付・件数）を #76 に書く。
5. 知らせが届くか確かめる：`cd /srv/cometrix && TAG=$(cat current) docker compose -f compose.prod.yaml --env-file .env stop worker` で 5 分以内に「ワーカーが止まっています」が届き、同じ形で `start worker` にすると「戻りました」が届く。

バックアップは VPS の中（`/srv/cometrix/backups`、14 日分）にだけあります。VPS ごと失うことに備えるなら、手元の Mac などへ定期的に写すことを #76 の続きで決めます。バックアップには利用者のメールなど個人の情報が入るので、写すときは暗号化します。

## 使われ方を見る（#81）

主な操作（分析を始めた・比べる配信を足した・切り抜き・画像の保存・チャプター文・書き出し・共有リンク・チャンネル登録・分析し直し・問い合わせ）を、日本時間の日ごとに回数だけ数えています（表 `usage_counts`。Cookie・IP アドレス・利用者の ID は使わない）。

- 毎週月曜に前の 7 日（月〜日）の回数が Discord に届きます（上の cron）。失敗したときは「usage.sh に失敗しました」が届きます。
- その場で見るとき：`/srv/cometrix/usage.sh 30`（昨日までの 30 日）。
- 操作の名前の意味は `src/lib/usage.ts` の `USAGE_EVENTS`。数えたい操作を足すときは、そこに足して画面で `track()` を呼びます。

## 知らせを受けたら（incident スキル）

知らせを受けても自動では何も動きません。VPS での作業（戻す・ログを見る・DB を戻す）はオーナーが行います。Claude には Issue で原因の調べと修正を頼めます。

1. **何が止まっているか**：Discord の文面と、VPS で `cd /srv/cometrix && TAG=$(cat current) docker compose -f compose.prod.yaml --env-file .env ps`。
2. **直前のリリースが原因なら戻す**：`/srv/cometrix/deploy.sh --rollback`（VPS にある 1 つ前の版で起動する）。マイグレーションは戻らないので、[マイグレーションの決まり](deploy.md#マイグレーションの決まり戻せるようにするため)を守っていれば前の版でも動きます。
3. **ログを見る**：`... logs --since 30m web worker`。個人情報（メール・名前）を Issue に写さない。
4. **DB が壊れたとき**：`/srv/cometrix/restore.sh backups/<ファイル>`。web と worker を止め、今の表をすべて消して流し込み（全体が1つの取引なので、途中で失敗したら元のまま）、起動し直す。起動時に migrate が今の版のマイグレーションまで進め直す。今の中身は消えるので、データの削除にあたる。
5. **待ち行列が詰まったとき**：取得が止められている（`fetch_blocked`）ことが多い。[VPS での取得の確認](vps-check.md) の「止められたとき」を見る。
6. 修正 Issue を起こし（`incident` ラベル）、原因・取った対応・再発防止を書く。直らない・データが壊れた・漏れた可能性があるときは escalate。
