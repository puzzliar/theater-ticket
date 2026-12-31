# 🚀 デプロイ手順(Vercel + ticket.zagumi.app)

本アプリ(ZAGUMIチケット)を `ticket.zagumi.app` で公開するための手順。ブランドのルートドメイン `zagumi.app` は Vercel で購入・DNS 管理(2026-11-23 決定)。

> **2026-10-04 追記**: 本書は**ZAGUMIチケット**(ブランド ZAGUMI のチケット販売サービス。Vercel プロジェクト `theater-ticket`)の手順。ドメインは `ticket.zagumi.app`(`NEXT_PUBLIC_BRAND_DOMAIN=zagumi.app` も設定する)。同じリポジトリから稽古管理を別サービスとして配信する手順は [GO-LIVE-REHEARSAL.md](GO-LIVE-REHEARSAL.md) を参照。`theater-ticket` プロジェクトには環境変数 `NEXT_PUBLIC_APP` を**設定しない**(未設定＝チケット販売として動く)。
コード側の準備(ビルド確認・Cron設定・環境変数テンプレート)は完了済み。以下の3ステップで公開できます。

## Step 1. Vercel プロジェクト作成(約3分)

1. https://vercel.com/new を開き、GitHubリポジトリ `puzzliar/theater-ticket` をImport
   (Vercel GitHub Appはリポジトリにインストール済み)
2. Framework: **Next.js**(自動検出)、Root Directory: そのまま(リポジトリ直下)
3. **Environment Variables** に以下を設定:

| 変数 | 値 | 備考 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://whpbuqtnynhxejpbplpe.supabase.co` | Supabase プロジェクト `zagumi`(東京。ZAGUMI 全サービス共通) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Dashboard → Settings → API Keys → `anon` `public` | 公開可のキー |
| `SUPABASE_SERVICE_ROLE_KEY` | 同画面の `service_role` | **秘匿**。サーバー専用 |
| `NEXT_PUBLIC_SITE_URL` | `https://ticket.zagumi.app` | |
| `NEXT_PUBLIC_BRAND_DOMAIN` | `zagumi.app` | 他サービスのパスを開いたときの転送先の元 |
| `STRIPE_SECRET_KEY` | (任意)Stripeの `sk_live_...` または `sk_test_...` | **未設定の間はモック決済モード**(実課金なしで即確定。動作確認向け) |
| `STRIPE_WEBHOOK_SECRET` | (任意)Step 3参照 | |
| `RESEND_API_KEY` | (任意)Resendキー | 未設定の間はメール送信スキップ |
| `EMAIL_FROM` | `ZAGUMIチケット <tickets@zagumi.app>` | Resend側で `zagumi.app` のドメイン認証が必要 |
| `CRON_SECRET` | 任意のランダム文字列 | Cron保護(Vercelが自動でヘッダ付与) |

4. Deploy を実行

## Step 2. ドメイン設定(約2分 + DNS反映待ち)

1. Vercel プロジェクト → Settings → Domains → `ticket.zagumi.app` を追加
2. `zagumi.app` は Vercel 管理なので DNS は自動。他レジストラの場合だけ以下を追加:

```
種別: CNAME
ホスト名: ticket
値: cname.vercel-dns.com
```

3. Vercel側の検証が通れば `https://ticket.zagumi.app` で公開(SSL自動)

※ apex の `zagumi.app` はブランドのトップページ(`zagumi-brand` プロジェクト)。

## Step 3. Stripe 本番決済の有効化(実売開始時)

1. Stripe ダッシュボード → Developers → API keys から `sk_...` を取得し、Vercelの `STRIPE_SECRET_KEY` に設定
2. Developers → Webhooks → Add endpoint:
   - URL: `https://ticket.zagumi.app/api/stripe/webhook`
   - イベント: `checkout.session.completed`
3. 表示される Signing secret (`whsec_...`) を `STRIPE_WEBHOOK_SECRET` に設定して再デプロイ

> ⚠️ **モック決済モードについて**: `STRIPE_SECRET_KEY` 未設定の間、購入フローは「テスト決済」として課金なしで確定します(画面に明示されます)。実売前に必ずStripeキーを設定し、デモ公演を非公開にしてください。

## 初期アカウント・デモデータ(設定済み)

- **管理者ログイン**: `https://ticket.zagumi.app/login`
  - メール: `harbingerstar@gmail.com` ／ 初期パスワード: 別途共有(チャット参照)。ログイン後の変更を推奨
  - ログインできない場合: Supabase Dashboard → Authentication → Users → 該当ユーザー → Reset password
- **デモ公演『星の航路』**が公開状態で入っています(指定席16席 + 自由席40枚、キャスト2名・扱いルール設定済み)。動作確認後、管理画面から非公開にしてください
- キャスト・受付スタッフのアカウントは管理画面(/admin)の「アカウント発行」から作成できます

## 動作確認チェックリスト

1. トップ → デモ公演 → ステージ選択 → 指定席を座席図から選択 + 自由席枚数選択 → 扱い(キャスト)選択 → 購入 → チケットページにQRが表示される
2. キャスト個別URL(`/e/<eventId>?c=hoshino`)から購入 → 扱いが自動設定される
3. /admin で売上サマリ(扱い別・ギャラ見込み)に反映されている
4. キャストアカウントで /cast → 自分の売上のみ表示・ゲスト予約起票(当日現金)ができる
5. 受付アカウントで /reception → 該当ステージ → 未収の収受・チェックインができる
6. CSVエクスポートが取得できる

## 購入 API の連打対策（2026-12-31 追加）

`/api/checkout`（ログインなしで呼べる購入の入口）に、次の上限を入れている。

- 同じ IP から 10 分に 20 回まで（関数のインスタンスごとに数える簡易なもの）
- 同じメールアドレスの未決済の注文は、30 分に 3 件まで（DB で数える）
- 1 回の注文は 20 明細・合計 30 枚まで。名前は 100 文字、メールは 254 文字まで
- Cloudflare Turnstile: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` と `TURNSTILE_SECRET_KEY` を Vercel の環境変数に入れると有効になる。シークレットがあるときは、検証できなければ通さない

上限に当たると 429 を返し、画面に「しばらくしてからお試しください」と出る。

## 運用メモ

- **DB**: Supabase プロジェクト `zagumi`(`whpbuqtnynhxejpbplpe`)に `tk_` プレフィックスで同居(スケジュール・シフトと同一基盤・共通Auth方針)
- **契約ビュー**: 事前物販OSは `tk_ticket_sales_by_cast_v1` のみ参照可(ギャラ合算連携用)
- **リマインドメール**: `/api/cron/send-reminders` を10分毎に叩くと開演55〜75分前の注文にQRページURLを送付する(`RESEND_API_KEY` 設定時のみ)。VercelのHobbyプランはCronが1日1回までのため、Supabaseのpg_cron(pg_net)または外部Cronサービスから呼び出す(Resend設定時にあわせてセットアップする)
- **期限切れ仮押さえ**: ページアクセス時に随時クリーンアップ(35分で失効)
- **Node.js のバージョン**: `package.json` の `engines.node`(`24.x`)で指定しており、Vercel の Settings → Build & Deployment → Node.js Version より優先される(`theater-ticket`・`zagumi-schedule` の両プロジェクト共通)。Node.js のセキュリティリリースが出たら、両プロジェクトを再デプロイすると 24.x の最新パッチに更新される。デプロイのビルドログ冒頭の Node.js バージョンで反映を確認する
