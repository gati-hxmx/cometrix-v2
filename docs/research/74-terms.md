# 74 チャットの取り方は YouTube・Twitch の規約に合うか

調べた日：2026-11-29。法律の専門家の判断ではありません。公開の前に、結論をオーナーが決めます（高リスク）。

## 結論（短く）

- **今の取り方（YouTube は yt-dlp でチャットのリプレイ、Twitch は非公開の GraphQL）は、どちらも規約に反するおそれが高い**です。個人が手元で使うだけなら実害は小さいですが、**公開サービスとして続けるのは危ない**です。
- 公式の方法で「終わったアーカイブのチャット」を取る手段は、YouTube にも Twitch にもありません。公式に寄せるなら、**配信中にチャットを記録する形（ライブ分析、F1 #82 と同じ仕組み）**に変わります。
- 推奨は「無料版の公開の前に、公式 API で配信中に記録する形へ切り替える」。アーカイブを後から分析する今の機能は、手元で使う版だけに残します（詳しくは下の「案」）。

## 今の取り方

| 置き場 | 取り方 | 中身 |
| --- | --- | --- |
| YouTube | yt-dlp で動画ページのチャットのリプレイを読む（`src/worker/fetch-chat.ts`） | 名前・本文・時刻・スパチャ |
| YouTube（#73） | yt-dlp で配信タブの一覧を読む（`src/worker/channel-list.ts`） | 動画 ID と状態 |
| Twitch | `gql.twitch.tv` の非公開の GraphQL で VOD のコメント（`src/worker/twitch-chat.ts`） | 名前・本文・時刻 |
| Twitch | Helix（公式）でタイトル・クリップ・アーカイブの一覧 | 公式なので問題なし |
| 再生 | YouTube・Twitch の埋め込みプレイヤー | 公式 |

## 規約の該当箇所

### YouTube 利用規約（2023-12-15 版）— [youtube.com/terms](https://www.youtube.com/terms)「許可と制限」

- 3：ロボット・スクレイパーなどの**自動化された手段でサービスにアクセスしない**（公開の検索エンジンと、YouTube の事前の書面の許可を除く）。→ yt-dlp でチャットや一覧を読むのはこれに当たるおそれが高い。
- 4：**人を特定しうる情報（例：ユーザー名）を集めない**（本人の許可か、3 の例外があるときを除く）。→ チャットの名前を保存して表示・数えている（常連と初見 #64 など）。
- 1：明示的に許された場合を除き、内容をダウンロードしない。

### YouTube API サービスのデベロッパー ポリシー — [developer-policies](https://developers.google.com/youtube/terms/developer-policies)

- 文書にない API を許可なく使わない（III.D.7）。API 以外の手段でデータを取らない・スクレイピングしない。
- 許可を得ていないデータ（Non-Authorized Data）は **30 日を超えて保存しない**（更新するか消す）。
- 埋め込みプレイヤーを変えない・隠さない・入れ子の iframe に置かない・リンクを消さない、など。→ 今の使い方（ふつうの埋め込み・シーク）は合っている。
- API のデータから**新しい指標を作らない**のが原則。例外は [derived metrics policy](https://developers.google.com/youtube/terms/derived-metrics-policy)（2026-09-14 版）で、申請して「分析」の用途と認められれば、チャンネルのスコア・盛り上がりの割合・感情の分析・ランキングなどを作ってよい。YouTube の数と区別して見せること。統計と派生の指標は **36 か月**まで保存できる。コメント本文・名前は 30 日のまま。

### 公式 API でできること

- [liveChatMessages.list](https://developers.google.com/youtube/data/live/reference/rest/v3/liveChatMessages/list) は**配信中のチャットだけ**。終わったアーカイブのリプレイは取れない。呼び出しごとに割り当て（クォータ）を使い、初期の 1 日の割り当てでは長い配信を何本も記録できない（[割り当ての計算](https://developers.google.com/youtube/v3/determine_quota_cost)）。増やすには申請（監査）が要る。

### Twitch

- 非公開の GraphQL（`gql.twitch.tv`）は文書にない API。開発者フォーラムでは「第三者は使うべきでない」「止められることがある」と案内されている（[フォーラム](https://discuss.dev.twitch.com/t/is-it-legal-to-use-https-gql-twitch-tv-gql-endpoint/21811)、2019 年。古い情報）。[Developer Services Agreement](https://legal.twitch.com/legal/developer-agreement) は本文を取り出せず、条文は未確認。
- 公式には **VOD のチャットを取る API はない**（[フォーラム](https://discuss.dev.twitch.com/t/get-vod-chat-log-using-api/46251)）。配信中のチャットは [EventSub の chat](https://discuss.dev.twitch.com/t/available-today-twitch-chat-on-eventsub-an-api-for-sending-chat-and-the-conduit-transport-method-for-eventsub/54596) で受け取れる。

## 案

| 案 | 中身 | よい点 | できなくなること・費用 |
| --- | --- | --- | --- |
| **A（推奨）公式 API で配信中に記録** | 登録したチャンネル（#73）が配信を始めたら、YouTube は liveChatMessages、Twitch は EventSub で記録し、終わったら分析する。derived metrics の申請をし、コメント本文・名前は 30 日で消し、30 秒ごとの数などは 36 か月まで残す | 規約に沿って公開できる | 過去のアーカイブを URL で入れて分析する、が公開版ではできない。YouTube の割り当ての申請が要る。名前は 30 日で消えるので、常連と初見などは 30 日分だけ |
| B 今のまま公開 | 何も変えない | すぐ出せる | 規約違反のおそれ。IP やアカウントが止められる・削除を求められると、サービスが止まる |
| C YouTube に書面の許可を求める | 今の取り方の許可を得る | 機能を変えない | 個人のサービスに許可が出る見込みは低く、時間がかかる |
| D 公開せず手元だけで使う | 今のまま、オーナーの Mac だけで使う | 何も変えない | 無料版・有料版のリリースはしない |

推奨は **A**。公開版は A にし、URL でアーカイブを分析する今の機能は手元の版（D）だけに残すと、今までの作業を活かせます。

## 決定（2026-11-29、オーナー）

**B：今のまま公開する。** 取り方（yt-dlp・Twitch の GraphQL）は変えない。

- 上の「規約違反のおそれ」をオーナーが承知のうえで選んだ。止められたときの影響（取得の失敗・削除の求め）を小さくするため、次を守る。
  - 取得の失敗は今どおり理由付きで記録し、続けて失敗するときは監視（#76）で知らせる。
  - 削除の求めや権利者からの連絡を受ける窓口を、問い合わせ（#81）と利用規約（#11）に置く。
  - プライバシーポリシー（#11）に、チャットの表示名を保存して数えていることを書く。
- IP の付け替えやプロキシで制限を回避する仕組みは作らない。
- 方針を見直すとき（止められた・連絡を受けた）は、この文書の案 A・C・D から選び直す。
