import { PAY_SITE_URL, SCHEDULE_SITE_URL, SHIFT_SITE_URL, TICKET_SITE_URL } from "@/lib/app";

// ZAGUMI ブランドのトップページ(ルートドメイン zagumi.app 用)。サービス群の紹介 LP。
// サービス同士は相互リンクしない方針だが、ブランドのトップは唯一の「入口」として各サービスへリンクする。
// イラストは public/brand/lp/(docs/lp-gen.mjs で生成)。ラベルの入る図(アカウント図・公演の流れ)は Web フォントを効かせるためここに直接描く

type Service = {
  key: string;
  name: string;
  logo: string;
  art: string;
  url: string | null;
  status: "β" | "準備中" | "構想中";
  lead: string;
  body: string;
  points: string[];
  // 公演の流れのどこで使うか
  phase: string;
};

const SERVICES: Service[] = [
  {
    key: "schedule", name: "ZAGUMIスケジュール", logo: "/brand/zagumi-schedule-mark.svg", art: "/brand/lp/service-schedule.svg", url: SCHEDULE_SITE_URL, status: "β",
    lead: "稽古から本番までの予定を、座組全員で",
    body: "召集と出欠、シーン進捗、空き状況の ○×△ 共有、仮押さえ、キャスト公式サイト。小劇場の劇団と、複数の座組を掛け持ちするキャストのために。",
    points: ["予定を作る前に、誰が来られるか分かる", "掛け持ちの予定も 1 つの予定表に", "Google カレンダー・LINE と連携"],
    phase: "稽古",
  },
  {
    key: "shift", name: "ZAGUMIシフト", logo: "/brand/zagumi-shift-mark.svg", art: "/brand/lp/service-shift.svg", url: SHIFT_SITE_URL, status: "β",
    lead: "回ごとに役割を埋める、イマーシブ公演のシフト表",
    body: "回の一括生成、入れる回の受付、自動割り当て、確定の一斉通知、出演回数の集計。ウォークスルー型や 1 人 1 組誘導型の公演のために。",
    points: ["公演期間の全回をまとめて作成", "入れる人を重複なく自動で割り当て", "確定した人にだけ通知が届く"],
    phase: "本番",
  },
  {
    key: "ticket", name: "ZAGUMIチケット", logo: "/brand/zagumi-ticket-mark.svg", art: "/brand/lp/service-ticket.svg", url: TICKET_SITE_URL, status: "準備中",
    lead: "小劇場公演のチケット販売",
    body: "指定席と自由席の混合販売、キャスト扱いの管理、ゲスト予約、QR チェックイン。",
    points: ["前方は指定席、後方は自由席で同時に販売", "キャストごとの扱いを売上と一緒に記録", "当日は QR でチェックイン"],
    phase: "本番",
  },
  {
    key: "goods", name: "ZAGUMI物販", logo: "/brand/zagumi-goods-mark.svg", art: "/brand/lp/service-goods.svg", url: null, status: "構想中",
    lead: "事前物販と当日物販",
    body: "公演グッズの事前予約と当日販売、キャストごとの売上集計。",
    points: [],
    phase: "本番",
  },
  {
    key: "pay", name: "ZAGUMI精算", logo: "/brand/zagumi-pay-mark.svg", art: "/brand/lp/service-pay.svg", url: PAY_SITE_URL, status: "準備中",
    lead: "公演のお金と、座組への精算",
    body: "公演の予算と収支、立替経費の申請と承認、ギャラ・チケットバック・源泉徴収をまとめた 1 人 1 枚の精算書。",
    points: ["予算と収支の着地見込み", "立替経費の申請と承認", "1 人 1 枚の精算書"],
    phase: "公演後",
  },
];

const AVAILABLE = SERVICES.filter((s) => s.url && s.status === "β");
const UPCOMING = SERVICES.filter((s) => !(s.url && s.status === "β"));

// 公演のどの時期に、どの道具を使うか
const FLOW = [
  { phase: "稽古", title: "稽古期間", body: "召集・出欠・シーンごとの稽古の進み具合。キャストの空き状況は ○×△ で集まります。", services: ["schedule"] },
  { phase: "本番", title: "本番期間", body: "回ごとのシフト、チケットの販売と当日の受付、公演グッズの販売。", services: ["shift", "ticket", "goods"] },
  { phase: "公演後", title: "公演のあと", body: "出演回数・チケット扱い・物販の実績を、キャストごとの精算にまとめます。", services: ["pay"] },
];

