# セットアップ

このテンプレートを動かすために、人が一度だけ行う設定です。API キーは使わず、Claude と ChatGPT（Codex）のサブスクだけで動かします。画面の名前や手順は変わることがあるので、見つからないときは各サービスの公式ドキュメントを確かめてください。

## 1. GitHub

1. このリポジトリを **テンプレート** にします（Settings → General → 「Template repository」にチェック）。新しいアプリは「Use this template」から作ります。
2. Claude の GitHub App をこのリポジトリ（またはテンプレートから作った各リポジトリ）にインストールします。手元の Claude Code で `/install-github-app` を実行すると、App のインストールと Secret の登録まで案内されます。
3. GitHub Actions からサブスクで Claude Code を動かすため、手元で `claude setup-token` を実行し、表示されたトークンを Secret `CLAUDE_CODE_OAUTH_TOKEN` に登録します（Settings → Secrets and variables → Actions）。
4. ラベル・ブランチ保護・自動マージの設定を、手元で次のコマンドで一度に作ります（`gh` でログイン済みであること）。

```sh
scripts/setup-github.sh gati-hxmx/<リポジトリ名>
```

これで次が設定されます。

- ラベル（`agent`・`codex`・`risk:*`・`needs-human`・`blocked` など）
- main のルール：直接 push 禁止、CI 必須、`CODEOWNERS` に載ったファイルの変更は持ち主の承認必須（Repository admin は例外としてマージできる。例外は GitHub の画面で手で設定したもので、`scripts/setup-github.sh` を流し直すと消える）
- 自動マージの許可、マージ後のブランチ自動削除

## 2. Codex

1. Codex のクラウド（ChatGPT の Codex 画面）で GitHub を接続し、このリポジトリを使えるようにします。
2. Codex の設定で、このリポジトリの **自動コードレビュー** を有効にします。PR が開くと Codex がレビューします。
3. Codex のクラウドの環境（このリポジトリ用）を作っておきます。Issue に `@codex` とコメントされると、その環境で作業して PR を出します。動かない場合も、24時間後に groom が Claude に引き継ぐので作業は止まりません。
4. 手元の Codex CLI は ChatGPT アカウントでログインしておきます（`codex login`）。`scripts/ai` の予備として使います。

5. Codex は bot（Claude の GitHub App）が書いた `@codex review` には反応しません。見張り（`.github/workflows/watchdog.yml`）が人の名前で頼み直せるように、GitHub のトークンを Secret `CODEX_REQUEST_TOKEN` に登録します。
   - GitHub の Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token
   - Repository access：Codex にレビューしてもらうリポジトリだけを選ぶ
   - Permissions：**Pull requests** を Read and write（ほかは不要）
   - できたトークンを、各リポジトリの Secret `CODEX_REQUEST_TOKEN` に登録します（Settings → Secrets and variables → Actions）。期限が切れたら作り直します
   - 未登録でも止まりはしません。Codex のレビューが始まらないときは、Claude が代わりにレビューします

Codex はリポジトリの `AGENTS.md` と `.agents/skills/` を読みます。

## 3. 通知（Discord）

1. 通知を受けたい Discord のチャンネルで、「チャンネルの編集 → 連携サービス → ウェブフック」から Webhook を作り、URL をコピーします。
2. GitHub の Secret `DISCORD_WEBHOOK_URL` に登録します。
3. 手元から通知を試すときは、環境変数に入れて実行します。

```sh
DISCORD_WEBHOOK_URL=... scripts/notify "テスト通知です"
```

LINE にしたい場合は、LINE Notify が 2025年3月に終了しているため、LINE Messaging API の公式アカウントとチャネルアクセストークンが必要です。`scripts/notify` に送り先を足します。

## 4. 定期実行

