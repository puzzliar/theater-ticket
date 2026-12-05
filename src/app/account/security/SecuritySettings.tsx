"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import MfaEnroll from "@/components/mfa/MfaEnroll";

export default function SecuritySettings({ enrolled, required }: { enrolled: boolean; required: boolean }) {
  const router = useRouter();
  const [enrolling, setEnrolling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function unenroll() {
    if (!confirm("2段階認証を解除しますか？ 次回からパスワードだけでログインできるようになります。")) return;
    setBusy(true);
    setError(null);
    const supa = supabaseBrowser();
    const { data } = await supa.auth.mfa.listFactors();
    for (const f of data?.totp ?? []) {
      const { error } = await supa.auth.mfa.unenroll({ factorId: f.id });
      if (error) {
        setError("解除に失敗しました。いったんログアウトして、ログインし直してからお試しください。");
        setBusy(false);
        return;
      }
    }
    setBusy(false);
    router.refresh();
  }

  async function logout() {
    await supabaseBrowser().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-lg border border-line bg-surface p-4">
        <h2 className="font-semibold">2段階認証</h2>
        <p className="text-sm" data-testid="mfa-status">
          {enrolled ? (
            <span className="text-emerald-700">設定済み(ログイン時に認証アプリのコードが必要です)</span>
          ) : (
            <span className="text-fg-2">未設定</span>
          )}
        </p>
        {!enrolled && !enrolling && (
          <>
            <p className="text-xs text-muted">
              パスワードが漏れても、スマートフォンの認証アプリがなければログインできなくなります。設定をおすすめします。
            </p>
            <button
              type="button"
              onClick={() => setEnrolling(true)}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
            >
              2段階認証を設定する
            </button>
          </>
        )}
        {!enrolled && enrolling && (
          <MfaEnroll
            onDone={() => {
              setEnrolling(false);
              router.refresh();
            }}
          />
        )}
        {enrolled && required && (
          <p className="text-xs text-muted">
            管理者アカウントは2段階認証が必須のため解除できません。スマートフォンを替える・紛失した場合は、他の管理者にリセットを依頼してください。
          </p>
        )}
        {enrolled && !required && (
          <button
            type="button"
            onClick={unenroll}
            disabled={busy}
            className="rounded-md border border-line-strong px-4 py-2 text-sm hover:bg-surface-2 disabled:opacity-50"
          >
            {busy ? "処理中..." : "2段階認証を解除する"}
          </button>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </section>

      <button type="button" onClick={logout} className="text-sm text-muted underline hover:text-fg">
        ログアウト
      </button>
    </div>
  );
}
