# ZAGUMI ブランド(ロゴ)

生成元: ロゴは `public/brand/` に SVG で置く。手で描いたものではなく、座標から生成しているので、太さや配色を変えるときは生成スクリプトの数値を変えて作り直す(`docs/brand-gen.mjs`。リポジトリ直下で `node docs/brand-gen.mjs` を実行すると `public/brand/` を書き換える)。

## コンセプト

- **座組マーク**: 円状に座る 8 つの点が「座組」(出演者とスタッフの全体)。その 4 点を一筆で結ぶ線が **Z**(ZAGUMI)で、「人と人をつなぐ予定表」を表す。真上の琥珀色の点が「あなた」。時計の文字盤にも見え、スケジュールの含みを持たせている
- **ワードマーク**: 線だけで組んだ幾何学的な大文字。丸い線端で柔らかく、裏方の道具らしい実用感を残す
- **色**: 墨 `#121212`、琥珀 `#F5A524`(アプリのアクセント amber と同系)、紙 `#FFFFFF`。暗い背景では墨を白に置き換える

## サービスごとの琥珀の点

円周の 8 つの点のうち、琥珀色にする位置でサービスを表す。真上がブランド(ZAGUMI 全体・アカウント)、以降は時計回りに割り当てる。8 サービスを超える場合はロゴ自体を見直す。

| 位置(真上を 0、時計回り) | 用途 | ファイル |
|---|---|---|
| 0(真上) | ZAGUMI ブランド、ZAGUMIアカウント、アプリアイコン | `zagumi-logo.svg`、`zagumi-mark.svg`、`zagumi-icon.svg` |
| 1(右上) | ZAGUMIスケジュール | `zagumi-schedule*.svg` |
| 2(右) | ZAGUMIチケット | `zagumi-ticket*.svg` |
| 3(右下) | ZAGUMI物販 | `zagumi-goods*.svg` |
| 4(真下) | ZAGUMI精算 | `zagumi-pay*.svg` |
| 5(左下) | ZAGUMIシフト | `zagumi-shift*.svg` |
| 6〜7 | 予備 | |

割り当ては `docs/brand-gen.mjs` の `SERVICE_DOT` が正。

## ファイル

| ファイル | 用途 |
|---|---|
| `zagumi-logo.svg` / `zagumi-logo-white.svg` | 基本ロゴ(横組み)。明るい背景用 / 暗い背景用 |
| `zagumi-mark.svg` / `-white` / `-mono` | シンボル単体。SNS アイコン、小さい表示、単色印刷 |
| `zagumi-wordmark.svg` | 文字のみ |
| `zagumi-icon.svg` | ブランドのアプリアイコン(琥珀の角丸に墨のマーク)。`public/favicon.ico` の元 |
| `zagumi-schedule-icon.svg` 等 | サービスごとのブラウザタブ用アイコン。琥珀地に墨のマークで、そのサービスの点だけ白。`src/app/layout.tsx` の `metadata.icons` が `NEXT_PUBLIC_APP` に応じて選ぶ |
| `zagumi-schedule.svg` 等 | サービス名つき(スケジュール・チケット・物販・精算・シフト)。`-white` は暗い背景用、`-mark` はそのサービスの点位置のシンボル単体 |
| `preview.png` | 一覧プレビュー |

## 使い方の決まり

- マークの周囲には、マークの高さの 1/4 以上の余白を取る
- 最小サイズ: マーク単体 16px、横組みロゴ 120px 幅
- 色は上記 3 色のみ。グラデーション・影・変形(縦横比の変更、回転)はしない
- サービス名の文字はシステムの日本語フォントで描かれる。印刷物など字形を固定したい場合はアウトライン化した版を別途作る

## 画面の配色トークン(アプリ UI)

国内の業務 SaaS(SmartHR、freee、note など)に倣った**白基調**。`src/app/globals.css` の `@theme` で定義し、Tailwind のユーティリティ(`bg-surface`、`text-muted` など)として使う。素の `neutral-*` は使わない。

| トークン | 値 | 用途 |
|---|---|---|
| `bg` | `#f7f6f3` | ページ背景(紙のような暖色寄りの薄いグレー) |
| `surface` / `surface-2` / `surface-3` | `#ffffff` / `#f3f2ee` / `#e9e7e1` | カード／入力欄・ホバー／二次ボタン |
| `line` / `line-strong` | `#e6e4de` / `#cfccc4` | 罫線／入力欄の枠 |
| `fg` / `fg-2` / `muted` / `dim` | `#23221f` / `#4a4845` / `#6f6c66` / `#9c9890` | 本文／二次／補足／控えめ |
| `accent` / `accent-hover` | `#f5a524` / `#e9981a` | 主ボタンの面(文字は `accent-ink`) |
| `accent-text` | `#a35f00` | 文字・リンクとしての琥珀(白地でのコントラスト確保) |
| `accent-soft` / `accent-ink` | `#fff1d6` / `#1a1200` | 淡い強調の面／主ボタン上の文字 |

