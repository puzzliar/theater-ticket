# 🚀 ZAGUMIスケジュールサービス 運用開始手順書（クローズド β 向け・操作手順版）

> `docs/rehearsal-requirements.md` v0.2 で実装した稽古・シフト管理サービス（共通アカウント基盤つき）を、招待制のクローズド β として公開するための手順。チケット販売システムと同じ GitHub リポジトリ・同じ Supabase プロジェクト（＝共通アカウント）を使うが、**別の Vercel プロジェクト・別ドメインで独立したサービスとして配信する**。
>
> 作成日: 2026-09-14 ／ 対象ブランチ: `claude/theater-rehearsal-management-xpzffv`
>
> **表記について**: 各社の管理画面はメニュー名やボタン名が予告なく変わることがある。本書は 2026 年 9 月時点の画面に基づく。見当たらない場合は「画面内検索」や同じ意味の項目を探すこと。ドメインは 0-1 のとおり `zagumi.app` 配下で固定。

## 0. 全体像と事前準備

### 0-1. 決めること（3 つ）

| # | 決めること | 例 | 使う場所 |
|---|---|---|---|
| 1 | ブランドのルートドメイン | **`zagumi.app`（決定。2026-11-23）**。`zagumi.jp` `.com` `.net` は他者が取得済み。Vercel のレジストラで購入し、DNS も Vercel に置く | A-0、`NEXT_PUBLIC_BRAND_DOMAIN` |
| 1a | ZAGUMIスケジュールの公開ドメイン | `schedule.zagumi.app` | A-2、A-3、A-5、B-1、F-3、G-1 のリダイレクト URL、`NEXT_PUBLIC_SITE_URL` |
| 1b | ZAGUMIチケットの公開ドメイン | `ticket.zagumi.app`（`theater-ticket` プロジェクトに接続。puzzliar.jp 配下は使わない） | B-1 |
| 1c | ZAGUMIシフトの公開ドメイン | `shift.zagumi.app` | A-2b |
| 1d | ブランドのトップページ | `zagumi.app`（ルート。`NEXT_PUBLIC_APP=brand` の Vercel プロジェクト `zagumi-brand`） | A-2c |
| 2 | 送信元メールアドレスと表示名 | `ZAGUMIスケジュール <noreply@zagumi.app>`（Resend で `zagumi.app` を認証） | C、B-4、`EMAIL_FROM` |
| 3 | 問い合わせ先 | `support@puzzliar.jp` | D、F-2、`VAPID_SUBJECT` |

本書で `schedule.zagumi.app` と書いてあるものはすべて**ZAGUMIスケジュールのドメイン `schedule.zagumi.app`**、`shift.zagumi.app` は `shift.zagumi.app`、`ticket.zagumi.app` は `ticket.zagumi.app` を指す。ブランドは **ZAGUMI**（座組）で、サービス名は ZAGUMIスケジュール（本書の対象）、ZAGUMIチケット、将来の ZAGUMI物販・ZAGUMI精算。共通アカウントは「ZAGUMIアカウント」、運営主体の表記は PUZZLIAR のまま。

ZAGUMIスケジュールとチケット販売は**共通アカウント（同じ Supabase プロジェクト）だが別サービス**として配信する。チケット販売の `ticket.zagumi.app`（Vercel プロジェクト `theater-ticket`）とは別に、ZAGUMIスケジュール専用の Vercel プロジェクト（本書では `zagumi-schedule`）とドメインを用意する。両プロジェクトは同じ GitHub リポジトリの `main` から自動デプロイされ、環境変数 `NEXT_PUBLIC_APP` でどちらのサービスとして動くかが決まる（`rehearsal`＝ZAGUMIスケジュール、未設定＝チケット）。片方のサービスの URL（例: ZAGUMIスケジュールドメインの `/admin`）を開くと相手サービスのトップへ戻され、画面上に相互リンクは置かない。ログイン状態はドメインごとに別で、同じメールアドレス／Google アカウントで双方にログインできる。

### 0-2. 手元に用意するもの

- Vercel チーム `puzzliar's projects` にログインできること（`zagumi.app` は Vercel で購入し DNS も Vercel 管理なので、DNS 管理画面は不要）
- GitHub `puzzliar/theater-ticket` の書き込み権限
- Vercel、Supabase（プロジェクト `zagumi` ＝ `whpbuqtnynhxejpbplpe`、東京リージョン。2026-12-13 にレガシーの puzzliar's Project から分離し、`supabase/migrations/` を順に適用して作成）へのログイン
- Google アカウント（Google Cloud 用）、LINE アカウント（LINE Developers 用）
- ターミナル（Mac なら「ターミナル」、Windows なら PowerShell）。`npx` が使える Node.js が入っていること

### 0-3. 作業順と所要時間

| # | 作業 | 必須 | 目安 | 待ち |
|---|---|---|---|---|
| A | Vercel デプロイ・ドメイン・環境変数 | 必須 | 30 分 | DNS 反映 数分〜数時間 |
| B | Supabase Auth（リダイレクト URL・Google・メール確認・SMTP） | 必須 | 30 分 | なし |
| C | Resend（メール送信） | 必須 | 30 分 | DNS 反映 |
| D | 規約・プライバシーポリシー・運営者情報 | 必須 | 法務レビュー次第 | |
| E | Web プッシュ（VAPID 鍵） | 推奨 | 10 分 | なし |
| F | Google カレンダー連携 | 推奨 | 1 時間 | 審査 2〜6 週（審査前もテストユーザーで利用可） |
| G | LINE 連携 | 任意 | 1 時間 | なし |
| H | スケジューラ・運営アカウント・動作確認 | 必須 | 1 時間 | |

最短では A・B・C・H を 1 日で終えて β を開始できる。E〜G は後から追加できる。未設定の機能は画面上に「この環境では未設定です」と表示されるだけで、サービス自体は動く。

---

## A. Vercel デプロイと環境変数

### A-0. ドメイン `zagumi.app` を Vercel で購入する

1. https://vercel.com/puzzliars-projects/~/domains を開く（チーム `puzzliar's projects` の **Domains**）
2. 右上 **Buy** を押し、検索欄に `zagumi.app` と入力 → 一覧の `zagumi.app`（初年度 $9.99、更新 $15/年）の **Buy** を押す
3. 購入期間（1 年）と **Auto-renew**（ON 推奨）を確認し、連絡先情報（氏名・住所・メール。Whois には公開されない）を入力 → 支払い方法を確認 → **Purchase**
4. 数分で一覧に `zagumi.app` が **Registered** として出る。ネームサーバーは自動で `ns1.vercel-dns.com` / `ns2.vercel-dns.com` になり、以降の DNS レコード（サブドメイン、Resend の認証レコード）は Vercel の Domains 画面で管理する
5. `.app` は HTTPS 必須（HSTS プリロード）だが、Vercel が証明書を自動発行するので追加の作業はない

> 購入後、以降のプロジェクトへのドメイン接続・DNS レコード・環境変数の登録は Claude から Vercel API 経由で行える（A-2〜A-5 の手作業は不要になる）。

### A-1. ブランチを main にマージする

1. ブラウザで https://github.com/puzzliar/theater-ticket/compare/main...claude/theater-rehearsal-management-xpzffv を開く
2. 緑の **Create pull request** ボタンを押す
3. タイトルはそのまま（例: 「ZAGUMIスケジュール v0.2」）でよい。ページ下の **Create pull request** を押す
4. 作成された Pull Request ページで、下部の緑の **Merge pull request** → **Confirm merge** を押す
5. 「Pull request successfully merged」と表示されれば完了。Vercel が `main` を自動でデプロイし始める（Vercel プロジェクト未作成なら A-2 で作ってからマージ後に再デプロイする）

### A-2. ZAGUMIスケジュール用の Vercel プロジェクトを作る

チケット販売用の `theater-ticket` プロジェクトはそのまま残し、**同じリポジトリから 2 つ目のプロジェクト**を作る。

