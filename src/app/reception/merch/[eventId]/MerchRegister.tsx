"use client";

import { useState, useTransition } from "react";
import { yen } from "@/lib/format";
import { recordDoorSale } from "../../merch-actions";

interface Product {
  id: string;
  name: string;
  price: number;
  stock: number | null;
  castName: string | null;
}

// 当日物販のレジ: 商品をタップして数量を積み、扱いを選んで現金で会計する
export default function MerchRegister({
  eventId,
  products,
  casts,
}: {
  eventId: string;
  products: Product[];
  casts: { id: string; name: string }[];
}) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [castId, setCastId] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [received, setReceived] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const lines = products.filter((p) => (cart[p.id] ?? 0) > 0);
  const total = lines.reduce((s, p) => s + p.price * cart[p.id], 0);
  const receivedNum = Number(received.replace(/[,¥\s]/g, ""));
  const change = received && Number.isFinite(receivedNum) ? receivedNum - total : null;

  function add(p: Product, d: number) {
    setMessage(null);
    setCart((prev) => {
      const next = Math.max(0, (prev[p.id] ?? 0) + d);
      if (p.stock !== null && next > p.stock) return prev;
      return { ...prev, [p.id]: next };
    });
  }

  function checkout() {
    if (lines.length === 0) return;
    if (change !== null && change < 0) {
      setMessage({ ok: false, text: "お預かり金額が不足しています" });
      return;
    }
    startTransition(async () => {
      const res = await recordDoorSale(eventId, {
        items: lines.map((p) => ({ productId: p.id, qty: cart[p.id] })),
        castId: castId || null,
        buyerName,
      });
      if (res.ok) {
        setMessage({
          ok: true,
          text: `会計を記録しました(No.${res.orderNo} ${yen(res.total)}${change !== null ? ` ／ お釣り ${yen(change)}` : ""})`,
        });
        setCart({});
        setCastId("");
        setBuyerName("");
        setReceived("");
      } else {
        setMessage({ ok: false, text: res.error });
      }
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {products.map((p) => {
          const soldOut = p.stock !== null && p.stock <= 0;
          const inCart = cart[p.id] ?? 0;
          return (
            <button
              key={p.id}
              type="button"
              disabled={soldOut || (p.stock !== null && inCart >= p.stock)}
              onClick={() => add(p, 1)}
              className={`rounded-lg border p-3 text-left transition disabled:opacity-40 ${inCart > 0 ? "border-amber-500 bg-amber-500/10" : "border-neutral-800 bg-neutral-900 hover:border-neutral-600"}`}
            >
              <p className="font-medium leading-tight">{p.name}</p>
              {p.castName && <p className="text-xs text-neutral-400">{p.castName}</p>}
              <p className="mt-1 text-amber-400">{yen(p.price)}</p>
              <p className="text-xs text-neutral-500">
                {soldOut ? "完売" : p.stock !== null ? `在庫 ${p.stock - inCart}` : ""}
                {inCart > 0 && <span className="ml-2 font-semibold text-amber-300">× {inCart}</span>}
              </p>
            </button>
          );
        })}
      </div>

      <div className="space-y-3 rounded-lg border border-neutral-800 bg-neutral-900 p-4">
        {lines.length === 0 ? (
          <p className="text-sm text-neutral-500">商品をタップして追加</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {lines.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">{p.name}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <button type="button" onClick={() => add(p, -1)} className="h-7 w-7 rounded border border-neutral-700" aria-label={`${p.name}を1つ減らす`}>
                    −
                  </button>
                  <span className="w-5 text-center tabular-nums">{cart[p.id]}</span>
                  <button type="button" onClick={() => add(p, 1)} className="h-7 w-7 rounded border border-neutral-700" aria-label={`${p.name}を1つ増やす`}>
                    ＋
                  </button>
                  <span className="w-16 text-right tabular-nums">{yen(p.price * cart[p.id])}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="flex justify-between border-t border-neutral-800 pt-2 text-lg font-bold">
          <span>合計</span>
          <span className="tabular-nums">{yen(total)}</span>
        </p>
        <label className="block text-xs text-neutral-400">
          ご案内キャスト
          <select
            value={castId}
            onChange={(e) => setCastId(e.target.value)}
            className="mt-1 block w-full rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-sm text-neutral-100"
          >
            <option value="">一般</option>
            {casts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <input
          value={buyerName}
          onChange={(e) => setBuyerName(e.target.value)}
          placeholder="お客様名(任意)"
          className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-sm"
        />
        <div className="flex items-center gap-2">
          <input
            value={received}
            onChange={(e) => setReceived(e.target.value)}
            inputMode="numeric"
            placeholder="お預かり(任意)"
            className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-sm"
          />
          <span className={`shrink-0 text-sm tabular-nums ${change !== null && change < 0 ? "text-red-400" : "text-neutral-300"}`}>
            {change !== null ? `お釣り ${yen(Math.max(change, 0))}` : ""}
          </span>
        </div>
        <button
          type="button"
          onClick={checkout}
          disabled={pending || lines.length === 0}
          className="w-full rounded-md bg-amber-500 py-2.5 font-semibold text-black hover:bg-amber-400 disabled:opacity-50"
        >
          {pending ? "記録中..." : "現金で会計"}
        </button>
        {lines.length > 0 && (
          <button type="button" onClick={() => setCart({})} className="w-full text-xs text-neutral-500 hover:underline">
            カートを空にする
          </button>
        )}
        {message && <p className={`text-sm ${message.ok ? "text-emerald-400" : "text-red-400"}`}>{message.text}</p>}
      </div>
    </div>
  );
}