- 意味色(成功・警告・エラー・種別)は Tailwind の 600〜700 番台を文字に、50〜500/10 を面に使う
- 角丸: 入力欄・ボタン `rounded-lg`、カード `rounded-xl`〜`rounded-2xl`。影はカードに `shadow-card`、主要 CTA に `shadow-pop`
- フォント: Inter + Noto Sans JP(Google Fonts。未読込時はシステムフォント)
- レイアウト: ログイン後はサイドバー(デスクトップ)／下部タブ(モバイル)の `src/app/(app)/layout.tsx`。公開ページは `src/app/(public)/layout.tsx`
- ロゴは墨版(`zagumi-*.svg`)を使う。暗い面に置く場合のみ `-white`

## ブランドのトップ(zagumi.app)の LP

`NEXT_PUBLIC_APP=brand` のデプロイのトップページ。実装は `src/components/BrandLanding.tsx`(ヘッダーは `src/app/layout.tsx` の `BrandTopBar`)。

構成: ヒーロー(全面写真) → 課題(散らばった道具 → ZAGUMI) → 利用シーン(写真 3 枚) → サービス(β は大きく、準備中・構想中は小さく) → 公演の流れ(稽古・本番・公演後) → 1 つのアカウント(図) / 2 つのモード → よくある質問 → CTA

| ファイル | 内容 | 生成 |
|---|---|---|
| `public/brand/lp/photo-hero.jpg`(+ `-1024`) | ファーストビューの全面写真: 小劇場の舞台で台本を片手に向き合って立つ俳優 3 人と、スマートフォンで予定表を見る舞台監督。左側は文字を置くための暗い客席 | 画像生成(下記) |
| `public/brand/lp/photo-home.jpg`(+ `-800`) | 利用シーン 01: 自宅でスマートフォンから予定を確認するキャスト | 同上 |
| `public/brand/lp/photo-keiko.jpg`(+ `-800`) | 利用シーン 02: 稽古場で PC から進捗を見る演出家 | 同上 |
| `public/brand/lp/photo-uketsuke.jpg`(+ `-800`) | 利用シーン 03: 小劇場の受付でタブレットから物販を管理する制作 | 同上 |
| `public/brand/lp/why-before.webp`(+ `-640`) | 課題「これまで」の挿絵: チャット通知・紙の予定表・表計算・付箋・電卓に囲まれて頭を抱える制作(灰色中心、透過) | 画像生成(フラットなイラスト、透過背景) |
| `public/brand/lp/why-after.webp`(+ `-640`) | 課題「ZAGUMI なら」の挿絵: 1 つのアプリ画面を中心に、スマートフォンを持つキャストとチケット・シフト・精算がつながる(琥珀中心、透過) | 同上 |
| `public/brand/lp/hero.svg` | 円になって座る座組と、予定表・チケット・シフト表・精算書(現在 LP では未使用) | `node docs/lp-gen.mjs` |
| `public/brand/lp/service-*.svg` | サービスごとの画面イメージ(schedule / shift / ticket / goods / pay) | 同上 |
| `public/brand/lp/modes.svg` | 主催者モードと出演者モードの切り替え | 同上 |
| `public/brand/lp/og.png` | SNS 共有画像(1200x630)。ヒーロー写真 `photo-hero.jpg` を右に寄せ、左の暗い部分にロゴとヒーローと同じ見出しを重ねる(コピーを変えたら作り直す)。`layout.tsx` の `openGraph` が brand のときだけ参照 | `node docs/lp-og.mjs`(Playwright が必要。ヒーロー写真を作り直したら再生成。sharp で `png({palette:true})` に減色すると 200KB 前後) |

- イラストは文字を入れない(`<img>` では Web フォントが効かないため)。ラベルの入る図(アカウント図・公演の流れ)は `BrandLanding.tsx` に直接 SVG / HTML で描く
- アカウント図のサービスの位置は上の「サービスごとの琥珀の点」と同じ割り当て。サービスを増やしたら両方を揃える
- 使う色はロゴの 3 色と画面の配色トークンだけ。動き(ヒーローの浮遊・スクロールで現れる)は `prefers-reduced-motion` で止まる
- 写真は画像生成モデル(Seedream 5 Pro、2K)で作った架空の人物・場面。実在の人物・劇場・ロゴは入れない。画面の中は読める文字を入れず、琥珀色のアクセントだけにする。書き出しは sharp で mozjpeg(品質 72〜74)、`srcSet` 用に小さいサイズも置く
- ヒーローはスマートフォンでは写真を上部に、文字を下の暗い部分に置く(人物とスマートフォンが文字に隠れないように)。PC では左側の暗い客席に文字を重ねる
- コピーは「商品の説明から始めず、座組の人の経験・感情・状況から始める」。ヒーローは本音代弁型(「芝居に集中したい。でも、調整は減らない。」)と属性呼びかけ型(「小劇場・イマーシブ公演をつくる座組へ」)、課題は生活シーン描写型(「稽古が終わってから、もうひとつの仕事がはじまる。」)とチェックリスト型、CTA は変化・タイミング型(「次の公演が決まったら、」)。ブランドの言葉「座組のことは、ZAGUMI で。」は CTA とページタイトルに使う。SNS 共有画像はヒーローと同じ見出し(バッジ・見出し・本文)にそろえる
- サービスの状態(β / 準備中 / 構想中)と文言は `BrandLanding.tsx` の `SERVICES` が正。公開状況が変わったらここを書き換える
