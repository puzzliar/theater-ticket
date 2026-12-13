# 🎫 PUZZLIAR チケット販売管理システム

小劇場の演劇公演向けチケット販売管理システム。指定席+自由席の混合販売、キャスト「扱い」管理とギャランティ連動、キャストによるゲスト予約、QRチェックインを提供する。

- 要件定義: [docs/requirements.md](docs/requirements.md)(v1.1)
- ドメインモデル・DB設計: [docs/domain-model.md](docs/domain-model.md)
- デプロイ手順: [docs/DEPLOY.md](docs/DEPLOY.md)
- 予算・収支管理 / 経費精算: [docs/budget.md](docs/budget.md)
- 座組精算: [docs/zagumi-settlement.md](docs/zagumi-settlement.md)
- 座組物販: [docs/zagumi-merch.md](docs/zagumi-merch.md)

## 技術スタック

- Next.js (App Router) + TypeScript + Tailwind CSS
- Supabase (PostgreSQL + RLS + Auth) — 物販システム群と同一プロジェクト共有(`tk_` プレフィックス)
- Stripe Checkout(未設定時はモック決済モード)
- Resend(メール送信・任意)/ Vercel Cron(開演前リマインド)

## 主な画面

| パス | 対象 | 内容 |
|---|---|---|
| `/` `/e/[eventId]` | 購入者 | 公演一覧・ステージ選択・購入(座席選択/扱い選択/決済) |
| `/my/[token]` | 購入者 | チケット表示(QR)・未決済分の支払い |
| `/admin` | 主催 | 公演/座席/キャスト/扱いルール管理・売上集計・CSV |
| `/cast` | キャスト | 自分の扱い売上・ギャラ見込み・ゲスト予約起票 |
| `/reception` | 受付 | QR照合チェックイン・当日現金収受 |
| `/admin/e/[eventId]/budget` | 主催 | 予算・実績・収支予測(チケット売上/ギャラ自動連動)・CSV |
| `/admin/expenses` | 主催 | 経費申請の承認/却下・精算 |
| `/expenses` | キャスト・スタッフ | 立替経費の申請(領収書添付は任意) |
| `/admin/e/[eventId]/zagumi` | 主催 | 座組精算: メンバー別にギャラ・源泉・立替・キャスト代払いを差し引きし精算書を確定→精算完了・CSV |
| `/settlements` | キャスト・スタッフ | 自分の精算書の閲覧・印刷 |
| `/e/[eventId]/merch` `/merch/[token]` | 購入者 | グッズ事前購入(オンライン決済・当日受け取り)・引換用QR |
| `/admin/e/[eventId]/merch` | 主催 | 座組物販: 商品・在庫・物販バック設定、売上・キャスト別物販バック(座組精算・予算に自動連動)・注文管理・CSV |
| `/reception/merch/[eventId]` | 受付 | 当日物販レジ(現金)・事前物販の受け渡し・レジ締め |

## 開発

```bash
cp .env.example .env.local   # 値を設定
npm install
npm run dev
```

DBスキーマは Supabase のマイグレーション(`ticket_system_initial_schema` ほか)として適用済み。
