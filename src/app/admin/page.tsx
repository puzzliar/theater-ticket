import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createEvent, createAccount } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const user = await getAppUser();
  if (!user || user.role !== "admin") redirect("/login");

  const admin = supabaseAdmin();
  const [{ data: events }, { data: casts }, { count: pendingClaims }] = await Promise.all([
    admin.from("tk_events").select("id, name, venue_name, is_published, created_at").order("created_at", { ascending: false }),
    admin.from("tk_casts").select("id, name, event_id, user_id"),
    admin.from("tk_expense_claims").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">主催ダッシュボード</h1>

      <section className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/admin/expenses"
          className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 hover:border-neutral-600"
        >
          <p className="font-medium">経費精算の承認</p>
          <p className="text-sm text-neutral-400">
            {pendingClaims ? <span className="text-yellow-400">承認待ち {pendingClaims}件</span> : "承認待ちはありません"}
          </p>
        </Link>
        <Link
          href="/expenses"
          className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 hover:border-neutral-600"
        >
          <p className="font-medium">自分の経費を申請</p>
          <p className="text-sm text-neutral-400">主催自身の立替経費もここから記録できます</p>
        </Link>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">公演</h2>
        <p className="text-xs text-neutral-500">各公演の画面から「予算・収支」を管理できます。</p>
        <div className="grid gap-3">
          {(events ?? []).map((e) => (
            <Link
              key={e.id}
              href={`/admin/e/${e.id}`}
              className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900 p-4 hover:border-neutral-600"
            >
              <span>{e.name}</span>
              <span className={`text-sm ${e.is_published ? "text-emerald-400" : "text-neutral-500"}`}>
                {e.is_published ? "公開中" : "非公開"}
              </span>
            </Link>
          ))}
        </div>
        <form action={createEvent} className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
          <p className="mb-2 font-medium">新しい公演を作成</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <input name="name" required placeholder="公演名" className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2" />
            <input name="venue_name" placeholder="会場名" className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2" />
          </div>
          <textarea name="description" placeholder="公演説明(任意)" className="mt-2 w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2" rows={2} />
          <button className="mt-2 rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-black hover:bg-amber-400">作成</button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">アカウント発行(キャスト・スタッフ)</h2>
        <form action={createAccount} className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <input name="email" type="email" required placeholder="メールアドレス" className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2" />
            <input name="password" type="text" required placeholder="初期パスワード(8文字以上)" className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2" />
            <input name="display_name" placeholder="表示名" className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2" />
            <select name="role" className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2">
              <option value="cast">キャスト</option>
              <option value="staff">スタッフ(受付・制作・技術など)</option>
              <option value="admin">管理者</option>
            </select>
            <select name="cast_id" className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 sm:col-span-2">
              <option value="">(キャストの場合)紐づけるキャストを選択</option>
              {(casts ?? []).filter((c) => !c.user_id).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <button className="mt-2 rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-black hover:bg-amber-400">アカウント作成</button>
          <p className="mt-2 text-xs text-neutral-500">作成したメールアドレスとパスワードを本人に共有してください(招待制)。</p>
        </form>
      </section>
    </div>
  );
}
