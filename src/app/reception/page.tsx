import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fmtDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ReceptionHome() {
  const user = await getAppUser();
  if (!user || (user.role !== "staff" && user.role !== "admin")) redirect("/login");

  const admin = supabaseAdmin();
  const { data: stages } = await admin
    .from("tk_stages")
    .select("id, name, starts_at, tk_events(name)")
    .order("starts_at", { ascending: false })
    .limit(30);
  // 物販のある公演(当日物販レジ・事前物販の受け渡し)
  const { data: merchProducts } = await admin.from("tk_merch_products").select("event_id, tk_events(id, name)").eq("is_active", true);
  const merchEvents = [
    ...new Map(
      (merchProducts ?? []).map((p) => {
        const e = p.tk_events as unknown as { id: string; name: string };
        return [e.id, e] as const;
      }),
    ).values(),
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">受付</h1>
      {merchEvents.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted">物販(当日物販レジ・事前物販の受け渡し)</p>
          <div className="flex flex-wrap gap-2">
            {merchEvents.map((e) => (
              <Link
                key={e.id}
                href={`/reception/merch/${e.id}`}
                className="rounded-lg border border-accent/60 px-3 py-1.5 text-sm text-accent-text hover:bg-accent-soft"
              >
                🛍 {e.name}
              </Link>
            ))}
          </div>
        </div>
      )}
      <p className="text-sm text-muted">チェックインを行うステージを選択してください。</p>
      <div className="grid gap-3">
        {(stages ?? []).map((s) => (
          <Link
            key={s.id}
            href={`/reception/s/${s.id}`}
            className="rounded-xl border border-line bg-surface p-4 hover:border-accent/50"
          >
            <p className="font-medium">{(s.tk_events as unknown as { name: string }).name}</p>
            <p className="text-sm text-muted">
              {s.name} ／ {fmtDateTime(s.starts_at)} 開演
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