1. https://vercel.com/new を開く（チーム `puzzliar's projects` が選ばれていることを左上で確認）
2. 「Import Git Repository」の一覧で `puzzliar/theater-ticket` の右の **Import** を押す（既に `theater-ticket` で使っているリポジトリでも、もう一度 Import できる）
3. **Project Name** を `zagumi-schedule` に書き換える（Claude が API で作成済みなら https://vercel.com/puzzliars-projects/zagumi-schedule を開き、A-3 の環境変数を確認するだけでよい）
4. Framework Preset が **Next.js** になっていることを確認（自動検出）。Root Directory は `./` のまま
5. **Environment Variables** の欄を開き、まず Key `NEXT_PUBLIC_APP`、Value `rehearsal` を入れて **Add**。続けて A-3 の「必須」の変数を 1 行ずつ入れる
6. **Deploy** を押す。数分で「Congratulations!」が出る
7. 以降の A-3〜A-6 はこの `zagumi-schedule` プロジェクトに対して行う。https://vercel.com/dashboard のプロジェクト一覧から `zagumi-schedule` をクリックして開く

> `theater-ticket` 側には `NEXT_PUBLIC_APP` を**設定しない**（未設定＝チケット販売として動く）。設定すると `ticket.zagumi.app` がZAGUMIスケジュールに変わってしまう。`NEXT_PUBLIC_BRAND_DOMAIN=zagumi.app` と `NEXT_PUBLIC_SITE_URL=https://ticket.zagumi.app` は設定する。

### A-2c. ブランドのトップページ用の Vercel プロジェクトを作る

ルートドメイン `zagumi.app` には各サービスへの入口となるブランドのトップページを置く。A-2 と同じ手順で `zagumi-brand` プロジェクトを作り、環境変数は `NEXT_PUBLIC_APP=brand`、`NEXT_PUBLIC_BRAND_DOMAIN=zagumi.app`、`NEXT_PUBLIC_SITE_URL=https://zagumi.app`、Supabase の URL と anon キーだけでよい（ログインや DB 書き込みは行わない）。ドメインは `zagumi.app` と `www.zagumi.app`（`zagumi.app` へ転送）を接続する。

### A-2b. ZAGUMIシフト用の Vercel プロジェクトを作る

イマーシブ公演のシフト組みは **ZAGUMIシフト** として別サービスで配信する。A-2 と同じ手順で **3 つ目のプロジェクト** を作る。

1. https://vercel.com/new → `puzzliar/theater-ticket` を **Import** → Project Name `zagumi-shift`
2. Environment Variables に Key `NEXT_PUBLIC_APP`、Value **`shift`** を入れて **Add**。続けて A-3 の「必須」の変数を同じ値で入れる。ただし `NEXT_PUBLIC_SITE_URL` は `https://shift.zagumi.app`、`EMAIL_FROM` は `ZAGUMIシフト <noreply@zagumi.app>`
3. **Deploy** → A-5 の手順で `shift.zagumi.app` を接続→ A-6 で `https://shift.zagumi.app/` が「この回、誰が入れるか。」のトップページになることを確認
4. 任意: 相互転送用に `zagumi-schedule` へ `NEXT_PUBLIC_SHIFT_SITE_URL`、`zagumi-shift` へ `NEXT_PUBLIC_SCHEDULE_SITE_URL` と `NEXT_PUBLIC_TICKET_SITE_URL` を登録する（相手サービスのパスを開いたときに相手のドメインへ転送する。画面上のリンクは出ない）
5. 以降、B-1 の Redirect URLs、F-3 のリダイレクト URI、G-2 の Webhook、H-1 のスケジューラは **スケジュールとシフトの両ドメイン分**を登録する（付録 2）。LINE の Messaging API チャネルはサービスごとに作るが、**同じプロバイダー `PUZZLIAR` の下**に作ること（同じプロバイダー内なら LINE のユーザー ID が共通になり、一度の連携で両サービスから通知できる）

### A-3. 環境変数を登録する

以下はZAGUMIスケジュールプロジェクト（`zagumi-schedule`）に登録する。チケット側（`theater-ticket`）の環境変数は変更しない。

1. Vercel のプロジェクト画面上部のタブ **Settings** をクリック
2. 左メニュー **Environment Variables** をクリック
3. 変数ごとに、**Key** と **Value** を入力し、Environments は **Production** と **Preview** の両方にチェック（既定で全部にチェックが入っている）→ **Save**
4. 既に登録済みの変数を変更する場合は、一覧の右端の **…** → **Edit** → Value を書き換えて **Save**

**必須（既存の変数は値を確認）**

| Key | Value | 備考 |
|---|---|---|
| `NEXT_PUBLIC_APP` | `rehearsal` | **ZAGUMIスケジュールプロジェクトのみ**。これで `/` がZAGUMIスケジュールのトップページになり、チケット機能は提供されなくなる |
| `NEXT_PUBLIC_BRAND_DOMAIN` | `zagumi.app` | 全プロジェクト共通。各サービスの URL（`schedule.` `shift.` `ticket.` のサブドメイン）がこれから決まる |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://whpbuqtnynhxejpbplpe.supabase.co` | チケットと同じ（共通アカウント） |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | B-0 で確認する `anon` キー | チケットと同じ |
| `SUPABASE_SERVICE_ROLE_KEY` | B-0 で確認する `service_role` キー | チケットと同じ。**秘匿** |
| `NEXT_PUBLIC_SITE_URL` | `https://schedule.zagumi.app` | **末尾に `/` を付けない** |
| `RESEND_API_KEY` | C-3 で取得 | C を終えてから登録 |
| `EMAIL_FROM` | `ZAGUMIスケジュール <noreply@zagumi.app>` | ZAGUMIスケジュールの通知の送信元（シフトは `ZAGUMIシフト <noreply@zagumi.app>`）。Resend で `zagumi.app` を認証する |
| `CRON_SECRET` | A-4 で生成したランダム文字列 | H-1 で同じ値を使う |
| `ORG_CREATION_OPEN` | `false` | 招待制 |
| `LINE_PUSH_MONTHLY_LIMIT` | `200` | |
| `REHEARSAL_DIGEST_HOUR` | `8` | |
| `REHEARSAL_REMINDER_HOUR` | `20` | |

**推奨・任意（各章で取得してから登録）**

| Key | 取得する章 |
|---|---|
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` `VAPID_PRIVATE_KEY` `VAPID_SUBJECT` | E |
| `GOOGLE_CLIENT_ID` `GOOGLE_CLIENT_SECRET` `GOOGLE_TOKEN_KEY` | F |
| `LINE_CHANNEL_SECRET` `LINE_CHANNEL_ACCESS_TOKEN` `LINE_ADD_FRIEND_URL` | G |
| `LINE_LOGIN_CHANNEL_ID` `LINE_LOGIN_CHANNEL_SECRET` `NEXT_PUBLIC_LINE_LOGIN_ENABLED` | G |

### A-4. ランダム文字列を作る（`CRON_SECRET` と `GOOGLE_TOKEN_KEY` 用）

ターミナルで次を実行し、出力された文字列をコピーする（2 回実行して 2 つ作る）:

```bash
openssl rand -base64 48
```

Windows で `openssl` が無い場合は PowerShell で:

```powershell
-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | % {[char]$_})
```

### A-5. ドメインを接続する

1. Vercel プロジェクト → **Settings** → 左メニュー **Domains**
2. 入力欄に `schedule.zagumi.app`（例: `schedule.zagumi.jp`）を入力し **Add** を押す
3. 「Add domain」のダイアログで既定のまま **Add** を押す
4. `zagumi.app` は Vercel で購入し DNS も Vercel 管理なので、必要な DNS レコードは自動で作られ、すぐに「Valid Configuration」になる。SSL 証明書も自動発行（数分）
5. 他のレジストラで買った場合だけ、その DNS 管理画面で `CNAME <サブドメイン> → cname.vercel-dns.com` を追加し、Vercel の Domains 画面で **Refresh** を押す

### A-6. 再デプロイして確認する

1. Vercel プロジェクト → 上部タブ **Deployments**
2. 一番上のデプロイ行の右端 **…** → **Redeploy** → ダイアログで **Redeploy**
3. Status が **Ready** になったら、ブラウザで次を開く
   - `https://schedule.zagumi.app/` → 「今日、どこに行けばいいか。」の紹介ページ（ヘッダーが「🎭 ZAGUMIスケジュール」）
   - `https://schedule.zagumi.app/login` → 「Google でログイン」ボタンと「新規登録」リンクがある
   - `https://schedule.zagumi.app/admin` → トップページに戻される（チケット機能はZAGUMIスケジュールでは提供しない）
   - `https://ticket.zagumi.app/` → 従来どおり「公演一覧」。ヘッダーにZAGUMIスケジュールへのリンクが**無い**ことを確認
   - `https://schedule.zagumi.app/terms` と `/privacy` → 文章が表示される

