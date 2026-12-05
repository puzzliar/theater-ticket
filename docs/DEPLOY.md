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
| `NEXT_PUBLIC_SUPABASE_URL` | `https://wiqnmebudaadwqdaxwko.supabase.co` | 共有Supabase(puzzliar's Project) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Dashboard → Settings → API Keys → `anon` `public` | 公開可のキー |
| `SUPABASE_SERVICE_ROLE_KEY` | 同画面の `service_role` | **秘匿**。サーバー専用 |
| `NEXT_PUBLIC_SITE_URL` | `https://ticket.zagumi.app` | |
| `NEXT_PUBLIC_BRAND_DOMAIN` | `zagumi.app` | 他サービスのパスを開いたときの転送先の元 |
| `STRIPE_SECRET_KEY` | (任意)Stripeの `sk_live_...` または `sk_test_...` | **未設定の間はモック決済モード**(実課金なしで即確定。動作確認向け) |
| `STRIPE_WEBHOOK_SECRET` | (任意)Step 3参照 | |
| `RESEND_API_KEY` | (任意)Resendキー | 未設定の間はメール送信スキップ |
| `EMAIL_FROM` | `ZAGUMIチケット <tickets@zagumi.app>` | Resend側で `zagumi.app` のドメイン認証が必要 |
| `CRON_SECRET` | 任意のランダム文字列 | Cron保護(Vercelが自動でヘッダ付与) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile のサイトキー | 購入時のボット対策。Step 4参照 |
| `TURNSTILE_SECRET_KEY` | 同シークレットキー | **秘匿**。未設定の間は検証スキップ。サイトキーと必ずセットで設定 |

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

## Step 4. Cloudflare Turnstile(購入のボット対策)の有効化

ホスティングは Vercel のまま、Turnstile だけを使う(Cloudflare へのドメイン移管・DNS変更は不要)。

- 検証箇所: `POST /api/checkout`(注文作成・座席仮押さえ・Stripe Checkout Session 作成より前)。失敗時は 403 で、決済には進まない
- Cloudflare に到達できない場合も購入を止める(fail-closed。購入者には「少し待ってからもう一度」と表示)。長引く場合は下の「緊急停止」
- `TURNSTILE_SECRET_KEY` が未設定の間は検証をスキップする(ウィジェットも出さない)
- **本物のキーはリポジトリにコミットしない**(公開リポジトリ)。開発・E2E は公式テスト用キーを使う(`.env.example` 参照)

### 反映の順番(コード → Preview で確認 → 本番キー)

1. **コードを本番に反映する**(キー未設定なので検証はスキップされ、購入の挙動は変わらない)
2. **Preview で確認**: Vercel の Preview 環境変数に公式テスト用キー(`.env.example` の 2 つの値)を設定 → Preview を再デプロイ → 購入ページで購入が完了することを確認
   - Preview(`*.vercel.app`)はホスト名が本番キーと一致しないため、Preview には常にテスト用キーを入れておく
3. **本番キーを発行**: Cloudflare ダッシュボード → Turnstile → Add widget
   - Hostname: `ticket.zagumi.app`
   - Widget Mode: **Managed**(通常は何も表示されず、怪しいアクセスにだけチェックボックスを表示。アプリ側は `appearance: interaction-only`)
4. Vercel の **Production** に `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` を設定して**再デプロイ**(`NEXT_PUBLIC_` はビルド時に埋め込まれるため再デプロイが必要)
5. 本番で 1 件購入して完了画面まで進めることを確認(Stripe 未設定の間はモック決済なので課金なし。確認後、管理画面から注文をキャンセル)

- 発売開始の直前・公演期間中にはキーの切り替えをしない
- Production にテスト用キーを入れると検証が常に成功してしまう(ログに警告が出る)

### 緊急停止(Cloudflare の障害で購入できない状態が続くとき)

1. Vercel → `theater-ticket` → Settings → Environment Variables → Production の `TURNSTILE_SECRET_KEY` を削除(サイトキーは残してよい)
2. Deployments → 最新の本番デプロイ → Redeploy(数分。この間も購入は 503 のまま)
3. 購入ページにウィジェットが出ず、購入が完了することを確認
4. 障害が収まったら、Cloudflare ダッシュボードで同じシークレットを確認して `TURNSTILE_SECRET_KEY` を戻し、再度 Redeploy

この手順で購入が通ることは E2E(`e2e/checkout-turnstile.spec.ts` の「緊急停止手順」)で確認している。

## Step 5. 関係者ログインの2段階認証(TOTP)

- **管理者は必須**(初回ログイン時に認証アプリの登録画面が出る)。**キャスト・受付スタッフは任意**(各画面右上の「アカウント設定」から登録。登録した人は以後ログインのたびにコードが必要)
- メール/パスワードでも Google ログインでも、パスワード(または Google)の後に 6 桁のコードを求める
- 強制はアプリ(`src/lib/auth.ts`)と DB(RLS の `tk_app_role()` / `tk_my_cast_ids()`)の両方で行う。対象はチケットの `tk_` 側だけで、ZAGUMIスケジュール・シフトのログインは変わらない
- 必須ロールを変えるときは `src/lib/auth.ts` の `MFA_REQUIRED_ROLES` と、マイグレーションの `tk_mfa_satisfied()` を揃える

### 有効化の手順

1. Supabase Dashboard → Authentication → Multi-Factor で **TOTP が有効**になっていることを確認(既定で有効)
2. コードを本番に反映したあと、マイグレーション `supabase/migrations/20261205000000_tk_mfa_enforcement.sql` を適用する(SQL Editor に貼り付けて実行、または `supabase db push`)
   - 適用の前後どちらでもアプリは動く(アプリのデータ取得は service role 経由のため)。適用後は、2段階目が未完了のセッションでは RLS 上もロールが付かない
3. 管理者アカウントで `/login` にログイン → 認証アプリ(Google Authenticator 等)で QR コードを読み取り → 6 桁を入力して登録

### スマートフォンを紛失・機種変更したとき

- キャスト・受付スタッフ・他の管理者: 管理画面(`/admin`)の「関係者アカウントと2段階認証」で該当者の「リセット」を押す。本人は次回ログイン時に(管理者は必須なので)設定し直す
- **管理者が 1 人だけで、その人の端末を紛失した場合**: Supabase Dashboard → SQL Editor で、該当ユーザーの認証要素を削除する
  ```sql
  delete from auth.mfa_factors where user_id = (select id from auth.users where email = '<管理者のメールアドレス>');
  ```
  そのため管理者アカウントは 2 人以上作っておくことを推奨

## 初期アカウント・デモデータ(設定済み)

- **管理者ログイン**: `https://ticket.zagumi.app/login`
  - メール: `harbingerstar@gmail.com` ／ 初期パスワード: 別途共有(チャット参照)。ログイン後の変更を推奨
  - ログインできない場合: Supabase Dashboard → Authentication → Users → 該当ユーザー → Reset password
  - 初回ログイン時に2段階認証(認証アプリ)の登録を求められる(Step 5)
- **デモ公演『星の航路』**が公開状態で入っています(指定席16席 + 自由席40枚、キャスト2名・扱いルール設定済み)。動作確認後、管理画面から非公開にしてください
- キャスト・受付スタッフのアカウントは管理画面(/admin)の「アカウント発行」から作成できます

## 動作確認チェックリスト

1. トップ → デモ公演 → ステージ選択 → 指定席を座席図から選択 + 自由席枚数選択 → 扱い(キャスト)選択 → 購入 → チケットページにQRが表示される
2. キャスト個別URL(`/e/<eventId>?c=hoshino`)から購入 → 扱いが自動設定される
3. /admin で売上サマリ(扱い別・ギャラ見込み)に反映されている
4. キャストアカウントで /cast → 自分の売上のみ表示・ゲスト予約起票(当日現金)ができる
5. 受付アカウントで /reception → 該当ステージ → 未収の収受・チェックインができる
6. CSVエクスポートが取得できる

## 運用メモ

- **DB**: 共有Supabaseプロジェクト(`wiqnmebudaadwqdaxwko`)に `tk_` プレフィックスで同居(物販システムと同一基盤・共通Auth方針)
- **契約ビュー**: 事前物販OSは `tk_ticket_sales_by_cast_v1` のみ参照可(ギャラ合算連携用)
- **リマインドメール**: `/api/cron/send-reminders` を10分毎に叩くと開演55〜75分前の注文にQRページURLを送付する(`RESEND_API_KEY` 設定時のみ)。VercelのHobbyプランはCronが1日1回までのため、Supabaseのpg_cron(pg_net)または外部Cronサービスから呼び出す(Resend設定時にあわせてセットアップする)
- **期限切れ仮押さえ**: ページアクセス時に随時クリーンアップ(35分で失効)
- **Node.js のバージョン**: `package.json` の `engines.node`(`24.x`)で指定しており、Vercel の Settings → Build & Deployment → Node.js Version より優先される(`theater-ticket`・`zagumi-schedule` の両プロジェクト共通)。Node.js のセキュリティリリースが出たら、両プロジェクトを再デプロイすると 24.x の最新パッチに更新される。デプロイのビルドログ冒頭の Node.js バージョンで反映を確認する
