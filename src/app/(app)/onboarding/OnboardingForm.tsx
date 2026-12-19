"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect } from "react";
import { PART_LABEL, PARTS, type Part } from "@/lib/core/types";
import { completeOnboarding, type OnboardingState } from "./actions";

const input = "w-full rounded-lg border border-line-strong bg-surface px-3 py-2";

export default function OnboardingForm({ next, displayName, parts }: { next: string; displayName: string; parts: Part[] }) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(completeOnboarding, { ok: false });
  const done = state.ok && !!state.next;

  useEffect(() => {
    // ルーターのソフト遷移ではなく通常のページ遷移で確実に移動する
    if (state.ok && state.next) window.location.assign(state.next);
  }, [state]);

  return (
    <form
      action={action}
      onSubmit={(e) => {
        // action 経由の送信だと失敗時にフォームがリセットされ、同意のチェックまで外れるため、値を保ったまま送る
        e.preventDefault();
        if (pending || done) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="space-y-4"
    >
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm">
        表示名(芸名可)
        <input name="display_name" required defaultValue={displayName} className={`${input} mt-1`} />
      </label>
      <fieldset className="text-sm">
        <legend>主な関わり方(複数選択可)</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {PARTS.map((p) => (
            <label key={p} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 py-2.5 has-[:checked]:border-accent has-[:checked]:bg-accent/10">
              <input type="checkbox" name="parts" value={p} defaultChecked={parts.includes(p)} className="accent-accent" />
              <span>{PART_LABEL[p]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2 rounded-xl border border-line bg-surface p-4 text-sm">
        <label className="flex items-start gap-2">
          <input type="checkbox" name="terms" required className="mt-0.5" />
          <span>
            <Link href="/terms" target="_blank" className="text-accent-text hover:underline">利用規約</Link> と <Link href="/privacy" target="_blank" className="text-accent-text hover:underline">プライバシーポリシー</Link> に同意します(必須)
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="sharing" required className="mt-0.5" />
          <span>登録した空き時間は、所属するすべての劇団の主催者に「来られる／来られない」の判定としてのみ共有されることを理解しました。他の劇団の予定の内容は共有されません(必須)</span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="marketing" className="mt-0.5" />
          <span>ZAGUMI の他のサービス(チケット・物販・精算など)の案内を受け取る(任意)</span>
        </label>
      </div>
      {state.error && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700">{state.error}</p>}
      <button disabled={pending || done} className="w-full rounded-lg bg-accent px-4 py-2.5 font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60">
        {pending ? "保存しています…" : done ? "移動しています…" : "はじめる"}
      </button>
      {done && (
        <p className="text-center text-xs text-dim">
          自動で移動しない場合は <a href={state.next} className="text-accent-text underline">こちら</a>
        </p>
      )}
    </form>
  );
}