---

## B. Supabase Auth の設定

### B-0. API キーの場所（A-3 で使う）

1. https://supabase.com/dashboard/project/whpbuqtnynhxejpbplpe を開く（ログインを求められたら Supabase アカウントでログイン）
2. 左メニュー最下部の歯車 **Project Settings** → **API Keys**
3. **Legacy API Keys** タブに `anon` `public` と `service_role` `secret` がある。それぞれ右の **Copy** ボタンでコピー（`service_role` は **Reveal** を押してから）

### B-1. URL 設定（最重要）

1. https://supabase.com/dashboard/project/whpbuqtnynhxejpbplpe/auth/url-configuration を開く（左メニュー **Authentication** → **URL Configuration** でも同じ）
2. **Site URL** の欄を `https://schedule.zagumi.app` に書き換え → **Save**（メールのリンクが既定で向く先。ZAGUMIスケジュールを指定する）
3. **Redirect URLs** の **Add URL** を押し、次を 1 つずつ追加して **Save**:
   - `https://schedule.zagumi.app/auth/callback`
   - `https://schedule.zagumi.app/**`
   - `https://ticket.zagumi.app/auth/callback`（チケット側でも同じ ZAGUMIアカウントで Google ログインを使うため）
   - `https://ticket.zagumi.app/**`
   - `http://localhost:3000/**`（ローカル確認用）

ここが未登録だと、Google ログインやメール確認リンクの後に `/login?error=auth` へ戻される。Supabase の Auth 設定は 1 プロジェクトに 1 つなので、両サービスのドメインをここにまとめて登録する。

### B-2. Google ログインを有効にする

2026-12-13 に Supabase を新プロジェクト `zagumi` に移したため、旧プロジェクトの Google ログイン設定は引き継がれていない（同日の Auth ログで `provider is not enabled` を確認）。次の手順で設定する。

1. 先に F-1〜F-3 で ZAGUMI 専用の Google Cloud プロジェクトと OAuth クライアント `zagumi-web` を作る（カレンダー連携と共通のクライアント）。F-3 の 4 で、承認済みのリダイレクト URI に `https://whpbuqtnynhxejpbplpe.supabase.co/auth/v1/callback` を必ず入れる
2. https://supabase.com/dashboard/project/whpbuqtnynhxejpbplpe/auth/providers を開く
3. 一覧の **Google** をクリックして展開し、**Enable Sign in with Google** を ON にする
4. **Client ID (for OAuth)** と **Client Secret (for OAuth)** に、1 のクライアントの値を貼り付けて **Save**
5. 同じ画面に表示される **Callback URL (for OAuth)** が `https://whpbuqtnynhxejpbplpe.supabase.co/auth/v1/callback` であることを確認する
6. 確認: シークレットウィンドウで `https://schedule.zagumi.app/signup` → **Google で登録** を押し、Google のアカウント選択画面が出れば成功。OAuth 同意画面が「テスト」のあいだは、F-2 の 4 でテストユーザーに入れた Google アカウントだけが登録できる

Google が OFF のあいだは、登録・ログイン画面のボタンを押すと「現在 Google での登録・ログインを準備中です」と表示される（Supabase の公開設定 API で事前に確かめている。`src/lib/supabase/google-login.ts`）。

### B-2b. Google アカウントの追加（Manual linking）を有効にする

設定画面の「Google アカウントを追加」（1 つの ZAGUMIアカウントに複数の Google アカウントでログインできるようにする機能）に必要。

1. https://supabase.com/dashboard/project/whpbuqtnynhxejpbplpe/auth/providers を開き、ページ上部の **Settings** タブ（Authentication → Settings）へ
2. **Allow manual linking**（「Manual linking」）のトグルを **ON** にして **Save**
3. 確認: ログイン後 `/me/settings` の「ログインに使うアカウント」で **Google アカウントを追加** を押し、別の Google アカウントを選ぶと一覧に 2 つ目が並ぶ。OFF のままだと「この環境ではアカウントの追加が有効になっていません」と表示される

### B-3. メール確認を ON にする

1. 同じ **Providers** 画面で **Email** をクリックして展開
2. **Confirm email** を **ON**（新規登録時に確認メールを送る）
3. **Secure email change** を ON
4. **Save**

### B-4. メールテンプレート（任意）

1. https://supabase.com/dashboard/project/whpbuqtnynhxejpbplpe/auth/templates を開く
2. **Confirm signup** タブ → **Subject heading** を `【PUZZLIAR】メールアドレスの確認` に変更。本文は `{{ .ConfirmationURL }}` が残っていればよい → **Save**
3. 必要なら **Reset password** も同様に日本語化

### B-5. カスタム SMTP（Resend）を有効にする

Supabase 標準のメール送信は 1 時間あたり数通しか送れないため、C を終えてから設定する。

1. https://supabase.com/dashboard/project/whpbuqtnynhxejpbplpe/auth/smtp を開く（左メニュー **Authentication** → **Emails** → **SMTP Settings**）
2. **Enable Custom SMTP** を **ON**
3. 次を入力して **Save**:

| 項目 | 値 |
|---|---|
| Sender email | `noreply@zagumi.app`（C で認証したドメインのアドレス） |
| Sender name | `PUZZLIAR` |
| Host | `smtp.resend.com` |
| Port number | `465` |
| Username | `resend` |
| Password | C-3 で作った Resend の API キー |

4. **Authentication → Rate Limits**（https://supabase.com/dashboard/project/whpbuqtnynhxejpbplpe/auth/rate-limits）を開き、**Rate limit for sending emails** を `100`（1 時間あたり）程度に上げて **Save**。既定は 30 人/時

### B-6. 確認

1. 左メニュー **Authentication** → **Users** に harbingerstar@gmail.com などの既存ユーザーが見える
2. 左メニュー **Table Editor** → 左のテーブル一覧から `core_profiles` を開き、Users と同じ数の行があること

---

## C. Resend（メール送信）

### C-1. アカウント作成

1. https://resend.com/signup を開き、メールアドレスまたは GitHub で登録
2. 登録後 https://resend.com/overview が開く（無料枠: 月 3,000 通・1 日 100 通）

### C-2. 送信ドメインを認証する

1. 左メニュー **Domains** → 右上 **Add Domain**
2. Name に `zagumi.app` を入力、Region は **Tokyo (ap-northeast-1)** を選び **Add**（表示される TXT/MX/CNAME は Vercel の Domains → `zagumi.app` → **DNS Records** に追加する。Claude に頼めば API で追加できる）
3. 表示される **DNS Records** の表（DKIM の TXT または CNAME が 3 行前後、SPF 用の MX と TXT）を、DNS 管理画面に**表示どおり**追加する
   - お名前.com: 「ネームサーバーの設定」→「DNS 設定/転送設定」→ 対象ドメインの「DNS レコード設定」→ 各行を「追加」→ 最後に「確認画面へ進む」→「設定する」
   - Cloudflare: **DNS → Records → Add record** を行数分繰り返す。Proxy status は **DNS only**
4. Resend の Domain 画面で **Verify DNS Records** を押す。Status が **Verified**（緑）になるまで待つ（数分〜数時間。**Pending** のままなら 1 時間後に再度 Verify）

### C-3. API キーを作る

1. 左メニュー **API Keys** → **Create API Key**
2. Name: `puzzliar-app`、Permission: **Sending access**、Domain: 上で認証したドメイン → **Add**
3. 表示されたキー（`re_` で始まる）を**この場でコピー**（後から再表示できない）
4. Vercel の `RESEND_API_KEY`（A-3）と Supabase の SMTP Password（B-5）に貼り付ける

### C-4. リンクのトラッキングを OFF にする（重要）

Resend でクリック計測が ON だと Supabase の確認リンクが書き換えられて壊れることがある。

1. 左メニュー **Domains** → 対象ドメインをクリック
2. **Click Tracking** と **Open Tracking** が **Disabled** であることを確認（Enabled なら切り替える）

### C-5. 動作確認

B-5 まで終えたら、`https://schedule.zagumi.app/signup` で自分の別メールアドレスを登録し、確認メールが届いて件名が B-4 のものになっていること。

---

## D. 規約・プライバシーポリシー・運営者情報