// 利用シーン(写真は public/brand/lp/photo-*.jpg。生成画像。docs/brand.md 参照)
const SCENES = [
  {
    key: "home", photo: "photo-home", who: "キャスト", place: "自宅で、スマートフォンから",
    alt: "自宅のソファでスマートフォンの予定表を確認する俳優",
    title: "掛け持ちの予定も、寝る前にひと目で。",
    body: "稽古の召集、変更の連絡、空き状況の確認。複数の座組の予定が 1 つの予定表にまとまるので、LINE をさかのぼって探す必要はありません。",
    points: ["届いた召集に、その場で出欠を返す", "来られる日を ○×△ で伝える", "変更があればすぐに通知"],
    service: "ZAGUMIスケジュール(出演者モード)", logo: "/brand/zagumi-schedule-mark.svg",
  },
  {
    key: "keiko", photo: "photo-keiko", who: "演出家・主催者", place: "稽古場で、PC から",
    alt: "稽古場の長机でノート PC の進捗画面を見る演出家と、奥で稽古をする俳優たち",
    title: "今日の稽古で、どこまで進んだか。",
    body: "シーンごとの稽古の進み具合と、誰がいつ来られるかを並べて見られます。次の稽古で返すシーンを決めて、そのまま召集をかけられます。",
    points: ["シーンごとの進捗を記録", "出演者の揃う日から稽古日を決める", "仮押さえと確定を分けて共有"],
    service: "ZAGUMIスケジュール(主催者モード)", logo: "/brand/zagumi-schedule-mark.svg",
  },
  {
    key: "uketsuke", photo: "photo-uketsuke", who: "制作", place: "劇場の受付で、タブレットから",
    alt: "小劇場のロビーの受付でタブレットを持ち、公演グッズの販売を管理する制作スタッフ",
    title: "開場前の受付で、チケットとグッズを。",
    body: "当日の受付と物販を、タブレット 1 台で。売れた数とキャストごとの扱いがその場で記録され、公演後の精算にそのまま使えます。",
    points: ["予約の確認と QR チェックイン", "グッズの販売数をその場で記録", "キャストごとの扱いを精算へ"],
    service: "ZAGUMIチケット・物販(準備中)", logo: "/brand/zagumi-ticket-mark.svg",
  },
];

const BEFORE = ["稽古日程の調整", "出演スケジュールの管理", "稽古の進捗管理と共有", "チケット取り置きの管理", "キャスト扱い別のギャラ精算"];

const FAQ: [string, string][] = [
  ["料金はかかりますか?", "基本機能は無料です。サービスは必要なものだけを選んで使えます。"],
  ["すぐに使い始められますか?", "現在はクローズド β として招待制で運用しています。座組(劇団・団体)を作成するには運営が発行する主催者コードが必要です。キャストとして参加する場合は、主催者から受け取った招待リンクを開いてください。"],
  ["アカウントはサービスごとに作る必要がありますか?", "いいえ。ZAGUMIアカウントは全サービス共通です。Google アカウントかメールアドレスで登録すると、どのサービスにも同じアカウントでログインできます。所属する座組もサービスをまたいで共通です。"],
  ["主催者が使っていなくても、キャストだけで使えますか?", "ZAGUMIスケジュールはキャストだけでも始められます。届いた日程を貼り付けて自分の予定にし、共演者と一緒に管理できます。主催者が登録したら、公演ごと引き渡せます。"],
  ["スケジュールとシフト、どちらを使えばいいですか?", "全員が毎回出演する公演の稽古〜本番の日程調整は ZAGUMIスケジュール、回ごとに案内人・受付などの役割を埋めるイマーシブ公演は ZAGUMIシフトが向いています。"],
];

