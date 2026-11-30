# 本番（VPS）への公開（#12）

main の CI が通るたびに、GitHub Actions（`.github/workflows/release.yml`）が次を自動で行います。

1. その版が main の最新でなければやめる（古い版が後から出ないように）。
2. web と worker のイメージを作り、GHCR（`ghcr.io/gati-hxmx/cometrix-v2-web`・`-worker`、版はコミットの SHA）に置く。
3. VPS に SSH で入り、`/srv/cometrix/deploy.sh <SHA>` で入れ替える。イメージを先に取得し（失敗したら何も変えずに終わる）、マイグレーション → web・worker の起動。
4. 入れ替え（マイグレーション・起動）に失敗するか、ヘルスチェック（web の `/api/health` が DB まで届き、worker が動いている）が約 2 分のうちに通らなければ、**前の版に戻して**失敗にし、Discord に知らせる。最初の公開には戻す版がない。
5. 成功したら、公開 URL の `/api/health` を外から確かめて Discord に知らせる。VPS には今と1つ前の版のイメージだけを残す。

VPS は1台なので、ステージングと段階公開（5% → 25% → 100%）の代わりに「入れ替え → ヘルスチェック → 戻す」で守ります。

- 手で戻すとき：VPS で `/srv/cometrix/deploy.sh --rollback`（VPS に残っている1つ前のイメージで起動し、GHCR には取りに行かない）。
- 手で様子を見るとき：`cd /srv/cometrix && TAG=$(cat current) docker compose -f compose.prod.yaml --env-file .env ps`（`logs web` なども同じ）。

## マイグレーションの決まり（戻せるようにするため）

自動で戻すと、**前の版のコードが新しい DB の形で動きます**（マイグレーションは戻しません）。そのため、マイグレーションは1つ前の版のコードでも動く形にします。

- 列・表は「足す」だけにし、消す・名前を変えるのは、それを使わない版を出したあとの別のリリースで行う（足す → 使う → 消す の3段）。
- NOT NULL の列を足すときは既定値を付ける。
- マイグレーション自体が途中で失敗したときは、1つの取引の中なので DB は元のまま（drizzle の migrator）。そのまま前の版に戻して安全です。

## 最初に一度だけ行うこと（オーナー）

VPS（XSERVER、Hana と同居）で行います。Hana の nginx はそのまま使い、Cometrix はポート 3100（VPS の中だけ）で動かします。

1. **再起動と更新**：保留中の更新を当てて再起動する（`sudo apt update && sudo apt upgrade -y && sudo reboot`）。Hana も一緒に再起動されます。
2. **Docker を入れる**：`curl -fsSL https://get.docker.com | sudo sh`、続けて `sudo usermod -aG docker $USER`（入り直すと効く）。
3. **置き場所を作る**：`sudo install -d -o $USER /srv/cometrix`。`deploy/env.example` を `/srv/cometrix/.env` に写して値を入れ、`chmod 600 /srv/cometrix/.env`。
4. **ドメイン**：使うドメイン（例 `cometrix.example.com`）の A レコードを VPS の IP に向ける。
5. **nginx**：`deploy/nginx/cometrix.conf` を `/etc/nginx/sites-available/cometrix` に置き、`server_name` を替えて `sudo ln -s /etc/nginx/sites-available/cometrix /etc/nginx/sites-enabled/`、`sudo nginx -t && sudo systemctl reload nginx`。続けて `sudo certbot --nginx -d <ドメイン>` で HTTPS にする。
6. **デプロイ用の鍵**：手元で `ssh-keygen -t ed25519 -f cometrix_deploy -N ''`。公開鍵（`.pub`）を VPS の `~/.ssh/authorized_keys` に足す。
7. **GitHub に登録**
   - Settings → Environments で `production` を作り、「Deployment branches」を `main` だけにする。その environment の Secrets に `VPS_HOST`（IP）、`VPS_USER`（ユーザー名）、`VPS_SSH_KEY`（6 の秘密鍵の中身）、`VPS_KNOWN_HOSTS`（手元で `ssh-keyscan -t ed25519 <IP>` の出力）を入れる。ほかのブランチのワークフローからは読めない。
   - Settings → Secrets and variables → Actions → Variables に `PRODUCTION_URL`（例 `https://cometrix.example.com`）、最後に `AUTO_DEPLOY_ENABLED` を `true`。
   - VPS の docker グループは管理者と同じ強さなので、デプロイ用の鍵は Cometrix 専用にし、ほかに使わない。
8. **Google ログイン**：Google Cloud の OAuth クライアントに、リダイレクト URI `{APP_ORIGIN}/api/auth/callback` を足す（[セットアップ 8](setup.md#8-google-ログイン7)）。

`AUTO_DEPLOY_ENABLED` を true にすると、次の main の更新から公開が始まります。すぐに出すときは Actions の Release を「Run workflow」で動かします。

## 公開したあとに確かめること

- 公開 URL で分析が一通りできる（VPS の IP から YouTube の取得が止められないか、[VPS での取得の確認](vps-check.md)）。
- わざと壊れた版で失敗させて、前の版に戻ることを一度試す（#12 の完了条件）。
- 見張りとバックアップを入れる（[本番の見張りとバックアップ](operations.md)）。