リポジトリの `src/app/terms/page.tsx` と `src/app/privacy/page.tsx` はドラフト。

1. `https://schedule.zagumi.app/terms` と `https://schedule.zagumi.app/privacy` を印刷または PDF にして法務レビューに出す。確認してもらう論点: 無料提供と将来の有料機能（4 条）、空き時間の組織間共有（3 条）、退会時の匿名化（8 条）、Google ユーザーデータの限定的使用（プライバシー 3 項）
2. 修正内容を反映する: GitHub で https://github.com/puzzliar/theater-ticket/blob/main/src/app/privacy/page.tsx を開き、右上の鉛筆アイコン **Edit this file** → 文面を修正 → 右上 **Commit changes…** → **Commit changes**（main に直接コミットすると Vercel が自動デプロイする）。規約も同様
3. 運営者情報を追記する: プライバシーポリシー 7 項「お問い合わせ」に運営者名・所在地（市区町村まででよい）・問い合わせ先メールを書く
4. 版番号を更新する: `src/lib/core/types.ts` の `TERMS_VERSION` と `PRIVACY_VERSION` を確定日（例: `"2026-10-01"`）に変更してコミット
5. F-2 の Google 同意画面には `https://zagumi.app/privacy` を登録する

---

## E. Web プッシュ（VAPID 鍵）

1. ターミナルで次を実行:

```bash
npx web-push generate-vapid-keys
```

   初回は「Ok to proceed? (y)」と聞かれるので `y` を押す。次のように表示される:

```
Public Key:
BNx...（長い文字列）
Private Key:
abc...（長い文字列）
```

2. Vercel（A-3 の手順）で 3 つ登録する:
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = Public Key
   - `VAPID_PRIVATE_KEY` = Private Key
   - `VAPID_SUBJECT` = `mailto:support@puzzliar.jp`
3. A-6 の手順で Redeploy
4. 確認: スマホまたは PC の Chrome で `https://schedule.zagumi.app/me/settings` を開き（ログイン後）、「プッシュ通知(この端末)」に **この端末で受信する** ボタンが出る → 押す → ブラウザの「通知を許可しますか」で **許可** → 表示が「この端末で受信中」に変わる
   - iPhone の場合: Safari で開き、共有ボタン → **ホーム画面に追加** → ホーム画面のアイコンから開いてから上記を行う

鍵は一度決めたら変えない（変えると全端末の購読が無効になる）。

---

## F. Google ログインとカレンダー連携（Google Cloud）

ZAGUMI 専用の Google Cloud プロジェクトと OAuth クライアントを 1 つ作り、Supabase の Google ログイン（スケジュール・シフト・チケット共通）と Google カレンダー連携（スケジュール・シフト）の両方に使う。ほかのアプリ（貸切予約、オンライン人狼など）のプロジェクトとは共用しない（2026-12-13 にユーザーが決定）。

### F-1. 専用プロジェクトを作り Calendar API を有効化

1. https://console.cloud.google.com/ を開き、PUZZLIAR の Google アカウントでログイン
2. 画面上部のプロジェクト名（プルダウン）をクリック → 右上の **新しいプロジェクト**
3. プロジェクト名に `zagumi` と入力（場所は「組織なし」のままでよい）→ **作成**
4. 作成の通知が出たら、上部のプルダウンで `zagumi` が選ばれていることを確認（選ばれていなければ一覧から `zagumi` をクリック）
5. https://console.cloud.google.com/apis/library/calendar-json.googleapis.com を開き、青い **有効にする** を押す。「API が有効です」になれば完了

### F-2. OAuth 同意画面（Google Auth Platform）

1. https://console.cloud.google.com/auth/overview を開き（上部が `zagumi` のまま）、**開始** を押してウィザードに従う
   - アプリ情報: アプリ名 `ZAGUMI`、ユーザーサポートメール（プルダウンから PUZZLIAR のアドレスを選ぶ）→ **次へ**
   - 対象: **外部** → **次へ**
   - 連絡先情報: PUZZLIAR のアドレス → **次へ**
   - 「Google API サービス: ユーザーデータに関するポリシー」に同意のチェック → **続行** → **作成**
2. 左メニュー **ブランディング** を開き、次を入力して **保存**:

| 項目 | 値 |
|---|---|
| アプリ名 | ZAGUMI（ログイン画面に「ZAGUMI に移動」と出る。スケジュール・シフト・チケット共通のため、サービス名ではなくブランド名にする） |
| ユーザーサポートメール | PUZZLIAR のアドレス |
| アプリのロゴ | 空のまま（設定すると審査対象が増える） |
| アプリのホームページ | `https://zagumi.app/` |
| アプリのプライバシーポリシー | `https://zagumi.app/privacy` |
| アプリの利用規約 | `https://zagumi.app/terms` |
| 承認済みドメイン | `zagumi.app` と `whpbuqtnynhxejpbplpe.supabase.co`（**ドメインを追加** を 2 回押して 1 つずつ入力。後者は Supabase の Google ログインの戻り先） |

3. 左メニュー **データアクセス** → **スコープを追加または削除** → 右側のパネルで:
   - `openid`、`.../auth/userinfo.email`、`.../auth/userinfo.profile` にチェック（Google ログイン用）
   - 検索欄に `calendar` と入れ、`.../auth/calendar.events` と `.../auth/calendar.freebusy` にチェック（カレンダー連携用）
   - パネル下部 **更新** → 画面下部 **保存**
4. 左メニュー **対象** を開く:
   - 公開ステータスが **テスト** であることを確認（審査完了まではこのまま）
   - **テストユーザー** の **Add users** を押し、自分と β 参加者の Google アカウント（Gmail アドレス）を 1 行 1 件で入力 → **保存**（最大 100 名）。**テストのあいだは、ここに入れたアカウントしか Google で登録・ログインできない**

### F-3. OAuth クライアントを作る

1. 左メニュー **クライアント**（または https://console.cloud.google.com/auth/clients）→ **クライアントを作成**
2. アプリケーションの種類: **ウェブ アプリケーション**、名前: `zagumi-web`
3. **承認済みの JavaScript 生成元** → **URI を追加** を押し、次を 1 つずつ追加:
   - `https://schedule.zagumi.app`
   - `https://shift.zagumi.app`
   - `https://ticket.zagumi.app`
4. **承認済みのリダイレクト URI** → **URI を追加** で次を 1 つずつ追加:
   - `https://whpbuqtnynhxejpbplpe.supabase.co/auth/v1/callback`（Google ログイン）
   - `https://schedule.zagumi.app/api/google/callback`（スケジュールのカレンダー連携）
   - `https://shift.zagumi.app/api/google/callback`（シフトのカレンダー連携）
5. **作成** → ダイアログに **クライアント ID** と **クライアント シークレット** が表示される。両方コピー（シークレットは後から **クライアント** 一覧の `zagumi-web` をクリックしても確認できる）
6. Supabase の Google ログインに登録する（B-2 の 3〜4）
7. Vercel の `zagumi-schedule` と `zagumi-shift` の 2 プロジェクトに `GOOGLE_CLIENT_ID` と `GOOGLE_CLIENT_SECRET` を登録し、Redeploy する（A-3・A-6 の手順。`GOOGLE_TOKEN_KEY` は Claude が登録済み）。`theater-ticket`（チケット）はカレンダー連携を使わないので不要

### F-4. 動作確認

1. F-2 でテストユーザーに入れた Google アカウントで `https://schedule.zagumi.app/login` → **Google でログイン**
2. `https://schedule.zagumi.app/me/settings` → 「Google カレンダー」欄の **Google カレンダーと連携する**
3. Google の画面で「このアプリは Google で確認されていません」と出たら **詳細** → **ZAGUMIスケジュール（安全ではないページ）に移動** を押す（テスト状態では必ず出る）
4. 「カレンダーの予定の表示、編集…」にチェックが入った状態で **続行**
5. `/me/settings` に戻り「Google カレンダーと連携しました」と表示される
6. H-3 で予定に召集されると Google カレンダーに即時に予定が入り、`/me` の空き時間一覧に「Googleカレンダーの予定」が「不可」として入る

**テスト状態の注意**: 認可は 7 日で失効する。失効すると自動で連携が解除され、`/me/settings` に再連携ボタンが出る。β 参加者には「週 1 回再連携が必要」と伝えるか、F-5 を早めに進める。

### F-5. 審査を申請する（一般公開前）

