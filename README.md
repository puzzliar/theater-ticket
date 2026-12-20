# ZAGUMI — 🎭 ZAGUMIスケジュール / 🗂 ZAGUMIシフト / 🎫 ZAGUMIチケット / 💴 ZAGUMI精算

小劇場向けブランド **ZAGUMI**（座組）の 4 つのサービスを 1 つのリポジトリで開発している。運営は PUZZLIAR。**アカウント（ZAGUMIアカウント）は共通（同じ Supabase Auth・`core_` 基盤）だが、サービスとしては独立**しており、別ドメイン・別 Vercel プロジェクトで配信する。環境変数 `NEXT_PUBLIC_APP` でどれとしてビルドするかを切り替える（`rehearsal`＝スケジュール、`shift`＝シフト、`pay`＝精算、`brand`＝ブランドのトップ、未設定＝チケット販売）。ドメインは `zagumi.app`（ルート＝ブランドのトップ）と `schedule.` / `shift.` / `ticket.` / `pay.` のサブドメイン。`NEXT_PUBLIC_BRAND_DOMAIN=zagumi.app` を全プロジェクトに設定する。

- **ZAGUMIチケット**: 指定席+自由席の混合販売、キャスト「扱い」管理とギャランティ連動、キャストによるゲスト予約、QRチェックイン、座組物販(グッズの事前物販・当日物販レジ・キャスト別の物販バック。詳細: [docs/zagumi-merch.md](docs/zagumi-merch.md))
- **ZAGUMIスケジュール**（無料・多主催者向け）: 小劇場の稽古・本番の予定の召集と出欠、セルフ公演(主催者未登録でも使える)、空き状況の ○×△ 共有、仮押さえ、キャスト公式サイト、シーン進捗、空き時間、代役募集、Google カレンダー／LINE 連携
- **ZAGUMIシフト**（無料・多主催者向け）: イマーシブ公演(ウォークスルー型・1 人 1 組誘導型)のシフト組み。回×役割の表、回の一括生成、希望の受付、自動割り当て、確定の一斉通知、出演回数の集計。スケジュールと同じ `rh_` 基盤・座組を使い、公演の `management_mode` で分かれる
- **ZAGUMI精算**: 公演ごとの予算・収支、立替経費の申請と承認、座組メンバーへの精算書(ギャラ・源泉・立替・キャスト代払いの差し引き)。スケジュール／シフトと同じ座組・公演の上で動き、ZAGUMIチケットの売上・チケットバック・座組物販と連動する。詳細: [docs/pay.md](docs/pay.md)

- 要件定義: [docs/requirements.md](docs/requirements.md)(v1.1)
- ドメインモデル・DB設計: [docs/domain-model.md](docs/domain-model.md)
- 稽古・シフト管理 要件定義(質問事項つき): [docs/rehearsal-requirements.md](docs/rehearsal-requirements.md)(v0.2: 多主催者向け無料 SaaS 化)
- 共通アカウント基盤(ZAGUMIアカウント)設計案: [docs/account-platform.md](docs/account-platform.md)
- 稽古管理 運用開始手順書: [docs/GO-LIVE-REHEARSAL.md](docs/GO-LIVE-REHEARSAL.md)
- デプロイ手順: [docs/DEPLOY.md](docs/DEPLOY.md)

## 技術スタック

- Next.js (App Router) + TypeScript + Tailwind CSS
- Supabase (PostgreSQL + RLS + Auth) — 物販システム群と同一プロジェクト共有(`tk_` プレフィックス)
- Stripe Checkout(未設定時はモック決済モード)
- Resend(メール送信・任意)/ Vercel Cron(開演前リマインド)

## 主な画面

`src/proxy.ts` が配信中のサービスに属さないパスを遮断する（API は 404、画面はトップへ転送）。`/login` `/auth/callback` `/terms` `/privacy` は両サービス共通。

### ZAGUMIチケット（`NEXT_PUBLIC_APP` 未設定。`tk_`）

| パス | 対象 | 内容 |
|---|---|---|
| `/` `/e/[eventId]` | 購入者 | 公演一覧・ステージ選択・購入(座席選択/扱い選択/決済) |
| `/my/[token]` | 購入者 | チケット表示(QR)・未決済分の支払い |
| `/admin` | 主催 | 公演/座席/キャスト/扱いルール管理・売上集計・CSV |
| `/cast` | キャスト | 自分の扱い売上・ギャラ見込み・ゲスト予約起票 |
| `/reception` | 受付 | QR照合チェックイン・当日現金収受 |

### ZAGUMIスケジュール（`NEXT_PUBLIC_APP=rehearsal`。無料・多主催者向け。`core_` 共通アカウント基盤 + `rh_`）

| パス | 対象 | 内容 |
|---|---|---|
| `/` `/signup` `/login` `/onboarding` | 全員 | 独立したトップページ(サービス紹介)・登録(メール/Google/LINE)・初回設定 |
| `/me` `/me/settings` | 本人 | 全組織横断の予定、出欠、代役応募、空き時間、通知設定、LINE/Google 連携、Web プッシュ、iCal、退会 |
| `/orgs/new` `/join/[token]` | 主催者・招待された人 | 組織作成(招待制)・招待リンクの受諾 |
| `/o/[slug]` 以下 | 組織 | プロダクション、シーン進捗、予定(稽古・本番。参加可否チェック)、出欠・実施記録、代役募集、空き時間マトリクス、メンバー・招待・参加者台帳 |
| `/platform` | 運営 | 主催者コード発行、組織管理 |
| `/manage` | 主催者 | 主催者モードのホーム(座組・公演・直近の出欠)。ヘッダーで出演者/主催者を切り替え |
| `/me/availability` `/a/[token]` | 本人・主催者 | 空き状況の ○×△ テキスト(コピー/LINE で送る)と共有リンク |
| `/me/site` `/[handle]` | 本人・公開 | キャスト公式サイト(出演履歴・近日の出演・写真・リンク) |
| `/o/[slug]/p/[id]/import` `/handover/[token]` | 管理者・主催者 | 日程テキストの取り込み、セルフ公演の主催者への引き渡し |
| `/api/ical/[token]` `/api/google/*` `/api/line/webhook` `/api/push/subscribe` `/api/cron/rehearsal-notify` | 連携 | iCal、Google Calendar API、LINE Messaging API、Web プッシュ、定時通知 |

### ZAGUMI精算（`NEXT_PUBLIC_APP=pay`。`core_` + `rh_` + `py_`）

| パス | 対象 | 内容 |
|---|---|---|
| `/` `/home` | 全員 | サービス紹介 / 自分の申請・精算書と、主催する公演・参加している公演 |
| `/p/[productionId]` | 主催 | 予算・収支、ZAGUMIチケットとの連動、CSV |
| `/p/[productionId]/expenses` | 主催 | 経費申請の承認・却下・精算済み |
| `/p/[productionId]/settlement` | 主催 | 座組精算(メンバー・調整・確定・精算完了)、CSV |
| `/expenses` | 座組のメンバー | 立替経費の申請(領収書は任意) |
| `/settlements` `/settlements/[id]` | 本人・主催 | 確定した精算書の一覧と印刷用の精算書 |

## 開発

```bash
cp .env.example .env.local   # 値を設定
npm install
npm run dev
```

DBスキーマは Supabase のマイグレーション(`ticket_system_initial_schema` ほか)として適用済み。
