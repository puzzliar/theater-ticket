import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanupExpiredMerchOrders, loadMerchProducts } from "@/lib/merch-server";
import { fmtDateTime } from "@/lib/format";
import MerchPurchaseForm from "./MerchPurchaseForm";

export const dynamic = "force-dynamic";

// 事前物販(購入者): グッズをオンライン決済で購入し、公演当日に物販受付で受け取る。?c=<castSlug> で扱いを自動設定
export default async function MerchShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { eventId } = await params;
  const { c } = await searchParams;
  const admin = supabaseAdmin();

  const { data: event } = await admin
    .from("tk_events")
    .select("id, name, venue_name, is_published")
    .eq("id", eventId)
    .maybeSingle();
  if (!event || !event.is_published) notFound();

  await cleanupExpiredMerchOrders();
  const [products, { data: casts }, { data: stages }] = await Promise.all([
    loadMerchProducts(eventId),
    admin.from("tk_casts").select("id, name, slug").eq("event_id", eventId).order("name"),
    admin.from("tk_stages").select("id, name, starts_at").eq("event_id", eventId).order("starts_at"),
  ]);
  const onSale = products.filter((p) => p.is_active && p.channels.includes("online"));
  const castList = casts ?? [];
  const castName = new Map(castList.map((x) => [x.id, x.name]));
  const now = new Date().toISOString();
  const upcoming = (stages ?? []).filter((s) => s.starts_at >= now);
  const defaultCastId = c ? (castList.find((x) => x.slug === c)?.id ?? null) : null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-neutral-500">
          <Link href={`/e/${eventId}${c ? `?c=${encodeURIComponent(c)}` : ""}`} className="hover:text-neutral-300">
            ← {event.name}
          </Link>
        </p>
        <h1 className="text-2xl font-bold">グッズ事前販売</h1>
        <p className="mt-1 text-sm text-neutral-400">
          オンラインでお支払いいただき、公演当日に会場の物販受付でお受け取りください。
        </p>
      </div>
      {onSale.length === 0 || upcoming.length === 0 ? (
        <p className="text-neutral-400">現在、事前販売中のグッズはありません。</p>
      ) : (
        <MerchPurchaseForm
          eventId={eventId}
          products={onSale.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            price: p.price,
            stock: p.stock,
            maxPerOrder: p.max_per_order,
            castName: p.cast_id ? (castName.get(p.cast_id) ?? null) : null,
          }))}
          casts={castList.map((x) => ({ id: x.id, name: x.name }))}
          stages={upcoming.map((s) => ({ id: s.id, label: `${s.name}(${fmtDateTime(s.starts_at)} 開演)` }))}
          defaultCastId={defaultCastId}
        />
      )}
    </div>
  );
}