申請するのは「ブランドの確認」（同意画面にアプリ名 ZAGUMI を出すため）と「機密性の高いスコープの確認」（`calendar.events`・`calendar.freebusy`）の 2 つ。確認センターから一緒に送る。2026-12-13 時点で Web 検索から確かめた要件で、Google の公式ページは Claude の環境から直接開けなかった。送信前に確認センターの画面の案内を優先する。

**事前に知っておくこと**
- ブランドの確認が済むまで、Google の画面には「ZAGUMI」ではなく `whpbuqtnynhxejpbplpe.supabase.co` が表示される（Supabase の戻り先がこのドメインのため）
- 承認済みドメインには、自分が所有を証明できるドメインだけを残す。`supabase.co` が入っていると、アプリ名がトップページと一致しないなどの理由で却下された例がある。リダイレクト URI（F-3 の 4）には残したままでよい
- 却下が続く場合の代わりの方法は、Supabase のカスタムドメイン（例: `auth.zagumi.app`。有料のアドオン。料金は Supabase の公式サイトで確認する）で戻り先を自分のドメインにすること

**手順**
1. ドメインの所有権を確認する: https://search.google.com/search-console を、Google Cloud のプロジェクト `zagumi` のオーナーと同じ Google アカウントで開く → 左上のプロパティ選択 → **プロパティを追加** → 左の **ドメイン** に `zagumi.app` → **続行** → 表示された TXT レコード（`google-site-verification=...`）をコピー
2. Vercel → チームの **Domains** → `zagumi.app` → **DNS Records** に、Type `TXT`、Name は空欄（@）、Value に 1 でコピーした値を入れて **Add**。Search Console に戻り **確認**（反映に数分〜数時間かかることがある）
3. https://console.cloud.google.com/auth/branding（プロジェクト `zagumi`）で次を確かめて **保存**
   - アプリ名 `ZAGUMI`、ホームページ `https://zagumi.app/`、プライバシーポリシー `https://zagumi.app/privacy`、利用規約 `https://zagumi.app/terms`
   - 承認済みドメインが `zagumi.app` だけになっていること（`whpbuqtnynhxejpbplpe.supabase.co` があれば、欄の文字を消してから右のごみ箱を押す）
4. 外部から確かめる: シークレットウィンドウで `https://zagumi.app/` を開き、ログインなしで「ZAGUMI」の名前とサービスの説明、フッターのプライバシーポリシーへのリンクが見えること。`https://zagumi.app/privacy` の 5 項「Google ユーザーデータの取り扱い」に限定的使用の記載があること
5. デモ動画を撮る（2〜3 分。画面録画）。英語の説明字幕かナレーションを付けると審査で伝わりやすい
   - アドレスバーに `schedule.zagumi.app` が見える状態で「Google でログイン」→ Google の画面 → ログイン
   - `/me/settings` →「Google カレンダーと連携する」→ Google の同意画面（アプリ名とスコープが読める状態）→ 許可
   - 主催者として稽古の予定を作る → 召集された本人の Google カレンダーに予定が入る（`calendar.events` の用途）
   - `/me` で「今すぐ取り込む」→ Google カレンダーの予定ありの時間が「不可」として入る（`calendar.freebusy` の用途）
   - 「連携を解除」→ カレンダーから予定が消える
6. 動画を YouTube Studio にアップロードし、公開設定を **限定公開** にしてリンクをコピー
7. https://console.cloud.google.com/auth/verification（左メニュー **確認センター**）→ **確認を準備**（または **確認のために送信**）を押し、フォームに記入
   - スコープごとの理由（英語で書く）:
     - `calendar.events`: "ZAGUMI registers, updates and deletes rehearsal and performance events in the user's own Google Calendar when the user is called to them. It does not read or modify any other events."
     - `calendar.freebusy`: "ZAGUMI reads only busy time ranges to mark the user as unavailable in the schedule. It does not read event titles, locations or attendees."
     - 狭いスコープで足りない理由: "calendar.events is the narrowest scope that allows creating events. calendar.freebusy returns only busy ranges without event details."
   - デモ動画の URL（6 のリンク）
   - 「Google API サービスのユーザーデータに関するポリシー（限定的使用の要件を含む）に準拠」に同意のチェック
8. **送信**。Google から support のアドレス（F-2 で入れたもの）にメールで質問が来たら返信する。目安は、ブランドの確認が数営業日、機密性の高いスコープの確認が 3〜5 営業日。追加の質問があると数週間かかる
9. 承認後、https://console.cloud.google.com/auth/audience の **アプリを公開**（本番環境に公開）を押す。以後はテストユーザーの制限と 7 日での連携切れがなくなる。続けて手順 I（`ORG_CREATION_OPEN=true` など）へ

---

## G. LINE 連携（LINE Developers）

### G-1. プロバイダーを作る

1. https://developers.line.biz/console/ を開き、**LINE アカウントでログイン**（PUZZLIAR 運営用の LINE アカウント）
2. 初回は開発者名とメールアドレスの登録画面 → 入力して **作成**
3. 「プロバイダー」の **作成** ボタン → プロバイダー名 `PUZZLIAR` → **作成**

ログインチャネルと Messaging API チャネルは**必ずこのプロバイダー配下**に作る（同じ人の userId が一致するため）。

### G-2. Messaging API チャネル（通知・返信用）

1. プロバイダー `PUZZLIAR` の画面で **チャネル設定** タブ → **新規チャネル作成** → **Messaging API** を選ぶ
2. 「LINE 公式アカウントを作成」への案内が出た場合は **LINE Official Account Manager** に遷移するので、そこで:
   - アカウント名 `ZAGUMIスケジュール`、業種 大業種 **サービス**／小業種 **その他** など → **確認** → **完了**
   - 作成後、右上 **設定** → 左メニュー **Messaging API** → **Messaging API を利用する** → プロバイダーで `PUZZLIAR` を選択 → **同意する** → プライバシーポリシー URL（任意）→ **OK**
3. LINE Developers コンソールに戻り、プロバイダー `PUZZLIAR` 配下に Messaging API チャネルが出ているのでクリック
4. **チャネル基本設定** タブ:
   - **チャネルシークレット** の値をコピー → Vercel `LINE_CHANNEL_SECRET`
5. **Messaging API 設定** タブ:
   - **Webhook URL** の **編集** → `https://schedule.zagumi.app/api/line/webhook` → **更新** → **検証** ボタンを押して「成功」が出ること
   - **Webhook の利用** を **ON**
   - ページ下部 **チャネルアクセストークン（長期）** の **発行** → 表示されたトークンをコピー → Vercel `LINE_CHANNEL_ACCESS_TOKEN`
   - 同じタブ上部の **QR コード**／**ボットのベーシック ID** の近くにある **友だち追加 URL**（`https://lin.ee/…`）をコピー → Vercel `LINE_ADD_FRIEND_URL`（見当たらなければ LINE Official Account Manager の **ホーム** → **友だちを増やす** → **友だち追加ガイド** → URL をコピー）
6. **自動応答を止める**（重要）: https://manager.line.biz/ を開き、公式アカウント `ZAGUMIスケジュール` → 右上 **設定** → 左メニュー **応答設定**:
   - **応答メッセージ** を **オフ**
   - **Webhook** を **オン**
   - **あいさつメッセージ** は任意（オンなら Messaging API 側の follow 応答と二重になるのでオフ推奨）
7. Vercel で A-6 の手順で Redeploy

### G-3. LINE ログインチャネル（任意）

1. プロバイダー `PUZZLIAR` → **チャネル設定** → **新規チャネル作成** → **LINE ログイン**
2. 入力: チャネル名 `ZAGUMIスケジュール ログイン`、チャネル説明、アプリタイプ **ウェブアプリ**、メールアドレス → 規約に同意 → **作成**
3. **チャネル基本設定** タブ:
   - **チャネル ID** → Vercel `LINE_LOGIN_CHANNEL_ID`
   - **チャネルシークレット** → Vercel `LINE_LOGIN_CHANNEL_SECRET`
   - ページ下部 **OpenID Connect** → **メールアドレス取得権限** の **申請** → 申請フォームでプライバシーポリシー URL（`https://schedule.zagumi.app/privacy`）と利用目的を入力して送信（承認まで LINE のメールは取得できないが、ログイン自体は動く）
   - **リンクされたボット** → G-2 の Messaging API チャネルを選択（ログイン時に友だち追加を案内できる）
