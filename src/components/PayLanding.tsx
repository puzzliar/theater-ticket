import Link from "next/link";
import BrandSiteLink from "@/components/BrandSiteLink";

// ZAGUMI精算のトップページ(未ログイン時)。独立したサービスとして配信し、ほかのサービスとは ZAGUMIアカウントと座組だけを共有する
const FEATURES: [string, string][] = [
  ["予算と収支を 1 枚で", "劇場費・稽古場費・出演料・美術・宣伝などの予算を立て、入出金を記録すると、予実と収支の着地見込みがその場で出ます。損益分岐の動員数も出します。"],
  ["チケット売上と連動", "ZAGUMIチケットで販売している公演なら、確定したチケット売上とキャストのチケットバックが実績に自動で入ります。"],
  ["立替経費は申請と承認で", "座組のメンバーがスマホから領収書を添えて申請し、主催者が承認します。承認した経費は支出の実績に自動で計上されます。"],
  ["1 人 1 枚の精算書", "固定ギャラ、チケットバック、立替経費、キャスト代払いの相殺を差し引きして、メンバーごとの精算書にまとめます。"],
  ["源泉徴収も自動で", "報酬に対する源泉徴収税額(10.21%、100 万円を超える部分は 20.42%)を自動で計算し、納付額の合計も出します。"],
  ["座組はスケジュールと共通", "ZAGUMIスケジュール/シフトで作った座組と公演、メンバーをそのまま使います。メンバーを登録し直す必要はありません。"],
];

export default function PayLanding() {
  return (
    <div className="relative">
      <div className="mx-auto max-w-4xl space-y-16 pb-6 pt-8">
        <section className="mx-auto max-w-3xl space-y-6 text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-fg-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />小劇場・イマーシブ公演の制作と主催者のために
          </p>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-5xl">公演のお金を、<br />座組みんなで締める。</h1>
          <p className="mx-auto max-w-2xl text-base text-muted sm:text-lg">予算と収支、立替経費の精算、出演料とチケットバックの支払いまで。公演が終わってから表計算ソフトで突き合わせていた作業を、ひとつにまとめます。</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/login" className="rounded-lg bg-accent px-6 py-3 font-semibold text-accent-ink shadow-[var(--shadow-pop)] hover:bg-accent-hover">ログイン</Link>
          </div>
          <p className="text-xs text-dim">ZAGUMIアカウント(スケジュール・シフトと共通)でログインします。</p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map(([title, body]) => (
            <div key={title} className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </section>

        <BrandSiteLink />
      </div>
    </div>
  );
}
