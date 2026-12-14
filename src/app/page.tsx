import Link from "next/link";
import { redirect } from "next/navigation";
import { IS_BRAND, IS_PAY, IS_REHEARSAL, IS_SHIFT } from "@/lib/app";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fmtDateTime } from "@/lib/format";
import { getSessionUser } from "@/lib/core/session";
import RehearsalLanding from "@/components/RehearsalLanding";
import ShiftLanding from "@/components/ShiftLanding";
import BrandLanding from "@/components/BrandLanding";
import PayLanding from "@/components/PayLanding";
import BrandSiteLink from "@/components/BrandSiteLink";

export const dynamic = "force-dynamic";

// トップページはサービスごとに異なる。スケジュール／シフト／精算のデプロイでは独立したサービス紹介(精算はログイン済みならホームへ)、チケットデプロイでは公演一覧
export default async function HomePage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  if (IS_BRAND) return <BrandLanding />;
  if (IS_PAY) {
    if (await getSessionUser()) redirect("/home");
    return <PayLanding />;
  }
  if (IS_REHEARSAL) {
    const sp = await searchParams;
    const me = await getSessionUser();
    return IS_SHIFT ? <ShiftLanding me={me} deleted={Boolean(sp.deleted)} /> : <RehearsalLanding me={me} deleted={Boolean(sp.deleted)} />;
  }
  return <TicketHome />;
}

async function TicketHome() {
  const admin = supabaseAdmin();
  const { data: events } = await admin
    .from("tk_events")
    .select("id, name, description, venue_name, tk_stages(id, starts_at)")
    .eq("is_published", true)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">公演一覧</h1>
      {(events ?? []).length === 0 && (
        <p className="text-muted">現在販売中の公演はありません。</p>
      )}
      <div className="grid gap-4">
        {(events ?? []).map((e) => {
          const stages = (e.tk_stages ?? []).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
          return (
            <Link
              key={e.id}
              href={`/e/${e.id}`}
              className="rounded-xl border border-line bg-surface p-5 transition hover:border-accent/50"
            >
              <h2 className="text-lg font-semibold">{e.name}</h2>
              <p className="mt-1 text-sm text-muted">{e.venue_name}</p>
              {stages.length > 0 && (
                <p className="mt-2 text-sm text-fg-2">
                  {fmtDateTime(stages[0].starts_at)}
                  {stages.length > 1 &&
                    ` 〜 ${fmtDateTime(stages[stages.length - 1].starts_at)}（全${stages.length}ステージ）`}
                </p>
              )}
            </Link>
          );
        })}
      </div>
      <BrandSiteLink className="pt-6" />
    </div>
  );
}
