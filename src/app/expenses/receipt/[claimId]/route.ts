import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/core/session";
import { isOrgAdmin } from "@/lib/pay/access";
import { receiptSignedUrl } from "@/lib/pay/budget-server";

export const dynamic = "force-dynamic";

// 領収書の閲覧: 申請者本人と、公演の座組の管理者だけ。5 分間有効の署名付き URL へ転送する
export async function GET(_req: Request, ctx: { params: Promise<{ claimId: string }> }) {
  const { claimId } = await ctx.params;
  const user = await getSessionUser();
  if (!user) return new NextResponse("login required", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(claimId)) return new NextResponse("not found", { status: 404 });
  const { data: claim } = await supabaseAdmin()
    .from("py_expense_claims")
    .select("org_id, claimant_profile_id, receipt_path")
    .eq("id", claimId)
    .maybeSingle();
  if (!claim?.receipt_path) return new NextResponse("not found", { status: 404 });
  if (claim.claimant_profile_id !== user.id && !(await isOrgAdmin(user.id, claim.org_id))) {
    return new NextResponse("not found", { status: 404 });
  }
  const url = await receiptSignedUrl(claim.receipt_path);
  if (!url) return new NextResponse("not found", { status: 404 });
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
