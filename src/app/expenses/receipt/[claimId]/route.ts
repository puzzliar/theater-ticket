import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { receiptSignedUrl } from "@/lib/expenses";

// 領収書の閲覧。主催または申請者本人のみ。短時間の署名付きURLへリダイレクトする
export async function GET(_req: Request, ctx: { params: Promise<{ claimId: string }> }) {
  const user = await getAppUser();
  if (!user) return new NextResponse("forbidden", { status: 403 });
  const { claimId } = await ctx.params;

  const { data: claim } = await supabaseAdmin()
    .from("tk_expense_claims")
    .select("claimant_user_id, receipt_path")
    .eq("id", claimId)
    .maybeSingle();
  if (!claim || !claim.receipt_path) return new NextResponse("not found", { status: 404 });
  if (user.role !== "admin" && claim.claimant_user_id !== user.userId) {
    return new NextResponse("forbidden", { status: 403 });
  }
  const url = await receiptSignedUrl(claim.receipt_path);
  if (!url) return new NextResponse("not found", { status: 404 });
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
