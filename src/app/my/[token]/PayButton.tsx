"use client";

import { useState } from "react";
import TermsConsent from "@/components/TermsConsent";

export default function PayButton({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  async function pay() {
    if (!agreed) return setError("利用規約とプライバシーポリシーへの同意が必要です");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, agreeTerms: agreed }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "エラーが発生しました");
      window.location.href = json.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-3">
      <TermsConsent checked={agreed} onChange={setAgreed} />
      <button
        onClick={pay}
        disabled={busy || !agreed}
        className="rounded-lg bg-accent px-5 py-2 font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
      >
        {busy ? "処理中..." : "オンラインで支払う"}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
