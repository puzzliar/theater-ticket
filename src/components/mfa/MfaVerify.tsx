"use client";

import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { codeInputProps, inputCls, primaryBtnCls } from "./styles";

// ログイン2段階目: 認証アプリの6桁コードを確認して aal2 に引き上げる
export default function MfaVerify({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supa = supabaseBrowser();
    const { data: factors, error: listErr } = await supa.auth.mfa.listFactors();
    const factor = factors?.totp[0];
    if (listErr || !factor) {
      setError("認証アプリの登録が見つかりません。主催者に2段階認証のリセットを依頼してください。");
      setBusy(false);
      return;
    }
    const { error } = await supa.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    if (error) {
      setError("コードが正しくありません。認証アプリに表示されている最新の6桁を入力してください。");
      setCode("");
      setBusy(false);
      return;
    }
    onDone();
  }

  return (
    <form onSubmit={verify} className="space-y-3">
      <p className="text-sm text-neutral-300">
        認証アプリ(Google Authenticator など)に表示されている6桁のコードを入力してください。
      </p>
      <input
        {...codeInputProps}
        className={inputCls}
        aria-label="認証コード(6桁)"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
      />
      <button type="submit" disabled={busy || code.length !== 6} className={primaryBtnCls}>
        {busy ? "確認中..." : "確認する"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