毎日の groom（タスク発掘・保留の再開）と毎週の retro（振り返り）は、`.github/workflows/agent.yml` の schedule で動きます。止まった作業の自動再開は `.github/workflows/watchdog.yml` が15分ごとに行います（[自走ワークフロー](workflow.md#5-止まったときの自動再開)）。Claude Code のルーティンで動かしたい場合は、schedule を消してルーティンに同じ指示を登録します。

### Actions の Claude が「断られて止まった」とき

2026-11 の最初の週に、Actions 上の Claude が権限で断られて止まる問題を、許可の追加を1つずつ試す形で4回直しました（#13・#14・#15・#38）。同じ回り道をしないよう、次の順で確かめます。

1. 実行ログの「拒否された操作」のステップ（ツール名とコマンドの先頭語だけ出る）で、断られたものを**すべて**一覧にする
2. ツールは `agent.yml` の `env.CLAUDE_ALLOWED_TOOLS`（`claude_args: --allowedTools`）に足す。`.claude/settings.json` の allow だけでは Actions で効かない
3. `Workflow initiated by non-human actor` と出たときは、起動した bot を、そのジョブの `allowed_bots` に足す
4. 一覧にあるものを1つの PR でまとめて直す。deny と hooks は弱めない（弱める変更は高リスクで、人の承認が要る）

## 5. 手元（Mac）

- Claude Code（デスクトップ）と Codex CLI を入れておきます。
- `scripts/ai` を Claude Code から実行するときは、`/permissions` で `Bash(scripts/ai:*)` を許可します。

## 6. 新しいアプリを始めるとき

1. 「Use this template」で新しいリポジトリを作る
2. 上の 1〜3 を新しいリポジトリにも行う（Secret とラベル・ルール）
3. 「作りたいもの」を書いた Issue を立て、`agent` ラベルを付ける。triage が stack-select から始めます

## 7. 公開するときの取得の上限（#49）

- 連打の制限は、`x-real-ip`（なければ `x-forwarded-for` の最後の値）を接続元として数えます。直接公開すると詐称できるので、必ず逆プロキシの背後に置き、nginx なら `proxy_set_header X-Real-IP $remote_addr;` で上書きさせてください（上書きしないプロキシでは `x-real-ip` を詐称できます）。
- 書き換えの API（分析の依頼・分析し直し・共有・ログアウト・登録・退会など）は、`Origin` がこのサイトでない送信を 403 で断ります。逆プロキシの後ろで URL が変わるときは `APP_ORIGIN`（例 `https://cometrix.example`）を設定してください。
- すべての応答に CSP・HSTS などの安全のためのヘッダーを付けます（`src/lib/security-headers.ts`）。埋め込みや画像の読み込み元を増やすときは、ここに足してください。
- 上限は環境変数で変えられます：`MAX_PENDING_JOBS`（初期 50）・`MAX_CONCURRENT_FETCH`（初期 2）・`RATE_LIMIT_MAX`（初期 10）・`RATE_LIMIT_WINDOW_SEC`（初期 60）。
- 登録したチャンネルの自動分析（#73）：`FOLLOW_MAX`（1人が登録できる数、初期 10）・`AUTO_DAILY_MAX`（1人あたり1日の自動分析、初期 5）・`AUTO_PER_CHECK_MAX`（1回の見回りで1チャンネルから分析する数、初期 3）・`CHANNEL_CHECK_MIN`（見回りの間隔の分、初期 30）。Twitch のチャンネルを見回るには `TWITCH_CLIENT_ID`・`TWITCH_CLIENT_SECRET` が要ります。

## 8. Google ログイン（#7）

ログインを使うときだけ行います。設定しなければ、ヘッダーに［ログイン］は出ず、分析はそのまま使えます。

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作り、「API とサービス」→「OAuth 同意画面」を設定する（種類は外部、スコープは `openid`・`email`・`profile` だけ）。
2. 「認証情報」→「認証情報を作成」→「OAuth クライアント ID」→ 種類「ウェブ アプリケーション」。
   - 承認済みのリダイレクト URI：`{APP_ORIGIN}/api/auth/callback`（手元は `http://localhost:3000/api/auth/callback`）
3. できたクライアント ID と秘密を、サーバーの環境変数 `GOOGLE_CLIENT_ID`・`GOOGLE_CLIENT_SECRET` に入れる（手元は `.env`。コミットしない）。手元以外で開くとき（公開・LAN の別の端末から）は `APP_ORIGIN`（例 `https://cometrix.example`）が**必須**。ないと Host から URL を作るため、nginx の後ろでは Google に登録した URI と合わずログインできない・ログアウトが断られることがある。
4. DB のマイグレーション（`npm run db:migrate`、compose では migrate が自動で行う）で users・sessions・user_jobs の表ができる。

## 9. 利用規約・プライバシー・特商法の表示（#11）

公開前に、サーバーの環境変数に運営者の名前と連絡先を入れます（公開リポジトリに個人の情報を書かないため、文書には直接書きません）。入れないと各ページに「公開前に記載します」と出ます。

- `OPERATOR_NAME`：運営者（販売業者・運営責任者）の名前
- `CONTACT_EMAIL`：問い合わせ・削除の求めを受けるメールアドレス

特商法の表示の価格・支払いなどの欄は、有料版（#9）を始めるときに書き足します。所在地・電話番号は「請求があったときは遅滞なく開示します」としています。

## 10. 本番（VPS）への公開（#12）

手順は [本番への公開](deploy.md) にまとめています。

## 11. お問い合わせフォーム（#81）

`/contact` から送られた内容は、GitHub の Issue（ラベル `feedback`）になります。本文のメールアドレス・電話番号は伏せてから送ります。

1. リポジトリにラベル `feedback` があるか確かめる（無ければ作る。Issue を作るときに付ける）。
2. GitHub の [Fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) を作る。対象のリポジトリは `gati-hxmx/cometrix-v2` だけ、権限は「Issues：Read and write」だけ。期限は 1 年にし、切れる前に作り直す。
3. VPS の `/srv/cometrix/.env` に `FEEDBACK_GITHUB_TOKEN=` として入れる（`FEEDBACK_REPO` は空なら `gati-hxmx/cometrix-v2`）。
4. web を入れ直す（`deploy.sh` を流すか、`docker compose -f compose.prod.yaml up -d web`）。

入れないあいだは、フォームで送ると「今は受け付けられません。下の連絡先のメールでお送りください」と出ます。
