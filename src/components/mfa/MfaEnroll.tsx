"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { codeInputProps, inputCls, primaryBtnCls } from "./styles";

interface Pending {
  factorId: string;
  qrCode: string; // data:image/svg+xml の URI
  secret: string;
}

// 認証アプリ(TOTP)の登録: QRコードを読み取り → 表示された6桁で確認すると登録完了(セッションも aal2 になる)
export default function MfaEnroll({ onDone }: { onDone: () => void }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supa = supabaseBrowser();
      // 途中でやめた登録(未確認)が残っていると新規登録できないため片付ける
      const { data: factors } = await supa.auth.mfa.listFactors();
      for (const f of factors?.all ?? []) {
        if (f.factor_type === "totp" && f.status === "unverified") await supa.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supa.auth.mfa.enroll({ factorType: "totp", issuer: "PUZZLIAR チケット" });
      if (cancelled) return;
      if (error || !data) {
        setError("登録の準備に失敗しました。ページを再読み込みしてください。");
        return;
      }
      setPending({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (!pending) return;
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser().auth.mfa.challengeAndVerify({
      factorId: pending.factorId,
      code: code.trim(),
    });
    if (error) {
      setError("コードが正しくありません。認証アプリに表示されている最新の6桁を入力してください。");
      setCode("");
      setBusy(false);
      return;
    }
    onDone();
  }

  return (
    <form onSubmit={confirm} className="space-y-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-neutral-300">
        <li>スマートフォンに認証アプリ(Google Authenticator、Microsoft Authenticator など)を入れる</li>
        <li>アプリで下のQRコードを読み取る</li>
        <li>アプリに表示された6桁のコードを入力する</li>
      </ol>
      {pending ? (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- Supabase が返す SVG の data URI をそのまま表示する */}
          <img src={pending.qrCode} alt="認証アプリ登録用のQRコード" width={180} height={180} className="rounded bg-white p-2" />
          <details className="text-xs text-neutral-400">
            <summary className="cursor-pointer">QRコードを読み取れない場合</summary>
            <p className="mt-1">アプリで「セットアップキーを入力」を選び、次のキーを入力してください。</p>
            <code data-testid="mfa-secret" className="mt-1 block break-all rounded bg-neutral-800 p-2 text-neutral-200">
              {pending.secret}
            </code>
          </details>
        </div>
      ) : (
        !error && <p className="text-sm text-neutral-400">準備中...</p>
      )}
      <input
        {...codeInputProps}
        className={inputCls}
        aria-label="認証コード(6桁)"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        disabled={!pending}
      />
      <button type="submit" disabled={busy || !pending || code.length !== 6} className={primaryBtnCls}>
        {busy ? "確認中..." : "登録する"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
