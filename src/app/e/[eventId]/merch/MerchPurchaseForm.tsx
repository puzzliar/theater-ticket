"use client";

import { useState } from "react";
import { yen } from "@/lib/format";

interface Props {
  eventId: string;
  products: {
    id: string;
    name: string;
    description: string;
    price: number;
    stock: number | null;
    maxPerOrder: number;
    castName: string | null;
  }[];
  casts: { id: string; name: string }[];
  stages: { id: string; label: string }[];
  defaultCastId: string | null;
}

export default function MerchPurchaseForm(props: Props) {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [castId, setCastId] = useState<string>(props.defaultCastId ?? "");
  const [stageId, setStageId] = useState<string>(props.stages[0]?.id ?? "");
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = props.products.filter((p) => (qty[p.id] ?? 0) > 0);
  const total = selected.reduce((s, p) => s + p.price * (qty[p.id] ?? 0), 0);

  async function submit() {
    setError(null);
    if (selected.length === 0) return setError("グッズを選択してください");
    if (!stageId) return setError("受け取りステージを選択してください");
    if (!buyerName.trim()) return setError("お名前を入力してください");
    if (!/.+@.+\..+/.test(buyerEmail)) return setError("メールアドレスを正しく入力してください");
    setSubmitting(true);
    try {
      const res = await fetch("/api/merch/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: props.eventId,
          castId: castId || null,
          pickupStageId: stageId,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
          items: selected.map((p) => ({ productId: p.id, qty: qty[p.id] })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "エラーが発生しました");
      window.location.assign(json.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSubmitting(false);
    }
  }

  const pill = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm ${active ? "border-amber-400 bg-amber-500/20 text-amber-300" : "border-neutral-700 bg-neutral-900 text-neutral-300"}`;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">1. グッズを選ぶ</h2>
        {props.products.map((p) => {
          const max = Math.min(p.maxPerOrder, p.stock ?? p.maxPerOrder);
          const soldOut = p.stock !== null && p.stock <= 0;
          return (
            <div key={p.id} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-800 bg-neutral-900 p-4">
              <div className="min-w-0">
                <p className="font-medium">
                  {p.name}
                  {p.castName && <span className="ml-2 text-xs text-neutral-400">{p.castName}</span>}
                </p>
                {p.description && <p className="mt-0.5 whitespace-pre-wrap text-xs text-neutral-400">{p.description}</p>}
                <p className="text-sm text-neutral-400">
                  {soldOut ? "完売" : p.stock !== null && p.stock <= 10 ? `残り${p.stock}点` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <p className="text-amber-400">{yen(p.price)}</p>
                <select
                  aria-label={`${p.name}の数量`}
                  className="rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1"
                  value={qty[p.id] ?? 0}
                  onChange={(e) => setQty((prev) => ({ ...prev, [p.id]: Number(e.target.value) }))}
                  disabled={soldOut}
                >
                  {Array.from({ length: Math.max(0, max) + 1 }, (_, i) => (
                    <option key={i} value={i}>
                      {i}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          );
        })}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">2. ご案内キャスト</h2>
        <p className="text-sm text-neutral-400">どちらのお客様かをお選びください(出演者からのご案内でない場合は「一般」)。</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setCastId("")} className={pill(castId === "")}>
            一般
          </button>
          {props.casts.map((c) => (
            <button key={c.id} type="button" onClick={() => setCastId(c.id)} className={pill(castId === c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">3. 受け取り・お客様情報</h2>
        <label className="block text-sm text-neutral-400">
          受け取りステージ(観劇される回)
          <select
            className="mt-1 block w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 text-neutral-100"
            value={stageId}
            onChange={(e) => setStageId(e.target.value)}
          >
            {props.stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2"
            placeholder="お名前"
            value={buyerName}
            onChange={(e) => setBuyerName(e.target.value)}
          />
          <input
            className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2"
            placeholder="メールアドレス"
            type="email"
            value={buyerEmail}
            onChange={(e) => setBuyerEmail(e.target.value)}
          />
        </div>
      </section>

      <section className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
        {selected.length > 0 && (
          <ul className="mb-3 space-y-1 text-sm text-neutral-300">
            {selected.map((p) => (
              <li key={p.id}>
                {p.name} × {qty[p.id]} = {yen(p.price * (qty[p.id] ?? 0))}
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between">
          <p className="text-lg font-semibold">合計 {yen(total)}</p>
          <button
            onClick={submit}
            disabled={submitting}
            className="rounded-md bg-amber-500 px-6 py-2 font-semibold text-black hover:bg-amber-400 disabled:opacity-50"
          >
            {submitting ? "処理中..." : "決済へ進む"}
          </button>
        </div>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <p className="mt-3 text-xs text-neutral-500">
          お支払い完了後、受け取り用ページのURLをメールでお送りします。30分以内にお支払いが完了しない場合、ご注文は自動で取り消されます。
        </p>
      </section>
    </div>
  );
}