4. **LINE ログイン設定** タブ:
   - **コールバック URL** の **編集** → `https://schedule.zagumi.app/auth/line/callback` → **更新**
5. チャネル画面上部のステータスが **開発中** なら、**公開** ボタンを押して **公開済み** にする（開発中のままだと管理者以外がログインできない）
6. Vercel で `NEXT_PUBLIC_LINE_LOGIN_ENABLED` = `true` を登録して Redeploy。`/login` に「LINE でログイン」が出る

### G-4. 料金プランの確認

1. https://manager.line.biz/ → 公式アカウント → 右上 **設定** → 左メニュー **利用と請求** → **月額プラン**
2. **コミュニケーションプラン（無料）** であることを確認。無料枠は月 200 通のプッシュ。アプリの `LINE_PUSH_MONTHLY_LIMIT=200` がこれに対応する。プランを上げた場合は変数も合わせる

### G-5. 動作確認

1. スマホの LINE で `LINE_ADD_FRIEND_URL` を開き **追加**。「友だち追加ありがとうございます…」と返信が来る
2. `https://schedule.zagumi.app/me/settings` → 「LINE」欄の **連携コードを発行(10分有効)** → 6 桁の数字が出る
3. LINE でそのトークに `連携 123456`（自分の数字）と送る → 「○○ さんとして連携しました」と返る
4. `今日` と送る → 予定（無ければ「今日の予定はありません。」）が返る

---

## H. スケジューラ・運営アカウント・動作確認

### H-1. 定時通知のスケジューラ

毎朝の予定配信・前日リマインド・Google 取り込みは `/api/cron/rehearsal-notify` を **15 分おき**に呼ぶことで動く（時刻の判定はアプリ側なので、頻繁に呼んでよい）。

**方法 1: cron-job.org（無料・推奨）**

1. https://cron-job.org/en/signup/ でアカウント作成（メール確認あり）→ https://console.cron-job.org/jobs を開く
2. 右上 **CREATE CRONJOB**
3. **Common** タブ:
   - Title: `rehearsal-notify`
   - URL: `https://schedule.zagumi.app/api/cron/rehearsal-notify`
   - Execution schedule: **Every 15 minutes** を選ぶ
4. **Advanced** タブ:
   - **Headers** の **Add** → Key `Authorization`、Value `Bearer <CRON_SECRET の値>`（`Bearer` と値の間に半角スペース）
   - Request method: **GET**
5. 右下 **CREATE**
6. 一覧に戻り、作った行の右の **▶（Execute now）** を押す → **History** タブで Status が **200 OK**、Response body が `{"skipped":true,"hour":…}` または `{"hour":…,"jobs":[…]}` なら成功。`401` なら Authorization ヘッダーの値が違う
7. チケット側のリマインド用に、URL `https://schedule.zagumi.app/api/cron/send-reminders`、Every 10 minutes で同様にもう 1 件作る（未登録の場合）

**方法 2: Supabase pg_cron（cron-job.org を使わない場合）**

1. https://supabase.com/dashboard/project/whpbuqtnynhxejpbplpe/sql/new を開く（左メニュー **SQL Editor** → **New query**）
2. 次を貼り付け、`schedule.zagumi.app` と `<CRON_SECRET>` を置き換えて右下 **Run**:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'rehearsal-notify', '*/15 * * * *',
  $$ select net.http_get(
       url := 'https://schedule.zagumi.app/api/cron/rehearsal-notify',
       headers := '{"Authorization": "Bearer <CRON_SECRET>"}'::jsonb) $$
);
```

3. 「Success. No rows returned」または jobid が返れば登録完了。左メニュー **Integrations** → **Cron** で一覧と実行履歴を見られる

**手動での動作確認**（どちらの方法でも）: ターミナルで

```bash
curl -H "Authorization: Bearer <CRON_SECRET>" "https://schedule.zagumi.app/api/cron/rehearsal-notify?force=digest"
```

`{"hour":…,"jobs":["digest"],"digest":0,…}` のような JSON が返る。今日の召集がある人にダイジェストが送られる（`digest` が送信件数）。

### H-2. 運営アカウントと主催者コード

1. `https://schedule.zagumi.app/login` → メール `harbingerstar@gmail.com` と既存パスワードで **メールでログイン**（この 1 アカウントだけ運営権限が付与済み。パスワード不明なら Supabase → **Authentication** → **Users** → 該当行の **…** → **Send password recovery** でリセット）
2. 初回は `/onboarding` が開く。表示名を入力し、必須の 2 つにチェック → **はじめる**
3. `/me` が開く。画面上部ヘッダーの **運営** をクリック（`https://schedule.zagumi.app/platform`）
4. 「主催者コード」の入力欄に、メモ（例: `劇団○○ 佐藤さん`）、使用回数 `1`、有効日数 `30` を入れて **発行**。`PZ-XXXXXXXX` 形式のコードが一覧に出る。β 参加劇団ごとに 1 つ発行して渡す
5. 運営権限を追加したい場合は Supabase SQL Editor（H-1 方法 2 の手順 1）で:

```sql
update core_profiles set is_platform_admin = true where email = '<メールアドレス>';
```

6. 自劇団（PUZZLIAR）は既に `https://schedule.zagumi.app/o/puzzliar` にあり、harbingerstar@gmail.com がオーナー。ヘッダーに **PUZZLIAR** のリンクが出ている

### H-3. エンドツーエンド動作確認（2 アカウントで行う）

アカウント A = 運営（harbingerstar@gmail.com、通常のブラウザ）、アカウント B = β 参加者役（別のブラウザまたはシークレットウィンドウ。dai@puzzliar.jp で Google ログイン、または新しいメールで登録）。

| # | 誰 | 操作 | 期待結果 |
|---|---|---|---|
| 1 | B | `https://schedule.zagumi.app/signup` → 表示名・メール・パスワード → 規約にチェック → **メールで登録** | 「確認メールを送信しました」。届いたメールのリンクを開くと `/onboarding` → 同意 → `/me` |
| 2 | B | 別ブラウザで `/login` → **Google でログイン** | `/onboarding` または `/me`。Supabase → Users に google の行が増える |
| 3 | A | `/orgs/new` → 団体名 `テスト劇団`、URL 名 `test-troupe` → **作成する**（運営はコード不要） | `https://schedule.zagumi.app/o/test-troupe?created=1` に遷移。ヘッダーに「テスト劇団」 |
| 4 | A | `/o/test-troupe` → 「新しいプロダクション」に公演名 `秋公演` → **作成**（先に公演を作る）。ヘッダー **メンバー** → 「参加者台帳」で名前 `テスト花子`、区分 キャスト → **仮メンバーを追加**。「招待リンク」でラベル `β テスト`、「この招待で参加する公演」の `秋公演` にチェック → **発行** | QR と `https://schedule.zagumi.app/join/xxxx` が表示され、カードに「参加する公演: 秋公演」と出る |
| 5 | B | 上のリンクを開く → 画面に「参加する公演: 秋公演」が出ている → 関わり方 キャスト → **参加する** | `/o/test-troupe?joined=1`。「この団体での参加者登録」に **テスト花子(キャスト) は私です** ボタン → 押す → 消える。`/o/test-troupe/p/<秋公演>` の参加メンバーに テスト花子 が入っている |
| 6 | A | `/o/test-troupe/p/<秋公演>` → シーン欄でコード `1-1`、シーン名 `冒頭`、必要メンバーに テスト花子 → **追加** → 「稽古枠を作成」で明日の日付・18:00〜21:00、対象シーン `1-1`、「作成時に召集を通知」ON → **作成する** | 予定詳細に遷移。メンバー表に テスト花子（未回答）。B にメール（E/G 設定済みならプッシュ／LINE）が届く |
| 6b | A | `/o/test-troupe` で 2 つ目の公演 `冬公演` を作成 → ヘッダー **メンバー** → 参加者台帳の テスト花子 の行で `冬公演` にチェック → **公演を保存** | `/o/test-troupe/p/<冬公演>` の参加メンバーに テスト花子 が入る。B の `/me` には両公演の召集が並ぶ |
| 7 | B | `/me` → 「要対応」の予定で **参加** | 表示が「参加」。A が予定詳細を再読み込みすると回答が「参加」 |
| 8 | B | `/me` → 空き時間の登録で、明後日・「参加できない」・終日 → **登録** | 一覧に「不可」が出る。A が `/o/test-troupe/availability` を開くと該当日に赤い「不可」 |
| 9 | A | 予定を作成する画面で明後日 18:00〜21:00、シーン `1-1` を選び **参加可否を確認** | テスト花子に「× 不可」と表示 |
| 10 | A | 予定詳細 → 「代役募集」で欠ける人 テスト花子 → **代役を募集する** | 「[募集中] テスト花子 さんの代役 / 候補 0 名」（候補がいる劇団では候補に通知が届き、「入れます」で確定） |
| 11 | A | 予定詳細 → シーン `1-1` を **実施** → 「保存と同時に完了にする」にチェック → **記録を保存** | プロダクション画面のシーン進捗が `1 / 1`、「未消化 0」「全シーン一巡済み」 |
| 12 | B | `/me/settings` → **Google カレンダーと連携する**（F 設定後） | Google カレンダーに `[稽古] テスト劇団 秋公演` が入る |
| 13 | B | `/me/settings` → 「自分の予定・出欠・空き時間を CSV でダウンロード」 | CSV が保存される |
| 14 | B | `/me/settings` → **アカウントを削除(退会)** → `退会` と入力 → **退会する** | `https://schedule.zagumi.app/?deleted=1`（「退会が完了しました」）。A の **メンバー** から B が消え、参加者台帳に「退会済みユーザー」 |

