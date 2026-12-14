import { dismissConnectNudge } from "./actions";

// 連携のおすすめ(オンボーディングの型「03 はじめにやること」+「10 許可の前置き」)。
// Google カレンダー・LINE のうち、未連携で「連携しない」を選んでいないものがある限り /me の上部に出し続ける。
// 連携済みの項目は線で消して残し、進み具合(n / 全体)を出す。「連携しない」を選んだ項目は数えない。
export type NudgeState = "connected" | "pending" | "dismissed";

interface Item {
  key: "google" | "line";
  title: string;
  reason: string;
  href: string;
  cta: string;
  ctaClass: string;
  state: NudgeState;
}

export default function ConnectNudge({ items }: { items: Item[] }) {
  const shown = items.filter((i) => i.state !== "dismissed");
  if (!shown.some((i) => i.state === "pending")) return null;
  const done = shown.filter((i) => i.state === "connected").length;
  const btn = "rounded-lg px-3 py-1.5 text-xs font-semibold";

  return (
    <section aria-labelledby="connect-nudge-title" className="space-y-3 rounded-2xl border border-accent/40 bg-accent/5 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="connect-nudge-title" className="font-semibold">連携すると、予定の確認がもっと楽になります</h2>
        <p className="text-xs text-muted tabular-nums">{done} / {shown.length} 完了</p>
      </div>
      <ul className="space-y-2">
        {shown.map((i) =>
          i.state === "connected" ? (
            <li key={i.key} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-muted">
              <span aria-hidden className="text-emerald-600">✓</span>
              <span className="line-through">{i.title}</span>
              <span className="text-xs text-emerald-600">連携済み</span>
            </li>
          ) : (
            <li key={i.key} className="space-y-2 rounded-xl border border-line bg-surface p-3">
              <div>
                <p className="text-sm font-semibold">{i.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-fg-2">{i.reason}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a href={i.href} className={`${btn} ${i.ctaClass}`}>{i.cta}</a>
                <form action={dismissConnectNudge.bind(null, i.key)}>
                  <button className="text-xs text-muted hover:text-fg hover:underline">連携しない</button>
                </form>
              </div>
            </li>
          ),
        )}
      </ul>
      <p className="text-xs text-dim">「連携しない」を選んでも、あとから「設定」でいつでも連携できます。</p>
    </section>
  );
}
