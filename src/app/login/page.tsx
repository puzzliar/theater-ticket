"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import MfaVerify from "@/components/mfa/MfaVerify";
import MfaEnroll from "@/components/mfa/MfaEnroll";
import { getLoginStep, type LoginStep } from "./actions";

export default function LoginPage() {
  const [step, setStep] = useState<LoginStep | "loading">("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // ロールに応じた遷移はサーバー側 /portal で判定。
  // 新しいセッション(Cookie)で確実に描画し直すため、クライアント遷移ではなくページ全体を読み込む
  function goPortal() {
    window.location.assign("/portal");
  }

  async function advance() {
    const next = await getLoginStep();
    if (next === "done") return goPortal();
    setStep(next);
  }

  // パスワード入力済み(aal1)のまま管理画面などから戻ってきた場合は、続きの手順から再開する
  useEffect(() => {
    let cancelled = false;
    getLoginStep().then((next) => {
      if (cancelled) return;
      if (next === "done") goPortal();
      else setStep(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supa = supabaseBrowser();
    const { error } = await supa.auth.signInWithPassword({ email, password });
    if (error) {
      setError("ログインに失敗しました。メールアドレスとパスワードをご確認ください。");
      setBusy(false);
      return;
    }
    setPassword("");
    await advance();
    setBusy(false);
  }

  async function cancel() {
    await supabaseBrowser().auth.signOut();
    setError(null);
    setStep("password");
  }

  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="text-xl font-bold">関係者ログイン</h1>

      {step === "loading" && <p className="text-sm text-neutral-400">確認中...</p>}

      {step === "password" && (
        <>
          <p className="text-sm text-neutral-400">主催・キャスト・受付スタッフ用のログインです。</p>
          <form onSubmit={login} className="space-y-3">
            <input
              className="w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2"
              type="email"
              placeholder="メールアドレス"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              className="w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2"
              type="password"
              placeholder="パスワード"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-amber-500 px-4 py-2 font-semibold text-black hover:bg-amber-400 disabled:opacity-50"
            >
              {busy ? "ログイン中..." : "ログイン"}
            </button>
            {error && (
              <p role="alert" className="text-sm text-red-400">
                {error}
              </p>
            )}
          </form>
        </>
      )}

      {step === "mfa_verify" && (
        <section className="space-y-3">
          <h2 className="font-semibold">2段階認証</h2>
          <MfaVerify onDone={goPortal} />
        </section>
      )}

      {step === "mfa_enroll" && (
        <section className="space-y-3">
          <h2 className="font-semibold">2段階認証の設定(初回のみ)</h2>
          <p className="text-sm text-neutral-400">
            管理者アカウントは2段階認証が必須です。設定後は、ログインのたびに認証アプリのコードを入力します。
          </p>
          <MfaEnroll onDone={goPortal} />
        </section>
      )}

      {step === "unregistered" && (
        <p role="alert" className="text-sm text-red-400">
          このアカウントはチケット管理システムに登録されていません。主催者にお問い合わせください。
        </p>
      )}

      {(step === "mfa_verify" || step === "mfa_enroll" || step === "unregistered") && (
        <button type="button" onClick={cancel} className="text-sm text-neutral-400 underline hover:text-neutral-200">
          別のアカウントでログインする
        </button>
      )}
    </div>
  );
}