14 の後、B は同じメールで再登録できる。テスト劇団は A の `/o/test-troupe/settings` → **アーカイブする** で片付ける。

### H-3b. 個人向け機能の動作確認（B のアカウントで行う）

| # | 操作 | 期待結果 |
|---|---|---|
| 1 | `/me` → **セルフ公演** の欄で公演名 `テスト自主公演` を入れて **セルフ公演を作る** | 「セルフ公演を作りました」の公演ページ。ヘッダーに「セルフ公演」の表示 |
| 2 | 公演ページ → **日程を貼り付けて取り込む** → 枠に `10/12(日) 13:00-17:00 稽古 @区民センター` と `10/18〜10/19 13:00〜18:00 通し稽古` の 2 行を貼り **読み取る** | 3 件がプレビューに並ぶ（日付・時間・種別が入っている） |
| 3 | **チェックした予定を登録** | 公演ページに 3 件の予定。`/me` の 2 週間表示にも出る（日付が範囲内なら） |
| 4 | `/me/availability` → 期間はそのまま **作り直す** → **テキストをコピー** | 「【空き状況】〜」の文章がクリップボードに入る。登録した予定の日が × または △ |
| 5 | 同ページ → **上の期間で共有リンクを発行** → URL をシークレットウィンドウで開く | ログインなしで ○×△ の一覧が見える。座組名や公演名は出ない |
| 6 | スマホで `/me/availability` → **LINE で送る** | LINE アプリが開き、文章が入力欄に入った状態で送り先を選べる |
| 7 | 公演ページの予定作成で **仮押さえ** にチェックして作成 | 一覧と `/me` に「仮」バッジ。別の時間が重なる予定があれば `/me` に「仮押さえが重なっています」 |
| 8 | 予定詳細 → **本決まりにする** | 「仮」が消え、召集メンバーに予定変更の通知 |
| 9 | `/me/site` → URL 名 `test-b`、肩書き、プロフィール文を入れて **ページを公開する** にチェック → **保存** → 写真をアップロード | `https://schedule.zagumi.app/test-b` が開き、写真・プロフィール・出演履歴（テスト自主公演）が表示される |
| 10 | 公演ページ → **主催者に引き渡す** → **引き渡しリンクを発行** → URL を A（座組の管理者）で開き **この座組で引き受ける** | A の座組に公演が移り、B が A の座組のメンバーに追加されている。B の `/me` では座組名が A のものに変わる |
| 11 | A でヘッダーの **出演者** を押す | サイドバーがマイスケジュール等に変わり、座組ページの編集フォームが消える。**主催者** に戻すと `/manage`（主催ホーム）に座組と公演、直近の予定の出欠が並ぶ |
| 12 | A の `/me/settings` → 「ログインに使うアカウント」→ **Google アカウントを追加** → 別の Google アカウントを選ぶ | 一覧に 2 つ目の Google が並ぶ（B-2b が必要）。ログアウト後、その Google アカウントでログインしても A のデータが見える |
| 14 | **ZAGUMIシフト**（`https://shift.zagumi.app`）に A でログイン → 主催者モードで `/o/test-troupe` → 「新しい公演」で `体験展` を作成 → 「シフト表」で役割 `案内人` 2 名を追加 → 回を一括で作る（明日〜明後日、`11:00, 14:00`、90 分、全員に聞く ON） | 4 回が作られ、B に「シフト希望の受付」の通知。B がシフトのドメインで `/me` を開くと「シフト希望の受付中」が出て、回ごとに 入れる／未定／入れない を押せる。スケジュールのドメインの `/me` にはこの公演が**出ない** |
| 16 | B が LINE(シフト用チャネル)で「希望」と送る → 「入れる 1」と送る | 受付中の回が番号つきで返り、1 番の回が「入れる」になる(シフトのドメインの `/me` でも反映) |
| 15 | B が 2 回に「入れる」→ A が **希望から自動で埋める** → **確定を一斉通知** | A の表で B が案内人の枠に入り、B に召集通知。B の 2 週間の予定に「案内人」バッジつきで表示され、確定していない回は表示されない |
| 13 | A の `/me/settings` → Google カレンダー「主催者用」→ **主催者用のカレンダーを連携する** → 劇団用の Google アカウントを選ぶ | 「主催者用の Google カレンダーと連携しました」。その Google カレンダーに座組の予定が入る（出演者用とは別アカウントでよい） |

### H-4. β 参加劇団への案内文（例）

> ZAGUMIスケジュール（β）のご案内
>
> ■ 主催者の方
> 1. `https://schedule.zagumi.app/signup` で登録（Google アカウントが簡単です）
> 2. `https://schedule.zagumi.app/orgs/new` から劇団を作成。主催者コード: `PZ-XXXXXXXX`
> 3. 劇団ページ上部の「メンバー」→「招待リンク」を発行し、キャストの LINE グループに貼ってください
>
> ■ キャストの方
> 1. 主催者から届いた招待リンクを開き、登録して「参加する」
> 2. `https://schedule.zagumi.app/me/settings` で通知の受け取り方と Google カレンダー連携を設定できます
>
> ※ Google カレンダー連携は現在 Google の審査中のため、事前にお知らせいただいた Google アカウントのみ利用でき、1 週間ごとに再連携が必要です。iCal 購読 URL（設定画面）はどなたでも使えます。

---

## I. 一般公開への切り替え（β 終了時）

1. F-5 の審査が承認されたら、Google Auth Platform の **対象** → **本番環境に公開**
2. Vercel → Settings → Environment Variables → `ORG_CREATION_OPEN` を **Edit** → `true` → **Save** → A-6 の Redeploy
3. `src/components/RehearsalLanding.tsx` の「現在はクローズド β として招待制で運用しています…」の段落を削除または書き換え（D-2 と同じ GitHub 上の編集手順）
4. LINE: G-4 の画面でプランを見直し、`LINE_PUSH_MONTHLY_LIMIT` を合わせる
5. Supabase: B-5 の Rate Limits と Resend の上限（https://resend.com/settings/billing）を利用者数に合わせる
6. トップページ（`/`）と `/privacy` に問い合わせ先を明記する

---

## J. 日常運用とトラブルシューティング

### J-1. 見るところ

- **アプリのエラー**: Vercel プロジェクト → 上部タブ **Logs** → 検索欄に `google sync failed` / `webpush failed` / `LINE API error` / `line webhook failed`。単発なら無視。同じ人で繰り返すなら本人に連携の再設定を案内
- **セキュリティ診断**: https://supabase.com/dashboard/project/whpbuqtnynhxejpbplpe/database/security-advisor を月 1 回。新しい ERROR が出ていないこと
- **LINE 無料枠の消費**: Supabase SQL Editor で

```sql
select count(*) from rh_notifications
where channel = 'line' and sent_at >= date_trunc('month', now() at time zone 'Asia/Tokyo');
```

- **スケジューラの死活**: cron-job.org → Jobs → `rehearsal-notify` → **History** に 200 が並んでいること

### J-2. よくある症状と対処

