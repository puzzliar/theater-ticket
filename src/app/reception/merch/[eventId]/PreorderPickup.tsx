"use client";

import { useState } from "react";
import { handOverPreorder } from "../../merch-actions";

interface Preorder {
  id: string;
  orderNo: string;
  buyerName: string;
  items: string;
  stageId: string | null;
  fulfilled: boolean;
}

// 事前物販の受け渡し: 注文番号・お名前で検索し、受け渡し済みにする
export default function PreorderPickup({
  eventId,
  orders,
  stages,
  defaultStageId,
}: {
  eventId: string;
  orders: Preorder[];
  stages: { id: string; label: string }[];
  defaultStageId: string;
}) {
  const [stageId, setStageId] = useState(defaultStageId);
  const [q, setQ] = useState("");
  const [showDone, setShowDone] = useState(false);

  const query = q.trim().toUpperCase().replace(/^MERCH:/, "");
  const filtered = orders.filter((o) => {
    // 検索中はステージを問わない(別の回の受け取りにも対応)
    if (query) return o.orderNo.includes(query) || o.buyerName.toUpperCase().includes(query);
    if (stageId && o.stageId !== stageId) return false;
    return showDone || !o.fulfilled;
  });
  const remaining = orders.filter((o) => !o.fulfilled && (!stageId || o.stageId === stageId)).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="注文番号 または お名前"
          className="min-w-[200px] flex-1 rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm"
        />
        <select
          value={stageId}
          onChange={(e) => setStageId(e.target.value)}
          className="rounded-lg border border-line-strong bg-surface-2 px-2 py-2 text-sm"
        >
          <option value="">全ステージ</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-sm text-muted">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> 受け渡し済みも表示
        </label>
      </div>
      <p className="text-xs text-dim">未受け渡し {remaining}件</p>
      <div className="space-y-1.5">
        {filtered.map((o) => (
          <div
            key={o.id}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${o.fulfilled ? "border-line text-dim" : "border-line bg-surface"}`}
          >
            <span>
              <span className="font-mono">{o.orderNo}</span> {o.buyerName} 様 ／ {o.items}
              {query && o.stageId !== stageId && stages.find((s) => s.id === o.stageId) && (
                <span className="ml-1 text-xs text-amber-600">(受取予定: {stages.find((s) => s.id === o.stageId)?.label})</span>
              )}
            </span>
            <form action={handOverPreorder.bind(null, eventId, o.id, o.fulfilled)}>
              {o.fulfilled ? (
                <button className="text-xs text-muted hover:underline">受け渡しを取り消す</button>
              ) : (
                <button className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                  受け渡し済みにする
                </button>
              )}
            </form>
          </div>
        ))}
        {filtered.length === 0 && <p className="text-sm text-dim">該当する注文はありません</p>}
      </div>
    </div>
  );
}
