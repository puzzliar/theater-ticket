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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">受付</h1>
        <div className="flex gap-2">
          <Link href="/settlements" className="rounded-lg border border-line-strong px-3 py-1.5 text-sm hover:border-accent/50">
            精算書を見る
          </Link>
          <Link href="/expenses" className="rounded-lg border border-line-strong px-3 py-1.5 text-sm hover:border-accent/50">
            立替経費を申請する
          </Link>
        </div>
      </div>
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
