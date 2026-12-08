# 🎫 PUZZLIAR チケット販売管理システム

小劇場の演劇公演向けチケット販売管理システム。指定席+自由席の混合販売、キャスト「扱い」管理とギャランティ連動、キャストによるゲスト予約、QRチェックインを提供する。

- 要件定義: [docs/requirements.md](docs/requirements.md)(v1.1)
- ドメインモデル・DB設計: [docs/domain-model.md](docs/domain-model.md)
- デプロイ手順: [docs/DEPLOY.md](docs/DEPLOY.md)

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

## 開発

```bash
cp .env.example .env.local   # 値を設定
npm install
npm run dev
```

DBスキーマは Supabase のマイグレーション(`ticket_system_initial_schema` ほか)として適用済み。

## Note(note.puzzliar.jp)への書き込み

`scripts/note.mjs` で社内 Note のページを Markdown で作成・追記・置換・閲覧できる。
トークンは `NOTE_API_TOKEN`(Note の 設定 → API トークン で発行)。Claude Code クラウド環境ではプロキシが注入するため不要。

```bash
npm run note -- tree                                   # ページ一覧(ID・親ID・種別・セクション・タイトル)
npm run note -- search 要件定義                         # 検索
npm run note -- read <ページID>                         # Markdown で読む
npm run note -- create docs/requirements.md --parent <親ページID>   # 作成(先頭の # 見出しがタイトル)
npm run note -- append <ページID> notes.md              # 末尾に追記(- で標準入力)
npm run note -- replace <ページID> docs/requirements.md # 本文を置き換え
```