| 症状 | 原因と対処 |
|---|---|
| Google ログイン後に `/login?error=auth` に戻る | B-1 の Redirect URLs に `https://schedule.zagumi.app/auth/callback` が無い、または `NEXT_PUBLIC_SITE_URL` が実際のドメインと違う |
| メール確認リンクを開いても登録が完了しない | 同上。Supabase の Site URL を確認。Resend の Click Tracking が ON（C-4） |
| 確認メールが届かない | B-5 の SMTP 未設定（標準 SMTP は数通/時）。Resend の Domain が Verified でない。Resend → **Emails** で送信履歴と bounce を確認 |
| Google 連携で「連携に失敗しました」 | F-3 のリダイレクト URI 不一致、または F-1 の API 未有効化。Vercel Logs に `token endpoint 400` |
| Google 連携が 1 週間で切れる | 同意画面がテスト状態。F-5 を進める |
| Google の同意画面で「アクセスをブロック: このアプリは確認されていません」 | 本人がテストユーザーに未登録。F-2 の **対象** → **テストユーザー** に追加 |
| LINE で「今日」と送っても返事がない | G-2 の Webhook が OFF／応答メッセージが ON／`LINE_CHANNEL_SECRET` が違う（署名検証 401）。LINE Developers の Webhook **検証** ボタンで確認 |
| LINE プッシュが届かずメールになる | 月間上限到達（J-1 の SQL で件数確認） |
| プッシュ通知のボタンが出ない | E の鍵未設定、または iPhone でホーム画面に追加していない |
| 招待リンクで「招待が見つかりません」 | 期限切れ・無効化・回数超過。**メンバー** 画面で再発行 |
| 主催者が組織を作れない | 招待制。`/platform` でコードを発行して渡す |
| 毎朝の通知が来ない | H-1 の Job が停止（cron-job.org は連続失敗で自動停止する）。History を確認して **Enable**。`CRON_SECRET` 不一致なら 401 |
| デプロイ後に画面が真っ白／500 | Vercel Logs を確認。環境変数の入れ忘れが多い（特に `SUPABASE_SERVICE_ROLE_KEY`） |

### J-3. データの復旧

- 誤って除名したメンバー: 本人が招待リンクから再参加すれば、参加者台帳の同じレコードに戻る
- アーカイブした組織: `/platform` の組織一覧で **有効化**（または SQL `update core_organizations set status = 'active' where slug = '<slug>'`）
- 退会は取り消せない（匿名化済み）

---

## 付録 1. 環境変数一覧

| Key | 必須 | 用途 | 取得箇所 |
|---|---|---|---|
| `NEXT_PUBLIC_APP` | 必須 | `rehearsal`＝ZAGUMIスケジュール、`shift`＝ZAGUMIシフト、`brand`＝ブランドのトップとして配信（未設定＝チケット販売） | A-2、A-2b、A-2c |
| `NEXT_PUBLIC_BRAND_DOMAIN` | 必須 | `zagumi.app`。各サービスのサブドメイン URL の元 | A-0 |
| `NEXT_PUBLIC_TICKET_SITE_URL` `NEXT_PUBLIC_SCHEDULE_SITE_URL` `NEXT_PUBLIC_SHIFT_SITE_URL` | 任意 | `NEXT_PUBLIC_BRAND_DOMAIN` から導かれる既定を個別に上書きしたいときだけ | A-2b |
| `NEXT_PUBLIC_SUPABASE_URL` `NEXT_PUBLIC_SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` | 必須 | DB・認証（チケットと共通） | B-0 |
| `NEXT_PUBLIC_SITE_URL` | 必須 | 公開 URL | 0-1 |
| `RESEND_API_KEY` `EMAIL_FROM` | 必須 | メール通知 | C-3 |
| `CRON_SECRET` | 必須 | 定時通知の保護 | A-4 |
| `ORG_CREATION_OPEN` | 必須 | `false`=招待制 | |
| `REHEARSAL_DIGEST_HOUR` `REHEARSAL_REMINDER_HOUR` | 任意 | 通知時刻（既定 8／20） | |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` `VAPID_PRIVATE_KEY` `VAPID_SUBJECT` | 推奨 | Web プッシュ | E |
| `GOOGLE_CLIENT_ID` `GOOGLE_CLIENT_SECRET` | 推奨 | Google カレンダー | F-3 |
| `GOOGLE_TOKEN_KEY` | 推奨 | トークン暗号化鍵（変更禁止） | A-4 |
| `LINE_CHANNEL_SECRET` `LINE_CHANNEL_ACCESS_TOKEN` `LINE_ADD_FRIEND_URL` `LINE_PUSH_MONTHLY_LIMIT` | 任意 | LINE 通知・返信 | G-2 |
| `LINE_LOGIN_CHANNEL_ID` `LINE_LOGIN_CHANNEL_SECRET` `NEXT_PUBLIC_LINE_LOGIN_ENABLED` | 任意 | LINE ログイン | G-3 |

## 付録 2. 登録する URL 一覧（コピー用）

| 登録先 | 画面 | 値 |
|---|---|---|
| Supabase | Authentication → URL Configuration → Site URL | `https://schedule.zagumi.app` |
| Supabase | 同 → Redirect URLs | `https://schedule.zagumi.app/auth/callback`、`https://schedule.zagumi.app/**`、`https://shift.zagumi.app/auth/callback`、`https://shift.zagumi.app/**`、`https://ticket.zagumi.app/auth/callback`、`https://ticket.zagumi.app/**` |
| Google Cloud | クライアント → 承認済みのリダイレクト URI | `https://schedule.zagumi.app/api/google/callback`、`https://shift.zagumi.app/api/google/callback`、`https://whpbuqtnynhxejpbplpe.supabase.co/auth/v1/callback` |
| Google Cloud | ブランディング → ホームページ／プライバシー／規約 | `https://schedule.zagumi.app/`、`/privacy`、`/terms` |
| LINE Developers | Messaging API 設定 → Webhook URL | `https://schedule.zagumi.app/api/line/webhook`（シフト用チャネルは `https://shift.zagumi.app/api/line/webhook`） |
| LINE Developers | LINE ログイン設定 → コールバック URL | `https://schedule.zagumi.app/auth/line/callback` |
| cron-job.org | Job URL | `https://schedule.zagumi.app/api/cron/rehearsal-notify` と `https://shift.zagumi.app/api/cron/rehearsal-notify`（それぞれ Header `Authorization: Bearer <CRON_SECRET>`） |

## 付録 3. 公開前チェックリスト

> 順序と所要時間つきの残タスク一覧は `docs/LAUNCH-TASKS.md` を参照。

- [ ] A-0 `zagumi.app` を Vercel で購入 ／ A-1 `main` にマージ済み ／ A-2 `zagumi-schedule`・A-2b `zagumi-shift`・A-2c `zagumi-brand` の 3 プロジェクトに環境変数 ／ A-5 `zagumi.app` `schedule.` `shift.` `ticket.` が Valid Configuration ／ A-6 4 つのトップページが開く
- [ ] A-3 必須 12 変数をZAGUMIスケジュールプロジェクトに登録
- [ ] B-1 Site URL と Redirect URLs ／ B-3 Confirm email ON ／ B-5 Custom SMTP ON
- [ ] C-2 Resend Domain が Verified ／ C-4 Click Tracking Disabled
- [ ] D 規約・ポリシー確定、運営者情報記載、`TERMS_VERSION` 更新
- [ ] E `/me/settings` で「この端末で受信する」が出て通知が届く
- [ ] F-1 Calendar API 有効 ／ F-2 テストユーザー登録 ／ F-4 連携成功
- [ ] G-2 Webhook 検証成功・応答メッセージ OFF ／ G-5 「今日」に返事が来る
- [ ] H-1 Job の History が 200 ／ `?force=digest` で JSON が返る
- [ ] H-2 運営ログイン、主催者コード発行
- [ ] H-3 の 14 項目がすべて期待結果どおり
- [ ] B-2b Manual linking ON ／ Authentication → Settings → Password の Leaked password protection ON
- [ ] H-3b の 16 項目（セルフ公演・取り込み・空き状況・仮押さえ・公式サイト・引き渡し・モード切替・Google アカウント追加・ZAGUMIシフトでのシフト組み・LINE からのシフト希望回答）が期待結果どおり
- [ ] H-4 の案内文を β 参加劇団へ送付
