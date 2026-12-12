import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { AppUser } from "@/lib/auth";

export const RECEIPT_BUCKET = "tk-receipts";

// 経費申請できる公演: キャストは自分が出演する公演のみ、主催/スタッフは全公演
export async function claimableEvents(user: AppUser): Promise<{ id: string; name: string }[]> {
  const admin = supabaseAdmin();
  if (user.role === "cast") {
    if (user.castIds.length === 0) return [];
    const { data } = await admin
      .from("tk_casts")
      .select("tk_events(id, name, created_at)")
      .in("id", user.castIds);
    const map = new Map<string, { id: string; name: string }>();
    for (const row of data ?? []) {
      const ev = row.tk_events as unknown as { id: string; name: string } | null;
      if (ev) map.set(ev.id, { id: ev.id, name: ev.name });
    }
    return [...map.values()];
  }
  const { data } = await admin.from("tk_events").select("id, name").order("created_at", { ascending: false });
  return data ?? [];
}

// 領収書の閲覧用 署名付きURL(短時間)
export async function receiptSignedUrl(path: string, seconds = 300): Promise<string | null> {
  const { data } = await supabaseAdmin().storage.from(RECEIPT_BUCKET).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}
