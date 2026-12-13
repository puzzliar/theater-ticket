import Link from "next/link";
import type { PayProduction } from "@/lib/pay/access";

const STATUS_LABEL: Record<PayProduction["status"], string> = {
  planning: "企画中",
  rehearsing: "稽古中",
  running: "公演中",
  closed: "終演",
};

type Tab = "budget" | "expenses" | "settlement";

// 公演ごとの主催画面の見出しとタブ(予算・収支 / 経費の承認 / 座組精算)
export default function ProductionHeader({
  production,
  active,
  pendingClaims,
  actions,
}: {
  production: PayProduction;
  active: Tab;
  pendingClaims?: number;
  actions?: React.ReactNode;
}) {
  const base = `/p/${production.id}`;
  const tabs: { key: Tab; href: string; label: React.ReactNode }[] = [
    { key: "budget", href: base, label: "予算・収支" },
    {
      key: "expenses",
      href: `${base}/expenses`,
      label: (
        <>
          経費の承認
          {pendingClaims ? <span className="ml-1.5 rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-ink">{pendingClaims}</span> : null}
        </>
      ),
    },
    { key: "settlement", href: `${base}/settlement`, label: "座組精算" },
  ];
  return (
    <div className="space-y-4 print:hidden">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">
            <Link href="/home" className="hover:text-fg">ホーム</Link>
            <span className="mx-1.5 text-dim">/</span>
            {production.org.name}
          </p>
          <h1 className="text-2xl font-bold">{production.name}</h1>
          <p className="mt-0.5 text-xs text-dim">
            {STATUS_LABEL[production.status]}
            {production.opens_on && ` ／ 初日 ${production.opens_on}`}
            {production.closes_on && ` ／ 千穐楽 ${production.closes_on}`}
          </p>
        </div>
        {actions && <div className="flex flex-wrap gap-2 text-sm">{actions}</div>}
      </div>
      <nav className="flex gap-1 border-b border-line text-sm">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={`-mb-px border-b-2 px-3 py-2 ${active === t.key ? "border-accent font-semibold text-fg" : "border-transparent text-muted hover:text-fg"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export const PRODUCTION_STATUS_LABEL = STATUS_LABEL;