function StatusBadge({ status }: { status: Service["status"] }) {
  const cls =
    status === "β"
      ? "bg-accent-soft text-accent-text ring-accent/30"
      : status === "準備中"
        ? "bg-surface-2 text-fg-2 ring-line-strong"
        : "bg-surface-2 text-dim ring-line";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${cls}`}>{status}</span>;
}

function SectionHead({ eyebrow, title, lead }: { eyebrow: string; title: React.ReactNode; lead?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-semibold tracking-[0.18em] text-accent-text">{eyebrow}</p>
      <h2 className="mt-3 text-2xl font-bold leading-snug tracking-tight sm:text-4xl">{title}</h2>
      {lead && <p className="mt-4 text-base leading-relaxed text-muted">{lead}</p>}
    </div>
  );
}

const btnPrimary = "inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3.5 font-semibold text-accent-ink shadow-[var(--shadow-pop)] hover:bg-accent-hover";

export default function BrandLanding() {
  const startUrl = SCHEDULE_SITE_URL ? `${SCHEDULE_SITE_URL.replace(/\/$/, "")}/signup` : null;
  return (
    <div className="lp overflow-x-clip">
      {/* ===== ヒーロー(全面写真) ===== */}
      <section className="relative isolate flex min-h-[min(calc(100svh-3.6rem),56rem)] items-end overflow-hidden bg-[#14110d] text-white lg:items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/lp/photo-hero.jpg"
          srcSet="/brand/lp/photo-hero-1024.jpg 1024w, /brand/lp/photo-hero.jpg 2048w"
          sizes="100vw"
          alt="小劇場の舞台で台本を手に向き合って稽古をする俳優たちと、手前でスマートフォンの予定表を確認する舞台監督"
          width={2048}
          height={1152}
          fetchPriority="high"
          className="absolute inset-x-0 top-0 -z-20 h-[min(62svh,34rem)] w-full object-cover object-[60%_center] lg:inset-0 lg:h-full lg:object-[0%_center]"
        />
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,#14110d_0%,#14110d_min(42svh,22rem),rgb(20_17_13/0.25)_min(70svh,40rem),transparent)] lg:bg-[linear-gradient(to_right,rgb(14_12_9/0.9)_0%,rgb(14_12_9/0.62)_32%,rgb(14_12_9/0.05)_58%)]" />
        <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-[min(50svh,27rem)] sm:pb-20 lg:py-24">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs text-white/90 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              小劇場・イマーシブ公演をつくる座組へ
            </p>
            <h1 className="mt-6 text-4xl font-bold leading-[1.2] tracking-tight drop-shadow-[0_2px_16px_rgb(0_0_0/0.35)] sm:text-6xl">
              <span className="relative inline-block">
                <span className="relative z-10">芝居</span>
                <span aria-hidden className="absolute inset-x-0 bottom-1 z-0 h-3 rounded-full bg-accent/70 sm:bottom-2 sm:h-4" />
              </span>
              に集中したい。
              <br />
              でも、調整は減らない。
            </h1>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-white/85 [word-break:auto-phrase] sm:text-lg lg:max-w-md">
              稽古の召集、出欠の確認、本番のシフト、チケットの取り置き、公演後の精算。ZAGUMI は座組の裏方仕事を 1 つのアカウントにまとめて、主催者にもキャストにも、芝居に向かう時間を返します。
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              {startUrl && <a href={startUrl} className={btnPrimary}>無料ではじめる<span aria-hidden>→</span></a>}
              <a href="#scenes" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3.5 font-semibold text-white backdrop-blur hover:bg-white/20">使われ方を見る</a>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/85">
              {["基本機能は無料", "1 つのアカウントで全サービス", "必要なサービスだけ使える"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ===== 課題 ===== */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:py-24">
          <SectionHead
            eyebrow="WHY ZAGUMI"
            title={<>稽古が終わってから、<br />もうひとつの仕事がはじまる。</>}
            lead="次の稽古の召集、来られない人への連絡、シフトの穴埋め、取り置きの集計。情報があちこちに散らばるほど、確認と転記が増えていきます。"
          />
          <div className="lp-reveal mt-14 grid items-stretch gap-8 md:grid-cols-[1fr_auto_1fr]">
            <div className="rounded-2xl border border-dashed border-line-strong bg-bg p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/lp/why-before.webp"
                srcSet="/brand/lp/why-before-640.webp 640w, /brand/lp/why-before.webp 1200w"
                sizes="(min-width: 1152px) 480px, (min-width: 768px) 42vw, 100vw"
                alt="チャットの通知、紙の予定表、表計算、付箋、電卓に囲まれて頭を抱える制作担当のイラスト"
                width={1200}
                height={900}
                loading="lazy"
                className="-mx-2 -mt-2 mb-4 aspect-[4/3] w-[calc(100%+1rem)] max-w-none grayscale-[35%]"
              />
              <p className="text-sm font-semibold text-muted">これまで</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {BEFORE.map((t, i) => (
                  <li key={t} className={`rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg-2 shadow-[var(--shadow-card)] ${["-rotate-2", "rotate-1", "-rotate-1", "rotate-2", "rotate-0"][i]}`}>{t}</li>
                ))}
              </ul>
              <p className="mt-5 text-sm leading-relaxed text-muted">最新の日程はどれ? 誰が何回出る? 取り置きは何枚? 確認は主催者に集中し、精算は公演後に手作業で。</p>
            </div>
            <div aria-hidden className="flex items-center justify-center text-accent">
              <svg viewBox="0 0 48 48" className="h-12 w-12 rotate-90 md:rotate-0"><circle cx="24" cy="24" r="23" fill="currentColor" opacity="0.15" /><path d="M16 24h16m-6-6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </div>
            <div className="rounded-2xl border border-accent/40 bg-accent-soft/60 p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/lp/why-after.webp"
                srcSet="/brand/lp/why-after-640.webp 640w, /brand/lp/why-after.webp 1200w"
                sizes="(min-width: 1152px) 480px, (min-width: 768px) 42vw, 100vw"
                alt="1 つのアプリ画面を中心に、スマートフォンを持つキャストたちとチケット・シフト・精算がつながり、落ち着いて PC に向かう制作担当のイラスト"
                width={1200}
                height={900}
                loading="lazy"
                className="-mx-2 -mt-2 mb-4 aspect-[4/3] w-[calc(100%+1rem)] max-w-none"
              />
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/zagumi-mark.svg" alt="" width={40} height={40} className="h-10 w-10" />
                <p className="font-semibold">ZAGUMI なら</p>
              </div>
              <ul className="mt-4 space-y-3 text-sm text-fg-2">
                {[
                  ["予定・シフト・チケットが", "同じアカウントでつながる"],
                  ["主催者もキャストも", "自分の立場に合った画面で見る"],
                  ["出演回数や扱いの実績が", "そのまま精算の元データになる"],
                ].map(([a, b]) => (
                  <li key={a} className="flex gap-2">
                    <Check />
                    <span>{a}<span className="font-semibold text-fg">{b}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ===== 利用シーン ===== */}
      <section id="scenes" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
          <SectionHead
            eyebrow="SCENES"
            title={<>家でも、稽古場でも、<br />劇場の受付でも。</>}
            lead="キャストはスマートフォンで、演出家や主催者は PC で、制作は本番の受付でタブレットで。それぞれの場所で、同じ座組の情報を見ています。"
          />
          <div className="mt-16 space-y-20 sm:space-y-28">
            {SCENES.map((sc, i) => (
              <figure key={sc.key} className="lp-reveal grid items-center gap-8 md:grid-cols-[1.15fr_1fr] md:gap-14">
                <div className={`relative ${i % 2 ? "md:order-2" : ""}`}>
                  <div aria-hidden className={`absolute -inset-3 -z-10 rounded-[2rem] bg-accent/15 ${i % 2 ? "rotate-[1.5deg]" : "-rotate-[1.5deg]"}`} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/brand/lp/${sc.photo}.jpg`}
                    srcSet={`/brand/lp/${sc.photo}-800.jpg 800w, /brand/lp/${sc.photo}.jpg 1400w`}
                    sizes="(min-width: 768px) 560px, 100vw"
                    alt={sc.alt}
                    width={1400}
                    height={1050}
                    loading="lazy"
                    className="aspect-[4/3] w-full rounded-3xl object-cover shadow-[var(--shadow-pop)]"
                  />
                  <span className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full bg-[#14110d]/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                    {sc.place}
                  </span>
                </div>
                <figcaption className={i % 2 ? "md:order-1" : ""}>
                  <p className="font-mono text-xs font-semibold tracking-[0.18em] text-accent-text">SCENE {String(i + 1).padStart(2, "0")} — {sc.who}</p>
                  <h3 className="mt-3 text-2xl font-bold leading-snug tracking-tight sm:text-3xl">{sc.title}</h3>
                  <p className="mt-4 leading-relaxed text-muted">{sc.body}</p>
                  <ul className="mt-5 space-y-2 text-sm text-fg-2">
                    {sc.points.map((p) => (
                      <li key={p} className="flex gap-2"><Check />{p}</li>
                    ))}
                  </ul>
                  <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 text-xs font-medium text-fg-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={sc.logo} alt="" width={20} height={20} className="h-5 w-5" />
                    {sc.service}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ===== サービス ===== */}
      <section id="services" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
          <SectionHead
            eyebrow="SERVICES"
            title="必要な道具を、必要なだけ。"
            lead="公演のかたちに合わせて、使うサービスを選べます。どのサービスも同じ ZAGUMIアカウントでログインできます。"
          />

          <div className="mt-14 space-y-6">
            {AVAILABLE.map((s, i) => (
              <article key={s.key} className="lp-reveal grid overflow-hidden rounded-3xl border border-line bg-surface shadow-[var(--shadow-card)] md:grid-cols-2">
                <div className={`flex flex-col justify-center p-7 sm:p-10 ${i % 2 ? "md:order-2" : ""}`}>
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.logo} alt="" width={44} height={44} className="h-11 w-11" />
                    <h3 className="text-lg font-bold">{s.name}</h3>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="mt-5 text-xl font-bold leading-snug sm:text-2xl">{s.lead}</p>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{s.body}</p>
                  <ul className="mt-5 space-y-2 text-sm text-fg-2">
                    {s.points.map((p) => (
                      <li key={p} className="flex gap-2"><Check />{p}</li>
                    ))}
                  </ul>
                  {s.url && (
                    <a href={s.url} className="mt-7 inline-flex w-fit items-center gap-1.5 rounded-lg bg-fg px-4 py-2.5 text-sm font-semibold text-surface hover:bg-fg-2">
                      {s.name}を開く<span aria-hidden>→</span>
                    </a>
                  )}
                </div>
                <div className={`relative flex items-end bg-surface-2 px-6 pt-8 sm:px-10 sm:pt-12 ${i % 2 ? "md:order-1" : ""}`}>
                  <div aria-hidden className="lp-dots absolute inset-0 opacity-70" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.art} alt="" width={400} height={240} loading="lazy" className="relative mx-auto h-auto w-full max-w-lg" />
                </div>
              </article>
            ))}
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {UPCOMING.map((s) => {
              const inner = (
                <>
                  <div className="relative bg-surface-2 px-5 pt-5">
                    <div aria-hidden className="lp-dots absolute inset-0 opacity-70" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.art} alt="" width={400} height={240} loading="lazy" className={`relative h-auto w-full ${s.status === "構想中" ? "opacity-60 grayscale-[35%]" : ""}`} />
                  </div>
                  <div className="p-6">
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.logo} alt="" width={36} height={36} className="h-9 w-9" />
                      <h3 className="font-bold">{s.name}</h3>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="mt-4 font-semibold">{s.lead}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
                    {s.url && <p className="mt-4 text-sm font-semibold text-accent-text">開く →</p>}
                  </div>
                </>
              );
              const cls = "lp-reveal block overflow-hidden rounded-3xl border border-line bg-surface shadow-[var(--shadow-card)]";
              return s.url ? (
                <a key={s.key} href={s.url} className={`${cls} hover:border-accent/50`}>{inner}</a>
              ) : (
                <div key={s.key} className={cls}>{inner}</div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===== 公演の流れ ===== */}
      <section id="flow" className="scroll-mt-20 border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
          <SectionHead eyebrow="HOW IT WORKS" title="稽古から精算まで、公演の流れに沿って。" lead="公演の時期ごとに、使う道具が変わります。記録はアカウントにつながったまま、次の段階へ引き継がれます。" />
          <ol className="lp-reveal relative mt-16 grid gap-10 md:grid-cols-3 md:gap-6">
            <div aria-hidden className="absolute left-[1.15rem] top-4 h-[calc(100%-2rem)] w-0.5 bg-gradient-to-b from-accent via-accent/50 to-line md:left-0 md:top-[1.15rem] md:h-0.5 md:w-full md:bg-gradient-to-r" />
            {FLOW.map((f, i) => (
              <li key={f.phase} className="relative pl-14 md:pl-0 md:pt-14">
                <span className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-full bg-accent font-mono text-sm font-bold text-accent-ink ring-8 ring-surface">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="text-lg font-bold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {f.services.map((k) => {
                    const s = SERVICES.find((x) => x.key === k)!;
                    return (
                      <li key={k} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg py-1 pl-1 pr-3 text-xs font-medium text-fg-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={s.logo} alt="" width={20} height={20} className="h-5 w-5" />
                        {s.name.replace("ZAGUMI", "")}
                        {s.status !== "β" && <span className="text-dim">({s.status})</span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ===== 1 つのアカウント / モード ===== */}
      <section id="account" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl space-y-24 px-4 py-20 sm:py-28">
          <div className="lp-reveal grid items-center gap-12 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-accent-text">ONE ACCOUNT</p>
              <h2 className="mt-3 text-2xl font-bold leading-snug tracking-tight sm:text-4xl">1 つのアカウントで、<br />すべてのサービスへ。</h2>
              <p className="mt-5 leading-relaxed text-muted">ZAGUMIアカウントは全サービス共通です。Google アカウントかメールアドレスで登録すると、どのサービスにも同じアカウントでログインできます。所属する座組(劇団・団体)もサービスをまたいで共通です。</p>
              <p className="mt-4 text-sm leading-relaxed text-muted">ロゴの円に並ぶ 8 つの点は、円になって座る座組のメンバー。琥珀色の点の位置で、それぞれのサービスを表しています。</p>
            </div>
            <AccountDiagram />
          </div>

          <div className="lp-reveal grid items-center gap-12 lg:grid-cols-2">
            <div className="lg:order-2">
              <p className="text-xs font-semibold tracking-[0.18em] text-accent-text">TWO MODES</p>
              <h2 className="mt-3 text-2xl font-bold leading-snug tracking-tight sm:text-4xl">主催者にも、<br />キャストにも。</h2>
              <p className="mt-5 leading-relaxed text-muted">同じ人が、ある公演では主催者、別の公演ではキャストになる。ZAGUMI は主催者モードと出演者モードを切り替えて、立場に合った画面を出します。</p>
              <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
                  <dt className="font-semibold">主催者モード</dt>
                  <dd className="mt-1.5 text-sm leading-relaxed text-muted">公演全体の予定・稽古の進み具合・シフトの埋まり具合を一覧で。</dd>
                </div>
                <div className="rounded-2xl border border-accent/40 bg-accent-soft/50 p-5">
                  <dt className="font-semibold">出演者モード</dt>
                  <dd className="mt-1.5 text-sm leading-relaxed text-muted">掛け持ちしている座組も含めて、自分の予定だけを一つに。</dd>
                </div>
              </dl>
            </div>
            <div className="lg:order-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/lp/modes.svg" alt="主催者モードの画面と出演者モードの画面を切り替えるイラスト" width={560} height={380} loading="lazy" className="mx-auto h-auto w-full max-w-lg" />
            </div>
          </div>
        </div>
      </section>

      {/* ===== よくある質問 ===== */}
      <section id="faq" className="scroll-mt-20 border-t border-line bg-surface">
        <div className="mx-auto max-w-3xl px-4 py-20 sm:py-28">
          <SectionHead eyebrow="FAQ" title="よくある質問" />
          <div className="mt-12 divide-y divide-line rounded-2xl border border-line bg-bg">
            {FAQ.map(([q, a]) => (
              <details key={q} className="lp-faq group px-5 py-1 sm:px-6">
                <summary className="flex cursor-pointer items-center justify-between gap-4 py-4 text-left font-semibold">
                  {q}
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-lg leading-none text-accent-text ring-1 ring-line transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="pb-5 text-sm leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ===== CTA ===== */}
      <section className="px-4 pb-6 pt-4">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-[#121212] px-6 py-16 text-center text-white sm:px-12 sm:py-20">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(40rem_20rem_at_50%_-4rem,rgb(245_165_36_/_0.35),transparent_70%)]" />
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/zagumi-logo-white.svg" alt="ZAGUMI" width={180} height={48} className="mx-auto h-10 w-auto" />
            <h2 className="mt-8 text-2xl font-bold leading-snug tracking-tight sm:text-4xl">次の公演が決まったら、<br />座組のことは ZAGUMI で。</h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">現在はクローズド β として招待制で運用しています。主催者から招待リンクを受け取った方は、そのリンクから参加できます。</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              {startUrl && <a href={startUrl} className={btnPrimary}>無料ではじめる<span aria-hidden>→</span></a>}
              <a href="#services" className="inline-flex items-center justify-center rounded-xl border border-white/25 px-6 py-3.5 font-semibold text-white hover:bg-white/10">サービスを見る</a>
            </div>
          </div>
        </div>
        <p className="mt-8 text-center text-xs text-dim">運営: PUZZLIAR</p>
      </section>
    </div>
  );
}

function Check() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-accent-text">
      <circle cx="10" cy="10" r="9" fill="currentColor" opacity="0.14" />
      <path d="m6 10.2 2.6 2.6L14 7.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ZAGUMIアカウントを中心に、ロゴと同じ円周 8 点の位置にサービスを置いた図(docs/brand.md の SERVICE_DOT と同じ割り当て)
function AccountDiagram() {
  const cx = 260, cy = 220, r = 150;
  const slots: { i: number; key?: string; label?: string }[] = [
    { i: 0, label: "ZAGUMI" },
    { i: 1, key: "schedule", label: "スケジュール" },
    { i: 2, key: "ticket", label: "チケット" },
    { i: 3, key: "goods", label: "物販" },
    { i: 4, key: "pay", label: "精算" },
    { i: 5, key: "shift", label: "シフト" },
    { i: 6 },
    { i: 7 },
  ];
  const pos = (i: number, rad = r) => {
    const a = ((-90 + i * 45) * Math.PI) / 180;
    return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)] as const;
  };
  const active = new Set(AVAILABLE.map((s) => s.key));
  return (
    <figure className="rounded-3xl border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-6">
      <svg viewBox="0 0 520 440" role="img" aria-label="ZAGUMIアカウントを中心に、スケジュール・チケット・物販・精算・シフトの各サービスが円周に並ぶ図" className="h-auto w-full">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--color-line-strong)" strokeWidth="2" strokeDasharray="3 8" strokeLinecap="round" />
        {slots.filter((s) => s.key).map((s) => {
          const [x, y] = pos(s.i, r - 26);
          return <line key={s.i} x1={cx} y1={cy} x2={x} y2={y} stroke={active.has(s.key!) ? "var(--color-accent)" : "var(--color-line-strong)"} strokeWidth={active.has(s.key!) ? 3 : 2} strokeDasharray={active.has(s.key!) ? undefined : "4 6"} strokeLinecap="round" />;
        })}
        <circle cx={cx} cy={cy} r="62" fill="var(--color-accent-soft)" />
        <circle cx={cx} cy={cy} r="46" fill="var(--color-surface)" stroke="var(--color-accent)" strokeWidth="2.5" />
        <image href="/brand/zagumi-mark.svg" x={cx - 26} y={cy - 26} width="52" height="52" />
        <text x={cx} y={cy + 86} textAnchor="middle" fontSize="17" fontWeight="700" fill="var(--color-fg)">ZAGUMIアカウント</text>
        {slots.map((s) => {
          const [x, y] = pos(s.i);
          const on = s.key ? active.has(s.key) : s.i === 0;
          const spare = !s.label;
          const [lx, ly] = pos(s.i, r + 42);
          const anchor = Math.abs(lx - cx) < 10 ? "middle" : lx > cx ? "start" : "end";
          return (
            <g key={s.i}>
              <circle cx={x} cy={y} r={spare ? 7 : 13} fill={spare ? "var(--color-surface-3)" : on ? "var(--color-accent)" : "var(--color-surface)"} stroke={spare ? "none" : on ? "var(--color-accent)" : "var(--color-fg)"} strokeWidth="3" />
              {s.label && (
                <text x={anchor === "middle" ? lx : lx + (anchor === "start" ? -14 : 14)} y={ly + 5} textAnchor={anchor} fontSize="19" fontWeight="600" fill={on ? "var(--color-fg)" : "var(--color-muted)"}>
                  {s.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-accent" />β で利用できる</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-fg" />準備中・構想中</span>
      </figcaption>
    </figure>
  );
}
